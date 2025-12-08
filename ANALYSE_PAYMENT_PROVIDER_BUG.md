# Gedetailleerde Analyse: Payment Provider Bug

## 1. OORSPRONKELIJK PROBLEEM

### Context
- **Locatie**: Organisator Dashboard → Boekingen Detail Pagina (`/dashboard/organisator/boekingen/[id]`)
- **Sectie**: "Betalingen" (Payments section)
- **Probleem**: Bij aanbetalingen via iDEAL (Stripe webhook) werd de betaalmethode niet getoond in de "Betalingen" sectie
- **Symptoom**: In plaats van "iDEAL" werd "-" getoond in de kolom "Betaalmethode"

### Root Cause Analyse
1. **Data Flow**:
   - Gebruiker maakt boeking via public booking page
   - Gebruiker selecteert iDEAL als betaalmethode
   - `payment_provider` wordt opgeslagen in `bookings.payment_provider` (bijv. 'ideal')
   - Stripe checkout wordt gestart
   - Na betaling: Stripe webhook `checkout.session.completed` wordt ontvangen
   - Edge Function `webhook-stripe` roept RPC functie `rpc_process_checkout_session_completed` aan
   - RPC functie maakt/update `booking_payments` record
   - **PROBLEEM**: `payment_provider` werd NIET gekopieerd van `bookings.payment_provider` naar `booking_payments.payment_provider`
   - Frontend toont `payment_provider` uit `booking_payments` tabel → NULL → "-"

2. **Waarom werkte restbetaling wel?**
   - Restbetaling via "+Betaling" knop gebruikt `organizer-payment-create` Edge Function
   - Deze Edge Function roept `rpc_create_organizer_payment` aan
   - Deze RPC functie slaat wel `payment_provider` op in `booking_payments`

### Originele Werking (VOOR de fix)
- **Functie**: `rpc_process_checkout_session_completed` (originele versie in `migrations/20250225_rpc_process_checkout_session_completed.sql`)
- **Functionaliteit**: 
  - Verwerkt Stripe `checkout.session.completed` events
  - Update/creëert `booking_payments` record
  - Update `bookings.payment_status` en `bookings.booking_status`
  - **WERKTE CORRECT**: Bij iDEAL aanbetaling werd:
    - `booking_status` → `'confirmed'` ✅
    - `payment_status` → `'deposit_paid'` ✅
  - **MISTE**: `payment_provider` werd niet opgeslagen in `booking_payments`

---

## 2. OPLOSSING DIE IS GEÏMPLEMENTEERD

### Script 1: `migrations/20250203_add_payment_provider_to_booking_payments.sql`

**Doel**: 
- Voeg `payment_provider` kolom toe aan `booking_payments` tabel
- Update `rpc_process_checkout_session_completed` om `payment_provider` op te halen uit `bookings` en op te slaan in `booking_payments`

**Wijzigingen**:

1. **Kolom toevoegen**:
```sql
ALTER TABLE public.booking_payments
ADD COLUMN payment_provider TEXT;
```

2. **RPC Functie Update**:
   - Toegevoegd: `v_payment_provider TEXT` variabele in DECLARE sectie
   - In SELECT statements: `payment_provider` kolom toegevoegd aan SELECT en INTO clauses
   - In UPDATE statement: `payment_provider = v_payment_provider` toegevoegd
   - In INSERT statement: `payment_provider` kolom en waarde toegevoegd

3. **Idempotency Check Update**:
   - **ORIGINEEL**: `IF v_payment_status = 'paid' THEN`
   - **GEWIJZIGD**: `IF v_payment_status IN ('paid', 'deposit_paid') THEN`
   - **RETURN QUERY**: Retourneert nu `v_payment_status` in plaats van hardcoded `'paid'::TEXT`

4. **RETURN QUERY Update**:
   - **ORIGINEEL**: Retourneert altijd `'paid'::TEXT`
   - **GEWIJZIGD**: Retourneert `CASE WHEN p_payment_type = 'deposit' THEN 'deposit_paid'::TEXT ELSE 'paid'::TEXT END`

**Volledige Code** (regels 33-232):
```sql
CREATE OR REPLACE FUNCTION public.rpc_process_checkout_session_completed(
    p_stripe_checkout_session_id TEXT,
    p_stripe_payment_intent_id TEXT,
    p_amount_total_cents BIGINT,
    p_currency TEXT,
    p_payment_type TEXT,
    p_booking_id UUID DEFAULT NULL,
    p_expected_version INTEGER DEFAULT NULL
)
RETURNS TABLE (
    booking_id UUID,
    booking_number TEXT,
    payment_id UUID,
    payment_status TEXT,
    booking_status TEXT,
    version INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_booking_id UUID;
    v_current_version INTEGER;
    v_payment_status TEXT;
    v_current_booking_status TEXT;
    v_payment_id UUID;
    v_booking_number TEXT;
    v_token_exists BOOLEAN;
    v_payment_provider TEXT;  -- NIEUW: Variabele voor payment_provider
BEGIN
    -- Start transaction (implicit in function)
    
    -- Step 1: Find booking via payment record or direct booking_id
    IF p_booking_id IS NOT NULL THEN
        -- Direct booking_id provided (from metadata)
        SELECT 
            id,
            version,
            payment_status,
            booking_status,
            booking_number,
            payment_provider  -- NIEUW: Haal payment_provider op
        INTO 
            v_booking_id,
            v_current_version,
            v_payment_status,
            v_current_booking_status,
            v_booking_number,
            v_payment_provider  -- NIEUW: Sla payment_provider op
        FROM public.bookings
        WHERE id = p_booking_id
        FOR UPDATE; -- Lock booking row
        
        -- Try to find existing payment
        SELECT id INTO v_payment_id
        FROM public.booking_payments
        WHERE booking_id = p_booking_id
        AND stripe_checkout_session_id = p_stripe_checkout_session_id
        FOR UPDATE;
    ELSE
        -- Find via payment record (preferred method)
        SELECT 
            bp.booking_id,
            bp.id,
            b.version,
            b.payment_status,
            b.booking_status,
            b.booking_number,
            b.payment_provider  -- NIEUW: Haal payment_provider op
        INTO 
            v_booking_id,
            v_payment_id,
            v_current_version,
            v_payment_status,
            v_current_booking_status,
            v_booking_number,
            v_payment_provider  -- NIEUW: Sla payment_provider op
        FROM public.booking_payments bp
        INNER JOIN public.bookings b ON b.id = bp.booking_id
        WHERE bp.stripe_checkout_session_id = p_stripe_checkout_session_id
        FOR UPDATE OF b; -- Lock booking row
    END IF;
    
    -- If booking still not found, error
    IF v_booking_id IS NULL THEN
        RAISE EXCEPTION 'Booking not found for checkout session: %', p_stripe_checkout_session_id;
    END IF;
    
    -- Step 2: Idempotency check - if already paid, return existing state
    IF v_payment_status IN ('paid', 'deposit_paid') THEN
        RETURN QUERY
        SELECT
            v_booking_id,
            v_booking_number,
            v_payment_id,
            v_payment_status,  -- Return actual status (paid or deposit_paid)
            'confirmed'::TEXT,
            v_current_version;
        RETURN; -- Already processed, exit early
    END IF;
    
    -- Step 3: Validate version if provided (optimistic locking)
    IF p_expected_version IS NOT NULL AND v_current_version != p_expected_version THEN
        RAISE EXCEPTION 'Version mismatch: expected %, got %', p_expected_version, v_current_version;
    END IF;
    
    -- Step 4: Update or create payment record
    IF v_payment_id IS NOT NULL THEN
        -- Update existing payment record
        UPDATE public.booking_payments
        SET 
            stripe_payment_intent_id = p_stripe_payment_intent_id,
            stripe_status = 'paid',
            amount = (p_amount_total_cents::NUMERIC / 100.0),
            currency = upper(p_currency),
            payment_provider = v_payment_provider  -- NIEUW: Update payment_provider
        WHERE id = v_payment_id;
    ELSE
        -- Create new payment record (shouldn't happen, but handle gracefully)
        INSERT INTO public.booking_payments (
            booking_id,
            amount,
            currency,
            payment_type,
            stripe_checkout_session_id,
            stripe_payment_intent_id,
            stripe_status,
            payment_provider  -- NIEUW: Include payment_provider in INSERT
        ) VALUES (
            v_booking_id,
            (p_amount_total_cents::NUMERIC / 100.0),
            upper(p_currency),
            p_payment_type,
            p_stripe_checkout_session_id,
            p_stripe_payment_intent_id,
            'paid',
            v_payment_provider  -- NIEUW: Insert payment_provider value
        ) RETURNING id INTO v_payment_id;
    END IF;
    
    -- Step 5: Validate status transition before update
    PERFORM public.validate_booking_status_transition(
        v_current_booking_status, -- old_booking_status
        'confirmed',              -- new_booking_status
        v_payment_status,         -- old_payment_status
        CASE 
            WHEN p_payment_type = 'deposit' THEN 'deposit_paid'
            ELSE 'paid'
        END                       -- new_payment_status
    );
    
    -- Step 6: Update booking statuses
    UPDATE public.bookings
    SET 
        payment_status = CASE 
            WHEN p_payment_type = 'deposit' THEN 'deposit_paid'
            ELSE 'paid'
        END,
        booking_status = 'confirmed',
        version = version + 1,
        updated_at = now()
    WHERE id = v_booking_id;
    
    -- Step 7: Check if completion token exists, create if not (fallback)
    SELECT EXISTS(
        SELECT 1 
        FROM public.booking_completion_tokens
        WHERE booking_id = v_booking_id 
        AND used_at IS NULL
    ) INTO v_token_exists;
    
    IF NOT v_token_exists THEN
        PERFORM public.rpc_generate_booking_completion_token(v_booking_id);
    END IF;
    
    -- Return result
    RETURN QUERY
    SELECT
        v_booking_id,
        v_booking_number,
        v_payment_id,
        CASE 
            WHEN p_payment_type = 'deposit' THEN 'deposit_paid'::TEXT
            ELSE 'paid'::TEXT
        END,
        'confirmed'::TEXT,
        v_current_version + 1;
    
EXCEPTION WHEN OTHERS THEN
    RAISE;
END;
$$;
```

---

## 3. NADELIGE GEVOLGEN

### Probleem na uitvoeren van Script 1
**Symptoom**: Na het uitvoeren van `migrations/20250203_add_payment_provider_to_booking_payments.sql`:
- ❌ **iDEAL aanbetaling werkt NIET meer correct**
- ❌ `booking_status` wordt **NIET** meer op `'confirmed'` gezet
- ❌ `payment_status` wordt **NIET** meer op `'deposit_paid'` gezet
- ✅ `payment_provider` wordt nu wel opgeslagen (dit deel werkt)

### Wat er gebeurde
- **VOOR de fix**: iDEAL aanbetaling → `booking_status = 'confirmed'`, `payment_status = 'deposit_paid'` ✅
- **NA de fix**: iDEAL aanbetaling → `booking_status` en `payment_status` worden **NIET** geüpdatet ❌

### Mogelijke Oorzaken
1. **Exception in functie**: Mogelijk wordt er een exception gegooid die de transactie rollback doet
2. **SELECT INTO probleem**: Mogelijk faalt de SELECT INTO statement als `payment_provider` NULL is in `bookings` tabel
3. **Validate functie probleem**: Mogelijk faalt `validate_booking_status_transition` door een wijziging in de logica
4. **Idempotency check probleem**: Mogelijk wordt de functie te vroeg afgebroken door de gewijzigde idempotency check

---

## 4. ORIGINELE WERKENDE CODE

### Originele RPC Functie (WERKTE CORRECT)
**Bestand**: `migrations/20250225_rpc_process_checkout_session_completed.sql`

**Belangrijke verschillen met de nieuwe versie**:

1. **DECLARE sectie**:
   - **ORIGINEEL**: Geen `v_payment_provider` variabele
   - **NIEUW**: `v_payment_provider TEXT` toegevoegd

2. **SELECT statements** (regels 53-64 en 77-90):
   - **ORIGINEEL**: Selecteert 5 kolommen (id, version, payment_status, booking_status, booking_number)
   - **NIEUW**: Selecteert 6 kolommen (+ payment_provider)

3. **Idempotency check** (regel 103):
   - **ORIGINEEL**: `IF v_payment_status = 'paid' THEN`
   - **NIEUW**: `IF v_payment_status IN ('paid', 'deposit_paid') THEN`

4. **UPDATE statement** (regels 123-129):
   - **ORIGINEEL**: Update 4 kolommen (stripe_payment_intent_id, stripe_status, amount, currency)
   - **NIEUW**: Update 5 kolommen (+ payment_provider)

5. **INSERT statement** (regels 132-148):
   - **ORIGINEEL**: INSERT 7 kolommen (zonder payment_provider)
   - **NIEUW**: INSERT 8 kolommen (+ payment_provider)

6. **RETURN QUERY** (regels 191-198):
   - **ORIGINEEL**: Retourneert hardcoded `'paid'::TEXT`
   - **NIEUW**: Retourneert `CASE WHEN p_payment_type = 'deposit' THEN 'deposit_paid'::TEXT ELSE 'paid'::TEXT END`

**Originele volledige functie** (regels 19-207):
```sql
CREATE OR REPLACE FUNCTION public.rpc_process_checkout_session_completed(
    p_stripe_checkout_session_id TEXT,
    p_stripe_payment_intent_id TEXT,
    p_amount_total_cents BIGINT,
    p_currency TEXT,
    p_payment_type TEXT,
    p_booking_id UUID DEFAULT NULL,
    p_expected_version INTEGER DEFAULT NULL
)
RETURNS TABLE (
    booking_id UUID,
    booking_number TEXT,
    payment_id UUID,
    payment_status TEXT,
    booking_status TEXT,
    version INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_booking_id UUID;
    v_current_version INTEGER;
    v_payment_status TEXT;
    v_current_booking_status TEXT;
    v_payment_id UUID;
    v_booking_number TEXT;
    v_token_exists BOOLEAN;
BEGIN
    -- Start transaction (implicit in function)
    
    -- Step 1: Find booking via payment record or direct booking_id
    IF p_booking_id IS NOT NULL THEN
        -- Direct booking_id provided (from metadata)
        SELECT 
            id,
            version,
            payment_status,
            booking_status,
            booking_number
        INTO 
            v_booking_id,
            v_current_version,
            v_payment_status,
            v_current_booking_status,
            v_booking_number
        FROM public.bookings
        WHERE id = p_booking_id
        FOR UPDATE; -- Lock booking row
        
        -- Try to find existing payment
        SELECT id INTO v_payment_id
        FROM public.booking_payments
        WHERE booking_id = p_booking_id
        AND stripe_checkout_session_id = p_stripe_checkout_session_id
        FOR UPDATE;
    ELSE
        -- Find via payment record (preferred method)
        SELECT 
            bp.booking_id,
            bp.id,
            b.version,
            b.payment_status,
            b.booking_status,
            b.booking_number
        INTO 
            v_booking_id,
            v_payment_id,
            v_current_version,
            v_payment_status,
            v_current_booking_status,
            v_booking_number
        FROM public.booking_payments bp
        INNER JOIN public.bookings b ON b.id = bp.booking_id
        WHERE bp.stripe_checkout_session_id = p_stripe_checkout_session_id
        FOR UPDATE OF b; -- Lock booking row
    END IF;
    
    -- If booking still not found, error
    IF v_booking_id IS NULL THEN
        RAISE EXCEPTION 'Booking not found for checkout session: %', p_stripe_checkout_session_id;
    END IF;
    
    -- Step 2: Idempotency check - if already paid, return existing state
    IF v_payment_status = 'paid' THEN
        RETURN QUERY
        SELECT
            v_booking_id,
            v_booking_number,
            v_payment_id,
            'paid'::TEXT,
            'confirmed'::TEXT,
            v_current_version;
        RETURN; -- Already processed, exit early
    END IF;
    
    -- Step 3: Validate version if provided (optimistic locking)
    IF p_expected_version IS NOT NULL AND v_current_version != p_expected_version THEN
        RAISE EXCEPTION 'Version mismatch: expected %, got %', p_expected_version, v_current_version;
    END IF;
    
    -- Step 4: Update or create payment record
    IF v_payment_id IS NOT NULL THEN
        -- Update existing payment record
        UPDATE public.booking_payments
        SET 
            stripe_payment_intent_id = p_stripe_payment_intent_id,
            stripe_status = 'paid',
            amount = (p_amount_total_cents::NUMERIC / 100.0),
            currency = upper(p_currency)
        WHERE id = v_payment_id;
    ELSE
        -- Create new payment record (shouldn't happen, but handle gracefully)
        INSERT INTO public.booking_payments (
            booking_id,
            amount,
            currency,
            payment_type,
            stripe_checkout_session_id,
            stripe_payment_intent_id,
            stripe_status
        ) VALUES (
            v_booking_id,
            (p_amount_total_cents::NUMERIC / 100.0),
            upper(p_currency),
            p_payment_type,
            p_stripe_checkout_session_id,
            p_stripe_payment_intent_id,
            'paid'
        ) RETURNING id INTO v_payment_id;
    END IF;
    
    -- Step 5: Validate status transition before update
    PERFORM public.validate_booking_status_transition(
        v_current_booking_status, -- old_booking_status
        'confirmed',              -- new_booking_status
        v_payment_status,         -- old_payment_status
        CASE 
            WHEN p_payment_type = 'deposit' THEN 'deposit_paid'
            ELSE 'paid'
        END                       -- new_payment_status
    );
    
    -- Step 6: Update booking statuses
    UPDATE public.bookings
    SET 
        payment_status = CASE 
            WHEN p_payment_type = 'deposit' THEN 'deposit_paid'
            ELSE 'paid'
        END,
        booking_status = 'confirmed',
        version = version + 1,
        updated_at = now()
    WHERE id = v_booking_id;
    
    -- Step 7: Check if completion token exists, create if not (fallback)
    -- Note: Token should normally be created during checkout via rpc_generate_booking_completion_token
    -- This is a fallback in case token wasn't created during checkout
    SELECT EXISTS(
        SELECT 1 
        FROM public.booking_completion_tokens
        WHERE booking_id = v_booking_id 
        AND used_at IS NULL
    ) INTO v_token_exists;
    
    IF NOT v_token_exists THEN
        -- Use the proper token generation RPC function for fallback token creation
        -- This ensures consistent, cryptographically secure token generation
        PERFORM public.rpc_generate_booking_completion_token(v_booking_id);
    END IF;
    
    -- Return result
    RETURN QUERY
    SELECT
        v_booking_id,
        v_booking_number,
        v_payment_id,
        'paid'::TEXT,
        'confirmed'::TEXT,
        v_current_version + 1;
    
    -- Transaction commits automatically on success
    -- On error, transaction rolls back automatically
    
EXCEPTION WHEN OTHERS THEN
    -- Re-raise exception (transaction will rollback automatically)
    RAISE;
END;
$$;
```

---

## 5. WEBHOOK CALL FLOW

### Edge Function: `webhook-stripe/index.ts`

**Functie**: `handleCheckoutSessionCompleted` (regels 188-291)

**RPC Call** (regels 203-214):
```typescript
const { data: result, error: rpcError } = await supabase.rpc(
  "rpc_process_checkout_session_completed",
  {
    p_stripe_checkout_session_id: session.id,
    p_stripe_payment_intent_id: session.payment_intent,
    p_amount_total_cents: session.amount_total,
    p_currency: session.currency,
    p_payment_type: booking.payment_method === "deposit" ? "deposit" : "full",
    p_booking_id: bookingId, // Pass booking_id from metadata
    p_expected_version: booking.version || null, // Optional version check
  }
);
```

**Parameters**:
- `p_payment_type`: `"deposit"` als `booking.payment_method === "deposit"`, anders `"full"`
- `p_booking_id`: UUID van de boeking (uit Stripe session metadata)

---

## 6. DATABASE SCHEMA

### `bookings` tabel
- **Kolom**: `payment_provider TEXT` (nullable)
- **Waarde**: Bijvoorbeeld `'ideal'`, `'bancontact'`, `'creditcard'`, etc.
- **Wanneer gevuld**: Tijdens booking creation via `rpc_create_booking_with_pilgrims`

### `booking_payments` tabel
- **Kolom**: `payment_provider TEXT` (nullable) - **TOEGEVOEGD door Script 1**
- **Doel**: Slaat de betaalmethode op per betaling
- **Probleem**: Was NULL voor alle betalingen die via Stripe webhook werden verwerkt

---

## 7. VERWACHT GEDRAG (CORRECT)

### Bij iDEAL Aanbetaling (deposit):
1. Stripe webhook ontvangt `checkout.session.completed`
2. Edge Function roept `rpc_process_checkout_session_completed` aan met:
   - `p_payment_type = 'deposit'`
   - `p_booking_id = <booking_uuid>`
3. RPC functie moet:
   - ✅ `booking_payments` record maken/updaten met `payment_provider = 'ideal'`
   - ✅ `bookings.payment_status` updaten naar `'deposit_paid'`
   - ✅ `bookings.booking_status` updaten naar `'confirmed'`
   - ✅ `bookings.version` incrementeren

### Huidig Gedrag (FOUT):
- ✅ `payment_provider` wordt opgeslagen
- ❌ `payment_status` wordt **NIET** geüpdatet
- ❌ `booking_status` wordt **NIET** geüpdatet

---

## 8. MOGELIJKE OORZAKEN VAN DE BUG

### Hypothese 1: SELECT INTO faalt als payment_provider NULL is
- **Probleem**: Als `bookings.payment_provider` NULL is, kan de SELECT INTO statement falen
- **Oplossing**: Gebruik `COALESCE(payment_provider, NULL)` of maak kolom optioneel in SELECT

### Hypothese 2: Exception wordt gegooid maar niet gelogd
- **Probleem**: Mogelijk wordt er een exception gegooid in Step 5 (validate) of Step 6 (update)
- **Oplossing**: Check database logs voor exceptions

### Hypothese 3: Idempotency check breekt te vroeg af
- **Probleem**: De gewijzigde idempotency check `IF v_payment_status IN ('paid', 'deposit_paid')` kan te vroeg afbreken
- **Oplossing**: Check of `v_payment_status` al `'deposit_paid'` is voordat de functie wordt aangeroepen

### Hypothese 4: Transactie rollback door constraint violation
- **Probleem**: Mogelijk faalt de UPDATE/INSERT door een constraint violation
- **Oplossing**: Check constraints op `booking_payments.payment_provider`

---

## 9. GEVRAAGDE ACTIE

**Doel**: 
1. Identificeer de exacte oorzaak van waarom `booking_status` en `payment_status` niet meer worden geüpdatet
2. Fix de RPC functie zodat:
   - ✅ `payment_provider` wordt opgeslagen (dit werkt al)
   - ✅ `booking_status` wordt geüpdatet naar `'confirmed'` (dit werkt NIET)
   - ✅ `payment_status` wordt geüpdatet naar `'deposit_paid'` of `'paid'` (dit werkt NIET)

**Belangrijk**: 
- De originele functie werkte perfect voor status updates
- Alleen de `payment_provider` functionaliteit moet worden toegevoegd
- Geen andere logica mag worden gewijzigd

---

## 10. CODE DIE IS UITGEVOERD

**Script**: `migrations/20250203_add_payment_provider_to_booking_payments.sql`

**Volledige inhoud**: Zie sectie 2 hierboven voor de volledige CREATE OR REPLACE FUNCTION code.

**Status**: ✅ Uitgevoerd in Supabase SQL Editor
**Resultaat**: ❌ Functionaliteit gebroken - status updates werken niet meer

