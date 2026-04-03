# FASE 2.10.1 — Transaction Framework Analyse

**Datum:** 2025-02-24  
**Module:** Rihlaah Booking Module  
**Fase:** 2.10.1 - Transaction Framework (Analyse)

---

## 📋 Inhoudsopgave

1. [Overzicht](#1-overzicht)
2. [Flow 1: booking-create](#2-flow-1-booking-create)
3. [Flow 2: booking-checkout](#3-flow-2-booking-checkout)
4. [Flow 3: webhook-stripe](#4-flow-3-webhook-stripe)
5. [Flow 4: booking-complete](#5-flow-4-booking-complete)
6. [Supabase Transactie Opties](#6-supabase-transactie-opties)
7. [Schema Aanpassingen](#7-schema-aanpassingen)
8. [Prioritering](#8-prioritering)

---

## 1. Overzicht

### 1.1 Analyse Scope

Deze analyse onderzoekt **4 kritieke flows** die database transacties vereisen:

1. **booking-create** - Multi-table INSERT (booking + booking_pilgrims)
2. **booking-checkout** - Multi-table INSERT/UPDATE (payment + token + booking)
3. **webhook-stripe** - Multi-table UPDATE/INSERT (payment + booking + token)
4. **booking-complete** - Complexe multi-table operaties (pilgrims + booking_pilgrims + trip_pilgrims + booking)

### 1.2 Huidige Status

**Geen transacties geïmplementeerd:**

- Alle flows gebruiken individuele queries zonder transaction wrapper
- Geen rollback mechanisme bij failures
- Partial state risico's aanwezig in alle flows

**Supabase Edge Functions Limitaties:**

- Supabase JS client ondersteunt **geen native transactions** in Edge Functions
- Moet gebruik maken van PostgreSQL stored procedures (RPC) of workarounds

---

## 2. Flow 1: booking-create

### 2.1 Huidige Implementatie

**Bestand:** `supabase/functions/booking-create/index.ts`

**Database Operaties (in volgorde):**

1. `SELECT trips` - Trip verificatie (regel 47-51)
2. `RPC increment_booking_number` - Booking number generatie (regel 107-111) ✅ **Atomisch**
3. `INSERT bookings` - Booking aanmaken (regel 123-141)
4. `INSERT booking_pilgrims` - Pilgrims aanmaken (regel 214-217)

### 2.2 Statements die samen in transactie horen

**MUST HAVE (Kritiek):**

```typescript
// TRANSACTION START
BEGIN;

  -- Stap 1: INSERT booking
  INSERT INTO bookings (
    booking_number,
    organisation_id,
    trip_id,
    main_pilgrim_id,
    pilgrims_count,
    total_amount,
    rooms_amount,
    extras_amount,
    room_selection,
    extras_selection,
    payment_method,
    booking_status,
    payment_status
  ) VALUES (...);

  -- Stap 2: INSERT booking_pilgrims (bulk insert)
  INSERT INTO booking_pilgrims (
    booking_id,
    type,
    first_name,
    last_name,
    birthdate,
    gender,
    email,
    phone,
    preferred_roomtype
  ) VALUES (...), (...), ...;

COMMIT;
-- TRANSACTION END
```

**Reden:**

- Als `bookings` INSERT slaagt maar `booking_pilgrims` INSERT faalt → **orphan booking**
- Als `booking_pilgrims` INSERT slaagt maar `bookings` INSERT faalt → **onmogelijk** (FK constraint)
- **Risico:** Booking zonder pilgrims = inconsistent state

**SHOULD HAVE (Belangrijk):**

```typescript
// Optioneel: Prijsberekening in transactie (later)
BEGIN;
  -- Prijsberekening
  -- UPDATE bookings SET total_amount = ..., rooms_amount = ..., extras_amount = ...;
COMMIT;
```

**Reden:**

- Prijsberekening moet atomisch zijn met booking creation
- Voorkomt inconsistenties tussen `room_selection` en `total_amount`

**NICE TO HAVE (Later):**

- Booking number generatie in transactie (nu al atomisch via RPC)
- Trip verificatie in transactie (read-only, niet kritiek)

### 2.3 Risico's bij ontbreken transactie

#### Risico #1: Partial State - Booking zonder Pilgrims

**Scenario:**

```
1. INSERT bookings → SUCCESS (booking.id = "abc-123")
2. INSERT booking_pilgrims → FAILURE (database error, constraint violation, etc.)
3. Resultaat: Booking "abc-123" bestaat zonder pilgrims
```

**Impact:**

- ❌ Booking is incomplete
- ❌ `booking-complete` flow kan niet werken (geen pilgrims om te updaten)
- ❌ Data inconsistentie
- ❌ Manual cleanup vereist

**Waarschijnlijkheid:** 🟡 **MEDIUM** (database errors zijn zeldzaam, maar mogelijk)

#### Risico #2: Race Condition - Dubbele Booking Numbers

**Scenario:**

```
Request 1: RPC increment_booking_number → returns 1
Request 2: RPC increment_booking_number → returns 2
Request 1: INSERT bookings (booking_number = "BOOKING-XXX-001")
Request 2: INSERT bookings (booking_number = "BOOKING-XXX-002")
```

**Impact:**

- ✅ **GEEN RISICO** - Booking number generatie is al atomisch via RPC
- ✅ UNIQUE constraint op `booking_number` voorkomt duplicates

**Waarschijnlijkheid:** 🟢 **LOW** (al afgehandeld)

#### Risico #3: Inconsistente Prijzen

**Scenario:**

```
1. INSERT bookings (total_amount = 0) → SUCCESS
2. Prijsberekening (later) → FAILURE
3. Resultaat: Booking met total_amount = 0
```

**Impact:**

- ⚠️ Booking heeft incorrecte prijzen
- ⚠️ Checkout kan niet werken (prijzen zijn 0)
- ⚠️ Data inconsistentie

**Waarschijnlijkheid:** 🟡 **MEDIUM** (prijsberekening moet nog geïmplementeerd worden)

### 2.4 Voorstel voor Transaction Grenzen

**Transaction #1: Booking Creation (MUST HAVE)**

```typescript
BEGIN;
  INSERT INTO bookings (...);
  INSERT INTO booking_pilgrims (...);
COMMIT;
```

**Transaction #2: Price Calculation (SHOULD HAVE - later)**

```typescript
BEGIN;
  -- Calculate prices
  -- UPDATE bookings SET total_amount = ..., rooms_amount = ..., extras_amount = ...;
COMMIT;
```

### 2.5 Required RPC Modules

**RPC Function: `create_booking_with_pilgrims`**

```sql
CREATE OR REPLACE FUNCTION public.create_booking_with_pilgrims(
    p_booking_data JSONB,
    p_booking_pilgrims_data JSONB[]
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_booking_id UUID;
BEGIN
    -- Insert booking
    INSERT INTO bookings (
        booking_number,
        organisation_id,
        trip_id,
        main_pilgrim_id,
        pilgrims_count,
        total_amount,
        rooms_amount,
        extras_amount,
        room_selection,
        extras_selection,
        payment_method,
        booking_status,
        payment_status
    ) VALUES (
        p_booking_data->>'booking_number',
        (p_booking_data->>'organisation_id')::UUID,
        (p_booking_data->>'trip_id')::UUID,
        NULLIF(p_booking_data->>'main_pilgrim_id', 'null')::UUID,
        (p_booking_data->>'pilgrims_count')::INTEGER,
        (p_booking_data->>'total_amount')::NUMERIC,
        (p_booking_data->>'rooms_amount')::NUMERIC,
        (p_booking_data->>'extras_amount')::NUMERIC,
        p_booking_data->'room_selection',
        p_booking_data->'extras_selection',
        p_booking_data->>'payment_method',
        p_booking_data->>'booking_status',
        p_booking_data->>'payment_status'
    ) RETURNING id INTO v_booking_id;

    -- Insert booking_pilgrims (bulk)
    INSERT INTO booking_pilgrims (
        booking_id,
        type,
        first_name,
        last_name,
        birthdate,
        gender,
        email,
        phone,
        preferred_roomtype
    )
    SELECT
        v_booking_id,
        (bp->>'type')::TEXT,
        bp->>'first_name',
        bp->>'last_name',
        NULLIF(bp->>'birthdate', 'null')::DATE,
        NULLIF(bp->>'gender', 'null')::TEXT,
        NULLIF(bp->>'email', 'null')::TEXT,
        NULLIF(bp->>'phone', 'null')::TEXT,
        NULLIF(bp->>'preferred_roomtype', 'null')::TEXT
    FROM unnest(p_booking_pilgrims_data) AS bp;

    RETURN v_booking_id;
END;
$$;
```

**Idempotency:**

- ✅ `booking_number` heeft UNIQUE constraint → natuurlijke idempotency
- ⚠️ Geen idempotency key nodig (booking_number is al uniek)

---

## 3. Flow 2: booking-checkout

### 3.1 Huidige Implementatie

**Bestand:** `supabase/functions/booking-checkout/index.ts`

**Database Operaties (in volgorde):**

1. `SELECT bookings` - Booking ophalen (regel 51)
2. `SELECT organization_booking_settings` - Settings ophalen (regel 80)
3. `SELECT trip_booking_settings` - Settings ophalen (regel 79)
4. `SELECT organisaties` - Stripe account ophalen (regel 142)
5. `SELECT booking_pilgrims` - Main booker ophalen (regel 166-171)
6. **Stripe API Call** - Checkout Session aanmaken (regel 184-200) ⚠️ **Externe API**
7. `INSERT booking_payments` - Payment record aanmaken (regel 203-211)
8. `INSERT booking_completion_tokens` - Token aanmaken (regel 214-221)
9. `UPDATE bookings` - Payment status updaten (regel 229)

### 3.2 Statements die samen in transactie horen

**MUST HAVE (Kritiek):**

```typescript
// TRANSACTION START
BEGIN;

  -- Stap 1: Status check + lock (optimistic locking)
  SELECT id, version, booking_status, payment_status
  FROM bookings
  WHERE id = ? AND booking_status = 'pending' AND payment_status = 'unpaid'
  FOR UPDATE; -- Lock row

  -- Stap 2: INSERT booking_payment
  INSERT INTO booking_payments (
    booking_id,
    amount,
    currency,
    payment_type,
    stripe_checkout_session_id,
    stripe_status,
    application_fee_amount
  ) VALUES (...);

  -- Stap 3: INSERT booking_completion_tokens
  INSERT INTO booking_completion_tokens (
    booking_id,
    token,
    expires_at,
    used_at
  ) VALUES (...);

  -- Stap 4: UPDATE bookings (payment_status)
  UPDATE bookings
  SET payment_status = 'awaiting_payment',
      version = version + 1
  WHERE id = ? AND version = ?; -- Optimistic locking

COMMIT;
-- TRANSACTION END
```

**Reden:**

- Als `booking_payments` INSERT slaagt maar `booking_completion_tokens` INSERT faalt → **payment zonder token**
- Als `booking_completion_tokens` INSERT slaagt maar `bookings` UPDATE faalt → **token zonder status update**
- **Risico:** Inconsistente state tussen payment, token, en booking status

**SHOULD HAVE (Belangrijk):**

- Stripe Checkout Session creation **BINNEN** transactie (maar Stripe API is extern)
- **Workaround:** Stripe call **NA** transactie, maar met rollback mechanisme als Stripe faalt

**NICE TO HAVE (Later):**

- Flags check in transactie (read-only, niet kritiek)
- Settings ophalen in transactie (read-only, niet kritiek)

### 3.3 Risico's bij ontbreken transactie

#### Risico #1: Partial State - Payment zonder Token

**Scenario:**

```
1. INSERT booking_payments → SUCCESS
2. INSERT booking_completion_tokens → FAILURE (tabel bestaat niet, constraint violation, etc.)
3. UPDATE bookings → SUCCESS
4. Resultaat: Payment bestaat, maar geen token voor after-booking flow
```

**Impact:**

- ❌ After-booking flow kan niet werken (geen token)
- ❌ Gebruiker kan gegevens niet invullen
- ❌ Manual token generation vereist

**Waarschijnlijkheid:** 🔴 **HIGH** (tabel bestaat nog niet!)

#### Risico #2: Race Condition - Dubbele Checkout Sessions

**Scenario:**

```
Request 1: Check payment_status = "unpaid" → true
Request 2: Check payment_status = "unpaid" → true
Request 1: Stripe API call → SUCCESS (session_1)
Request 2: Stripe API call → SUCCESS (session_2)
Request 1: INSERT booking_payments (session_1) → SUCCESS
Request 2: INSERT booking_payments (session_2) → SUCCESS
Request 1: UPDATE bookings → "awaiting_payment"
Request 2: UPDATE bookings → "awaiting_payment"
```

**Impact:**

- ❌ Dubbele checkout sessions
- ❌ Dubbele payment records
- ❌ Gebruiker kan 2x betalen
- ❌ Data inconsistentie

**Waarschijnlijkheid:** 🟡 **MEDIUM** (concurrent requests mogelijk)

#### Risico #3: Status Update Race Condition

**Scenario:**

```
Request 1: Check booking_status = "pending" → true
Request 2: Check booking_status = "pending" → true
Request 1: UPDATE bookings → "awaiting_payment"
Request 2: UPDATE bookings → "awaiting_payment" (maar Request 1 is al bezig)
```

**Impact:**

- ⚠️ Beide requests gaan door
- ⚠️ Dubbele checkout mogelijk
- ⚠️ Geen locking mechanisme

**Waarschijnlijkheid:** 🟡 **MEDIUM** (concurrent requests mogelijk)

### 3.4 Voorstel voor Transaction Grenzen

**Transaction #1: Status Check + Lock + Payment + Token + Status Update (MUST HAVE)**

```typescript
BEGIN;
  -- Lock booking row
  SELECT ... FOR UPDATE;

  -- Insert payment
  INSERT INTO booking_payments (...);

  -- Insert token
  INSERT INTO booking_completion_tokens (...);

  -- Update booking status
  UPDATE bookings SET payment_status = 'awaiting_payment', version = version + 1 WHERE id = ? AND version = ?;
COMMIT;
```

**Transaction #2: Stripe API Call (SHOULD HAVE - met rollback)**

```typescript
// Stripe API call NA transactie
// Als Stripe faalt: rollback transactie (DELETE payment + token, UPDATE status terug)
```

### 3.5 Required RPC Modules

**RPC Function: `initiate_booking_checkout`**

```sql
CREATE OR REPLACE FUNCTION public.initiate_booking_checkout(
    p_booking_id UUID,
    p_payment_data JSONB,
    p_token_data JSONB,
    p_expected_version INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_current_version INTEGER;
    v_booking_status TEXT;
    v_payment_status TEXT;
    v_result JSONB;
BEGIN
    -- Lock booking row and check status
    SELECT version, booking_status, payment_status
    INTO v_current_version, v_booking_status, v_payment_status
    FROM bookings
    WHERE id = p_booking_id
    FOR UPDATE;

    -- Validate status
    IF v_booking_status != 'pending' OR v_payment_status != 'unpaid' THEN
        RAISE EXCEPTION 'Booking is not in pending/unpaid status';
    END IF;

    -- Validate version (optimistic locking)
    IF v_current_version != p_expected_version THEN
        RAISE EXCEPTION 'Version mismatch: expected %, got %', p_expected_version, v_current_version;
    END IF;

    -- Insert payment
    INSERT INTO booking_payments (
        booking_id,
        amount,
        currency,
        payment_type,
        stripe_checkout_session_id,
        stripe_status,
        application_fee_amount
    ) VALUES (
        p_booking_id,
        (p_payment_data->>'amount')::NUMERIC,
        p_payment_data->>'currency',
        p_payment_data->>'payment_type',
        p_payment_data->>'stripe_checkout_session_id',
        p_payment_data->>'stripe_status',
        (p_payment_data->>'application_fee_amount')::NUMERIC
    );

    -- Insert token
    INSERT INTO booking_completion_tokens (
        booking_id,
        token,
        expires_at,
        used_at
    ) VALUES (
        p_booking_id,
        p_token_data->>'token',
        (p_token_data->>'expires_at')::TIMESTAMPTZ,
        NULL
    );

    -- Update booking status
    UPDATE bookings
    SET payment_status = 'awaiting_payment',
        version = version + 1
    WHERE id = p_booking_id;

    -- Return result
    v_result := jsonb_build_object(
        'success', true,
        'booking_id', p_booking_id,
        'new_version', v_current_version + 1
    );

    RETURN v_result;
END;
$$;
```

**Idempotency:**

- ✅ `stripe_checkout_session_id` heeft UNIQUE constraint → natuurlijke idempotency
- ⚠️ Idempotency key nodig voor retry scenarios

---

## 4. Flow 3: webhook-stripe

### 4.1 Huidige Implementatie

**Bestand:** `supabase/functions/webhook-stripe/index.ts`

**Event Handler: `checkout.session.completed`**

**Database Operaties (in volgorde):**

1. `SELECT bookings` - Booking ophalen (regel 151)
2. **Idempotency Check** - Check `payment_status === "paid"` (regel 154-157) ⚠️ **Niet atomisch**
3. `SELECT booking_payments` - Payment record vinden (regel 160-164)
4. `UPDATE booking_payments` - Payment updaten (regel 173-176) OF `INSERT booking_payments` (regel 179-189)
5. `UPDATE bookings` - Payment status updaten (regel 198)
6. `UPDATE bookings` - Booking status updaten (regel 199)
7. `SELECT booking_completion_tokens` - Token check (regel 203-208)
8. `INSERT booking_completion_tokens` - Token aanmaken (regel 214-221) (als niet bestaat)

**Event Handler: `payment_intent.payment_failed`**

**Database Operaties (in volgorde):**

1. `SELECT booking_payments` - Payment record vinden (regel 278-282)
2. `UPDATE booking_payments` - Payment status updaten (regel 292-294)
3. `UPDATE bookings` - Payment status updaten (regel 297)

### 4.2 Statements die samen in transactie horen

**MUST HAVE (Kritiek):**

#### Handler: checkout.session.completed

```typescript
// TRANSACTION START
BEGIN;

  -- Stap 1: Idempotency check + lock
  SELECT id, version, payment_status, booking_status
  FROM bookings
  WHERE id = ?
  FOR UPDATE; -- Lock row

  -- Check if already processed
  IF payment_status = 'paid' THEN
    ROLLBACK;
    RETURN; -- Already processed
  END IF;

  -- Stap 2: Find or create payment record
  SELECT id FROM booking_payments
  WHERE stripe_checkout_session_id = ?
  FOR UPDATE;

  IF FOUND THEN
    UPDATE booking_payments SET stripe_status = 'paid', stripe_payment_intent_id = ? WHERE id = ?;
  ELSE
    INSERT INTO booking_payments (...);
  END IF;

  -- Stap 3: Update booking statuses
  UPDATE bookings
  SET payment_status = 'paid',
      booking_status = 'confirmed',
      version = version + 1
  WHERE id = ? AND version = ?; -- Optimistic locking

  -- Stap 4: Find or create token
  SELECT token FROM booking_completion_tokens
  WHERE booking_id = ? AND used_at IS NULL;

  IF NOT FOUND THEN
    INSERT INTO booking_completion_tokens (...);
  END IF;

COMMIT;
-- TRANSACTION END
```

**Reden:**

- Als `booking_payments` UPDATE slaagt maar `bookings` UPDATE faalt → **payment paid, maar booking niet confirmed**
- Als `bookings` UPDATE slaagt maar `booking_completion_tokens` INSERT faalt → **booking confirmed, maar geen token**
- **Risico:** Inconsistente state tussen payment, booking, en token

#### Handler: payment_intent.payment_failed

```typescript
// TRANSACTION START
BEGIN;

  -- Stap 1: Find payment + lock
  SELECT id, booking_id FROM booking_payments
  WHERE stripe_payment_intent_id = ?
  FOR UPDATE;

  -- Stap 2: Update payment status
  UPDATE booking_payments SET stripe_status = 'failed' WHERE id = ?;

  -- Stap 3: Update booking status
  UPDATE bookings
  SET payment_status = 'failed',
      version = version + 1
  WHERE id = ? AND version = ?; -- Optimistic locking

COMMIT;
-- TRANSACTION END
```

**Reden:**

- Als `booking_payments` UPDATE slaagt maar `bookings` UPDATE faalt → **payment failed, maar booking status niet updated**
- **Risico:** Inconsistente state tussen payment en booking

**SHOULD HAVE (Belangrijk):**

- Idempotency check in transactie (nu buiten transactie)
- Webhook event tracking (voor debugging)

**NICE TO HAVE (Later):**

- Email sending in transactie (niet kritiek, kan async)

### 4.3 Risico's bij ontbreken transactie

#### Risico #1: Double Webhook Processing

**Scenario:**

```
Webhook 1: Check payment_status = "paid" → false
Webhook 2: Check payment_status = "paid" → false
Webhook 1: UPDATE bookings → "paid"
Webhook 2: UPDATE bookings → "paid" (duplicate processing!)
```

**Impact:**

- ❌ Dubbele status updates
- ❌ Dubbele payment records mogelijk
- ❌ Inconsistente state

**Waarschijnlijkheid:** 🟡 **MEDIUM** (Stripe kan webhooks meerdere keren sturen)

#### Risico #2: Partial State - Payment Updated, Booking Not

**Scenario:**

```
1. UPDATE booking_payments → SUCCESS (stripe_status = "paid")
2. UPDATE bookings → FAILURE (constraint violation, database error, etc.)
3. Resultaat: Payment is "paid", maar booking is nog "awaiting_payment"
```

**Impact:**

- ❌ Inconsistente state
- ❌ Booking status klopt niet
- ❌ Gebruiker ziet verkeerde status
- ❌ Manual fix vereist

**Waarschijnlijkheid:** 🟡 **MEDIUM** (database errors zijn zeldzaam, maar mogelijk)

#### Risico #3: Race Condition - Payment Record Creation

**Scenario:**

```
Webhook 1: SELECT booking_payments → NOT FOUND
Webhook 2: SELECT booking_payments → NOT FOUND
Webhook 1: INSERT booking_payments → SUCCESS
Webhook 2: INSERT booking_payments → FAILURE (UNIQUE constraint violation)
```

**Impact:**

- ⚠️ Eén webhook faalt (maar wordt afgehandeld)
- ⚠️ Geen transactie → kan inconsistent zijn

**Waarschijnlijkheid:** 🟢 **LOW** (wordt afgehandeld met UNIQUE constraint)

### 4.4 Voorstel voor Transaction Grenzen

**Transaction #1: Checkout Session Completed (MUST HAVE)**

```typescript
BEGIN;
  -- Lock + idempotency check
  SELECT ... FOR UPDATE;

  -- Update/create payment
  UPDATE/INSERT booking_payments;

  -- Update booking statuses
  UPDATE bookings SET payment_status = 'paid', booking_status = 'confirmed', version = version + 1;

  -- Find/create token
  SELECT/INSERT booking_completion_tokens;
COMMIT;
```

**Transaction #2: Payment Failed (MUST HAVE)**

```typescript
BEGIN;
  -- Find payment + lock
  SELECT ... FOR UPDATE;

  -- Update payment
  UPDATE booking_payments SET stripe_status = 'failed';

  -- Update booking
  UPDATE bookings SET payment_status = 'failed', version = version + 1;
COMMIT;
```

### 4.5 Required RPC Modules

**RPC Function: `process_checkout_session_completed`**

```sql
CREATE OR REPLACE FUNCTION public.process_checkout_session_completed(
    p_booking_id UUID,
    p_stripe_checkout_session_id TEXT,
    p_stripe_payment_intent_id TEXT,
    p_amount NUMERIC,
    p_currency TEXT,
    p_payment_type TEXT,
    p_expected_version INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_current_version INTEGER;
    v_payment_status TEXT;
    v_payment_id UUID;
    v_token_exists BOOLEAN;
    v_result JSONB;
BEGIN
    -- Lock booking row and check status
    SELECT version, payment_status
    INTO v_current_version, v_payment_status
    FROM bookings
    WHERE id = p_booking_id
    FOR UPDATE;

    -- Idempotency check
    IF v_payment_status = 'paid' THEN
        RETURN jsonb_build_object('success', false, 'reason', 'already_processed');
    END IF;

    -- Validate version (optimistic locking)
    IF v_current_version != p_expected_version THEN
        RAISE EXCEPTION 'Version mismatch: expected %, got %', p_expected_version, v_current_version;
    END IF;

    -- Find or create payment record
    SELECT id INTO v_payment_id
    FROM booking_payments
    WHERE stripe_checkout_session_id = p_stripe_checkout_session_id
    FOR UPDATE;

    IF v_payment_id IS NOT NULL THEN
        -- Update existing payment
        UPDATE booking_payments
        SET stripe_payment_intent_id = p_stripe_payment_intent_id,
            stripe_status = 'paid'
        WHERE id = v_payment_id;
    ELSE
        -- Create new payment record
        INSERT INTO booking_payments (
            booking_id,
            amount,
            currency,
            payment_type,
            stripe_checkout_session_id,
            stripe_payment_intent_id,
            stripe_status
        ) VALUES (
            p_booking_id,
            p_amount,
            p_currency,
            p_payment_type,
            p_stripe_checkout_session_id,
            p_stripe_payment_intent_id,
            'paid'
        ) RETURNING id INTO v_payment_id;
    END IF;

    -- Update booking statuses
    UPDATE bookings
    SET payment_status = 'paid',
        booking_status = 'confirmed',
        version = version + 1
    WHERE id = p_booking_id;

    -- Find or create token
    SELECT EXISTS(
        SELECT 1 FROM booking_completion_tokens
        WHERE booking_id = p_booking_id AND used_at IS NULL
    ) INTO v_token_exists;

    IF NOT v_token_exists THEN
        -- Generate token (simplified, actual token generation in application)
        INSERT INTO booking_completion_tokens (
            booking_id,
            token,
            expires_at,
            used_at
        ) VALUES (
            p_booking_id,
            gen_random_uuid()::TEXT, -- Simplified, use actual token generation
            now() + INTERVAL '14 days',
            NULL
        );
    END IF;

    -- Return result
    v_result := jsonb_build_object(
        'success', true,
        'booking_id', p_booking_id,
        'payment_id', v_payment_id,
        'new_version', v_current_version + 1
    );

    RETURN v_result;
END;
$$;
```

**RPC Function: `process_payment_failed`**

```sql
CREATE OR REPLACE FUNCTION public.process_payment_failed(
    p_stripe_payment_intent_id TEXT,
    p_expected_version INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_booking_id UUID;
    v_payment_id UUID;
    v_current_version INTEGER;
    v_result JSONB;
BEGIN
    -- Find payment + lock
    SELECT booking_id, id
    INTO v_booking_id, v_payment_id
    FROM booking_payments
    WHERE stripe_payment_intent_id = p_stripe_payment_intent_id
    FOR UPDATE;

    IF v_booking_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'reason', 'payment_not_found');
    END IF;

    -- Lock booking row
    SELECT version
    INTO v_current_version
    FROM bookings
    WHERE id = v_booking_id
    FOR UPDATE;

    -- Validate version (optimistic locking)
    IF v_current_version != p_expected_version THEN
        RAISE EXCEPTION 'Version mismatch: expected %, got %', p_expected_version, v_current_version;
    END IF;

    -- Update payment status
    UPDATE booking_payments
    SET stripe_status = 'failed'
    WHERE id = v_payment_id;

    -- Update booking status
    UPDATE bookings
    SET payment_status = 'failed',
        version = version + 1
    WHERE id = v_booking_id;

    -- Return result
    v_result := jsonb_build_object(
        'success', true,
        'booking_id', v_booking_id,
        'payment_id', v_payment_id,
        'new_version', v_current_version + 1
    );

    RETURN v_result;
END;
$$;
```

**Idempotency:**

- ✅ `stripe_checkout_session_id` heeft UNIQUE constraint → natuurlijke idempotency
- ✅ `stripe_payment_intent_id` heeft UNIQUE constraint → natuurlijke idempotency
- ⚠️ Idempotency key nodig voor webhook event tracking

---

## 5. Flow 4: booking-complete

### 5.1 Huidige Implementatie

**Bestand:** `supabase/functions/booking-complete/index.ts`

**Database Operaties (in volgorde):**

1. `SELECT booking_completion_tokens` - Token validatie (regel 49-53)
2. **Token Validatie** - Check `used_at`, `expires_at` (regel 65-83)
3. `SELECT bookings` - Booking ophalen (regel 86-90)
4. `SELECT booking_pilgrims` - Pilgrims ophalen (regel 102-106)
5. **Loop per pilgrim:**
   - `UPDATE pilgrims` OF `INSERT pilgrims` (regel 177-195 OF 228-252)
   - `SELECT booking_pilgrims` (email) (regel 217-221 OF 279-284)
   - `UPDATE booking_pilgrims` (regel 287-297)
   - `INSERT trip_pilgrims` (regel 324-332)
6. `UPDATE bookings` - Main pilgrim ID updaten (regel 360-363)
7. `UPDATE booking_completion_tokens` - Token markeren als gebruikt (regel 372-375)

### 5.2 Statements die samen in transactie horen

**MUST HAVE (Kritiek):**

```typescript
// TRANSACTION START
BEGIN;

  -- Stap 1: Token validatie + lock
  SELECT booking_id, used_at, expires_at
  FROM booking_completion_tokens
  WHERE token = ?
  FOR UPDATE; -- Lock row

  -- Validate token
  IF used_at IS NOT NULL THEN
    ROLLBACK;
    RAISE EXCEPTION 'Token already used';
  END IF;

  IF expires_at < now() THEN
    ROLLBACK;
    RAISE EXCEPTION 'Token expired';
  END IF;

  -- Stap 2: Lock booking row
  SELECT id, version FROM bookings WHERE id = ? FOR UPDATE;

  -- Stap 3: Loop per pilgrim (alle operaties atomisch)
  FOR EACH pilgrim IN pilgrims LOOP
    -- Create/update pilgrim
    INSERT INTO pilgrims (...) ON CONFLICT (...) DO UPDATE ...;

    -- Update booking_pilgrim
    UPDATE booking_pilgrims SET pilgrim_id = ?, ... WHERE id = ?;

    -- Insert trip_pilgrim
    INSERT INTO trip_pilgrims (...) ON CONFLICT DO NOTHING;
  END LOOP;

  -- Stap 4: Update booking main_pilgrim_id
  UPDATE bookings SET main_pilgrim_id = ?, version = version + 1 WHERE id = ?;

  -- Stap 5: Mark token as used
  UPDATE booking_completion_tokens SET used_at = now() WHERE token = ?;

COMMIT;
-- TRANSACTION END
```

**Reden:**

- Als `pilgrims` INSERT slaagt maar `trip_pilgrims` INSERT faalt → **pilgrim zonder trip_pilgrim**
- Als `trip_pilgrims` INSERT slaagt maar `booking_pilgrims` UPDATE faalt → **trip_pilgrim zonder booking_pilgrim link**
- Als alle pilgrims verwerkt zijn maar `bookings` UPDATE faalt → **pilgrims zonder main_pilgrim_id**
- Als alles slaagt maar `booking_completion_tokens` UPDATE faalt → **token niet gemarkeerd als gebruikt**
- **Risico:** Zeer complexe partial state scenario's mogelijk

**SHOULD HAVE (Belangrijk):**

- Token validatie in transactie (nu buiten transactie)
- Optimistic locking voor booking updates

**NICE TO HAVE (Later):**

- Batch processing voor grote aantallen pilgrims (performance)

### 5.3 Risico's bij ontbreken transactie

#### Risico #1: Partial State - Pilgrims zonder Trip_Pilgrims

**Scenario:**

```
Pilgrim 1: INSERT pilgrims → SUCCESS
Pilgrim 1: UPDATE booking_pilgrims → SUCCESS
Pilgrim 1: INSERT trip_pilgrims → SUCCESS
Pilgrim 2: INSERT pilgrims → SUCCESS
Pilgrim 2: UPDATE booking_pilgrims → SUCCESS
Pilgrim 2: INSERT trip_pilgrims → FAILURE (constraint violation, database error, etc.)
Pilgrim 3: ... (niet verwerkt)
Resultaat: Pilgrim 1 is compleet, Pilgrim 2 heeft geen trip_pilgrim, Pilgrim 3 is niet verwerkt
```

**Impact:**

- ❌ Incomplete pilgrim data
- ❌ Pilgrim 2 kan niet worden toegewezen aan groepen/kamers
- ❌ Manual fix vereist
- ❌ Data inconsistentie

**Waarschijnlijkheid:** 🟡 **MEDIUM** (database errors zijn zeldzaam, maar mogelijk)

#### Risico #2: Race Condition - Token Usage

**Scenario:**

```
Request 1: Check token.used_at IS NULL → true
Request 2: Check token.used_at IS NULL → true
Request 1: Process pilgrims → SUCCESS
Request 2: Process pilgrims → SUCCESS (duplicate processing!)
Request 1: UPDATE token.used_at = now()
Request 2: UPDATE token.used_at = now()
```

**Impact:**

- ❌ Dubbele pilgrims records
- ❌ Dubbele trip_pilgrims entries
- ❌ Data corruptie
- ❌ Inconsistente state

**Waarschijnlijkheid:** 🟡 **MEDIUM** (concurrent requests mogelijk)

#### Risico #3: Partial State - Token niet gemarkeerd als gebruikt

**Scenario:**

```
1. Alle pilgrims verwerkt → SUCCESS
2. UPDATE bookings → SUCCESS
3. UPDATE booking_completion_tokens → FAILURE (database error, etc.)
4. Resultaat: Token is niet gemarkeerd als gebruikt, kan opnieuw gebruikt worden
```

**Impact:**

- ❌ Token kan opnieuw gebruikt worden
- ❌ Dubbele verwerking mogelijk
- ❌ Data corruptie risico

**Waarschijnlijkheid:** 🟢 **LOW** (database errors zijn zeldzaam)

### 5.4 Voorstel voor Transaction Grenzen

**Transaction #1: Complete Booking Flow (MUST HAVE)**

```typescript
BEGIN;
  -- Token validatie + lock
  SELECT ... FOR UPDATE;

  -- Lock booking
  SELECT ... FOR UPDATE;

  -- Loop: pilgrims + booking_pilgrims + trip_pilgrims
  FOR EACH pilgrim LOOP
    INSERT/UPDATE pilgrims;
    UPDATE booking_pilgrims;
    INSERT trip_pilgrims;
  END LOOP;

  -- Update booking
  UPDATE bookings SET main_pilgrim_id = ?, version = version + 1;

  -- Mark token as used
  UPDATE booking_completion_tokens SET used_at = now();
COMMIT;
```

### 5.5 Required RPC Modules

**RPC Function: `complete_booking_with_pilgrims`**

```sql
CREATE OR REPLACE FUNCTION public.complete_booking_with_pilgrims(
    p_token TEXT,
    p_pilgrims_data JSONB[],
    p_expected_version INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_booking_id UUID;
    v_token_used_at TIMESTAMPTZ;
    v_token_expires_at TIMESTAMPTZ;
    v_current_version INTEGER;
    v_main_pilgrim_id UUID;
    v_pilgrim_id UUID;
    v_result JSONB;
    v_pilgrim JSONB;
BEGIN
    -- Lock token row and validate
    SELECT booking_id, used_at, expires_at
    INTO v_booking_id, v_token_used_at, v_token_expires_at
    FROM booking_completion_tokens
    WHERE token = p_token
    FOR UPDATE;

    IF v_booking_id IS NULL THEN
        RAISE EXCEPTION 'Token not found';
    END IF;

    IF v_token_used_at IS NOT NULL THEN
        RAISE EXCEPTION 'Token already used';
    END IF;

    IF v_token_expires_at < now() THEN
        RAISE EXCEPTION 'Token expired';
    END IF;

    -- Lock booking row
    SELECT version
    INTO v_current_version
    FROM bookings
    WHERE id = v_booking_id
    FOR UPDATE;

    -- Validate version (optimistic locking)
    IF v_current_version != p_expected_version THEN
        RAISE EXCEPTION 'Version mismatch: expected %, got %', p_expected_version, v_current_version;
    END IF;

    -- Process each pilgrim
    FOR v_pilgrim IN SELECT * FROM unnest(p_pilgrims_data) LOOP
        -- Create or update pilgrim
        INSERT INTO pilgrims (
            organisatie_id,
            voornaam,
            achternaam,
            geboortedatum,
            geslacht,
            email,
            mobiel,
            adres,
            postcode,
            woonplaats,
            voorkeurstaal,
            nationaliteit,
            paspoortnummer,
            paspoort_vervaldatum,
            visum_status,
            noodcontact_naam,
            noodcontact_mobiel,
            noodcontact_relatie,
            voorkeursmethode_contact
        ) VALUES (
            (v_pilgrim->>'organisation_id')::UUID,
            v_pilgrim->>'first_name',
            v_pilgrim->>'last_name',
            NULLIF(v_pilgrim->>'birthdate', 'null')::DATE,
            v_pilgrim->>'gender',
            v_pilgrim->>'email',
            COALESCE(v_pilgrim->>'phone', ''),
            '',
            '',
            '',
            'Nederlands',
            NULLIF(v_pilgrim->>'nationaliteit', 'null')::TEXT,
            NULLIF(v_pilgrim->>'paspoortnummer', 'null')::TEXT,
            NULLIF(v_pilgrim->>'paspoort_vervaldatum', 'null')::DATE,
            NULLIF(v_pilgrim->>'visum_status', 'null')::TEXT,
            NULLIF(v_pilgrim->>'noodcontact_naam', 'null')::TEXT,
            NULLIF(v_pilgrim->>'noodcontact_mobiel', 'null')::TEXT,
            NULLIF(v_pilgrim->>'noodcontact_relatie', 'null')::TEXT,
            NULLIF(v_pilgrim->>'voorkeursmethode_contact', 'null')::TEXT
        )
        ON CONFLICT (email, organisatie_id) DO UPDATE SET
            voornaam = EXCLUDED.voornaam,
            achternaam = EXCLUDED.achternaam,
            geboortedatum = EXCLUDED.geboortedatum,
            geslacht = EXCLUDED.geslacht,
            nationaliteit = EXCLUDED.nationaliteit,
            paspoortnummer = EXCLUDED.paspoortnummer,
            paspoort_vervaldatum = EXCLUDED.paspoort_vervaldatum,
            visum_status = EXCLUDED.visum_status,
            noodcontact_naam = EXCLUDED.noodcontact_naam,
            noodcontact_mobiel = EXCLUDED.noodcontact_mobiel,
            noodcontact_relatie = EXCLUDED.noodcontact_relatie,
            voorkeursmethode_contact = EXCLUDED.voorkeursmethode_contact
        RETURNING id INTO v_pilgrim_id;

        -- Update booking_pilgrim
        UPDATE booking_pilgrims
        SET pilgrim_id = v_pilgrim_id,
            first_name = v_pilgrim->>'first_name',
            last_name = v_pilgrim->>'last_name',
            birthdate = NULLIF(v_pilgrim->>'birthdate', 'null')::DATE,
            gender = v_pilgrim->>'gender'
        WHERE id = (v_pilgrim->>'booking_pilgrim_id')::UUID;

        -- Store main_pilgrim_id
        IF (v_pilgrim->>'type')::TEXT = 'main' THEN
            v_main_pilgrim_id := v_pilgrim_id;
        END IF;

        -- Insert trip_pilgrim
        INSERT INTO trip_pilgrims (
            trip_id,
            pilgrim_id,
            booking_number,
            co_bookers_together,
            room_type_booked
        )
        SELECT
            trip_id,
            v_pilgrim_id,
            booking_number,
            true,
            NULLIF(v_pilgrim->>'room_type_booked', 'null')::TEXT
        FROM bookings
        WHERE id = v_booking_id
        ON CONFLICT DO NOTHING;
    END LOOP;

    -- Update booking main_pilgrim_id
    IF v_main_pilgrim_id IS NOT NULL THEN
        UPDATE bookings
        SET main_pilgrim_id = v_main_pilgrim_id,
            version = version + 1
        WHERE id = v_booking_id;
    END IF;

    -- Mark token as used
    UPDATE booking_completion_tokens
    SET used_at = now()
    WHERE token = p_token;

    -- Return result
    v_result := jsonb_build_object(
        'success', true,
        'booking_id', v_booking_id,
        'pilgrims_processed', array_length(p_pilgrims_data, 1),
        'new_version', v_current_version + 1
    );

    RETURN v_result;
END;
$$;
```

**Idempotency:**

- ✅ Token `used_at` check → natuurlijke idempotency
- ⚠️ Geen idempotency key nodig (token is al uniek)

---

## 6. Supabase Transactie Opties

### 6.1 Optie 1: PostgreSQL Stored Procedures (RPC) ✅ **AANBEVOLEN**

**Beschrijving:**
Maak PostgreSQL stored procedures die transacties uitvoeren en aanroepbaar zijn via Supabase RPC.

**Voordelen:**

- ✅ Native PostgreSQL transacties (`BEGIN` / `COMMIT` / `ROLLBACK`)
- ✅ Atomische operaties
- ✅ Performance (server-side)
- ✅ Security (SECURITY DEFINER)
- ✅ Edge Function friendly (via `.rpc()`)

**Nadelen:**

- ⚠️ SQL code (minder type-safe dan TypeScript)
- ⚠️ Moeilijker te debuggen
- ⚠️ Version control voor SQL

**Implementatie:**

```typescript
// Edge Function
const { data, error } = await supabase.rpc('create_booking_with_pilgrims', {
  p_booking_data: bookingData,
  p_booking_pilgrims_data: pilgrimsData,
});
```

**Gebruik:**

- ✅ **MUST HAVE** voor alle kritieke flows
- ✅ Beste optie voor complexe multi-table operaties

---

### 6.2 Optie 2: Optimistic Locking (Version Column)

**Beschrijving:**
Voeg `version` kolom toe aan `bookings` tabel en gebruik voor optimistic locking.

**Voordelen:**

- ✅ Geen stored procedures nodig
- ✅ Type-safe (TypeScript)
- ✅ Eenvoudig te implementeren
- ✅ Goed voor concurrentie controle

**Nadelen:**

- ⚠️ Geen echte transacties (geen rollback)
- ⚠️ Retry logic vereist
- ⚠️ Kan leiden tot retry loops

**Implementatie:**

```typescript
// Check version
const { data: booking } = await supabase
  .from('bookings')
  .select('version')
  .eq('id', bookingId)
  .single();

// Update with version check
const { error } = await supabase
  .from('bookings')
  .update({
    payment_status: 'paid',
    version: booking.version + 1,
  })
  .eq('id', bookingId)
  .eq('version', booking.version); // Optimistic lock

if (error || !data) {
  // Version mismatch, retry
}
```

**Gebruik:**

- ✅ **SHOULD HAVE** voor status updates
- ✅ Combinatie met RPC voor beste resultaat

---

### 6.3 Optie 3: Application-Level Transactions (Niet Aanbevolen)

**Beschrijving:**
Simuleer transacties in application code met rollback logic.

**Voordelen:**

- ✅ Geen database wijzigingen
- ✅ Type-safe

**Nadelen:**

- ❌ Geen echte atomische operaties
- ❌ Complexe rollback logic
- ❌ Partial state risico's blijven
- ❌ Moeilijk te onderhouden

**Gebruik:**

- ❌ **NIET AANBEVOLEN** - Gebruik RPC in plaats daarvan

---

### 6.4 Aanbevolen Aanpak

**Combinatie van Optie 1 + Optie 2:**

1. **RPC Functions** voor complexe multi-table operaties:
   - `create_booking_with_pilgrims`
   - `initiate_booking_checkout`
   - `process_checkout_session_completed`
   - `process_payment_failed`
   - `complete_booking_with_pilgrims`

2. **Optimistic Locking** voor eenvoudige status updates:
   - Booking status updates
   - Payment status updates

3. **Version Column** op `bookings` tabel:
   - Voor optimistic locking
   - Voor concurrentie controle

---

## 7. Schema Aanpassingen

### 7.1 MUST HAVE Schema Wijzigingen

#### 7.1.1 Version Column op bookings

```sql
ALTER TABLE public.bookings
ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;

CREATE INDEX IF NOT EXISTS idx_bookings_version
ON public.bookings(id, version);
```

**Reden:**

- Optimistic locking voor status updates
- Concurrentie controle
- Race condition preventie

---

#### 7.1.2 booking_completion_tokens Tabel

```sql
CREATE TABLE IF NOT EXISTS public.booking_completion_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
    token TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE INDEX idx_booking_completion_tokens_token
ON public.booking_completion_tokens(token);

CREATE INDEX idx_booking_completion_tokens_booking_id
ON public.booking_completion_tokens(booking_id);

CREATE INDEX idx_booking_completion_tokens_expires_at
ON public.booking_completion_tokens(expires_at);

CREATE INDEX idx_booking_completion_tokens_used_at
ON public.booking_completion_tokens(used_at) WHERE used_at IS NULL;
```

**Reden:**

- Tabel bestaat nog niet
- Vereist voor checkout, webhook, en complete flows
- UNIQUE constraint op token voor idempotency

---

#### 7.1.3 UNIQUE Constraints voor Idempotency

```sql
-- booking_payments
ALTER TABLE public.booking_payments
ADD CONSTRAINT unique_stripe_checkout_session_id
UNIQUE (stripe_checkout_session_id);

ALTER TABLE public.booking_payments
ADD CONSTRAINT unique_stripe_payment_intent_id
UNIQUE (stripe_payment_intent_id);
```

**Reden:**

- Natuurlijke idempotency voor Stripe webhooks
- Voorkomt dubbele payment records

---

### 7.2 SHOULD HAVE Schema Wijzigingen

#### 7.2.1 Indexes voor Performance

```sql
-- bookings (voor locking)
CREATE INDEX IF NOT EXISTS idx_bookings_id_version
ON public.bookings(id, version);

-- booking_payments (voor webhook lookups)
CREATE INDEX IF NOT EXISTS idx_booking_payments_stripe_checkout_session_id
ON public.booking_payments(stripe_checkout_session_id);

CREATE INDEX IF NOT EXISTS idx_booking_payments_stripe_payment_intent_id
ON public.booking_payments(stripe_payment_intent_id);
```

**Reden:**

- Performance optimalisatie voor locking
- Snellere webhook lookups

---

#### 7.2.2 CHECK Constraints voor Data Integriteit

```sql
-- bookings
ALTER TABLE public.bookings
ADD CONSTRAINT check_booking_status
CHECK (booking_status IN ('pending', 'confirmed', 'cancelled'));

ALTER TABLE public.bookings
ADD CONSTRAINT check_payment_status
CHECK (payment_status IN ('unpaid', 'awaiting_payment', 'deposit_paid', 'paid', 'failed'));

ALTER TABLE public.bookings
ADD CONSTRAINT check_pilgrims_count_positive
CHECK (pilgrims_count > 0);

ALTER TABLE public.bookings
ADD CONSTRAINT check_amounts_non_negative
CHECK (total_amount >= 0 AND rooms_amount >= 0 AND extras_amount >= 0);
```

**Reden:**

- Data integriteit
- Voorkomt invalid states

---

### 7.3 NICE TO HAVE Schema Wijzigingen

#### 7.3.1 Updated_at Triggers

```sql
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_bookings_updated_at
BEFORE UPDATE ON public.bookings
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();
```

**Reden:**

- Automatische `updated_at` updates
- Audit trail

---

## 8. Prioritering

### 8.1 MUST HAVE (Kritiek - Direct Implementeren)

1. ✅ **booking_completion_tokens tabel** - Blokkeert 3 flows
2. ✅ **Version column op bookings** - Vereist voor optimistic locking
3. ✅ **RPC Function: create_booking_with_pilgrims** - booking-create flow
4. ✅ **RPC Function: initiate_booking_checkout** - booking-checkout flow
5. ✅ **RPC Function: process_checkout_session_completed** - webhook-stripe flow
6. ✅ **RPC Function: process_payment_failed** - webhook-stripe flow
7. ✅ **RPC Function: complete_booking_with_pilgrims** - booking-complete flow
8. ✅ **UNIQUE constraints op Stripe IDs** - Idempotency voor webhooks

**Impact:** 🔴 **CRITICAL** - Blokkeert alle flows zonder transacties

---

### 8.2 SHOULD HAVE (Belangrijk - Binnen 1 Week)

1. ✅ **Optimistic locking implementatie** - Race condition preventie
2. ✅ **CHECK constraints** - Data integriteit
3. ✅ **Performance indexes** - Locking optimalisatie
4. ✅ **Idempotency tracking** - Webhook event tracking

**Impact:** 🟠 **HIGH** - Verbeterd data integriteit en performance

---

### 8.3 NICE TO HAVE (Later - Binnen 1 Maand)

1. ✅ **Updated_at triggers** - Audit trail
2. ✅ **Batch processing** - Performance voor grote aantallen
3. ✅ **Transaction logging** - Debugging en monitoring

**Impact:** 🟡 **MEDIUM** - Nice to have features

---

## 9. Samenvatting

### 9.1 Kritieke Transactie Requirements

| Flow                       | Transactie Scope                                              | RPC Function                         | Prioriteit  |
| -------------------------- | ------------------------------------------------------------- | ------------------------------------ | ----------- |
| booking-create             | booking + booking_pilgrims                                    | `create_booking_with_pilgrims`       | 🔴 CRITICAL |
| booking-checkout           | payment + token + booking                                     | `initiate_booking_checkout`          | 🔴 CRITICAL |
| webhook-stripe (completed) | payment + booking + token                                     | `process_checkout_session_completed` | 🔴 CRITICAL |
| webhook-stripe (failed)    | payment + booking                                             | `process_payment_failed`             | 🔴 CRITICAL |
| booking-complete           | token + pilgrims + booking_pilgrims + trip_pilgrims + booking | `complete_booking_with_pilgrims`     | 🔴 CRITICAL |

### 9.2 Database Wijzigingen

| Wijziging                         | Type           | Prioriteit  |
| --------------------------------- | -------------- | ----------- |
| `bookings.version` column         | ADD COLUMN     | 🔴 CRITICAL |
| `booking_completion_tokens` table | CREATE TABLE   | 🔴 CRITICAL |
| UNIQUE constraints (Stripe IDs)   | ADD CONSTRAINT | 🔴 CRITICAL |
| CHECK constraints                 | ADD CONSTRAINT | 🟠 HIGH     |
| Performance indexes               | CREATE INDEX   | 🟠 HIGH     |
| Updated_at triggers               | CREATE TRIGGER | 🟡 MEDIUM   |

### 9.3 Code Wijzigingen

| Bestand                           | Wijziging                                                                   | Prioriteit  |
| --------------------------------- | --------------------------------------------------------------------------- | ----------- |
| `booking-create/index.ts`         | Gebruik RPC `create_booking_with_pilgrims`                                  | 🔴 CRITICAL |
| `booking-checkout/index.ts`       | Gebruik RPC `initiate_booking_checkout`                                     | 🔴 CRITICAL |
| `webhook-stripe/index.ts`         | Gebruik RPC `process_checkout_session_completed` + `process_payment_failed` | 🔴 CRITICAL |
| `booking-complete/index.ts`       | Gebruik RPC `complete_booking_with_pilgrims`                                | 🔴 CRITICAL |
| `_shared/db/transaction.utils.ts` | Helper utilities (optioneel)                                                | 🟠 HIGH     |

---

**Einde FASE_2_10_1_TRANSACTIE_ANALYSE**
