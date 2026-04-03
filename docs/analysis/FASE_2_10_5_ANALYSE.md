# Fase 2.10.5 — Analyse: booking_completion_tokens Hardening

**Datum:** 2025-02-25  
**Doel:** Volledige analyse van booking_completion_tokens voor race condition fixes, locking, en consistent gebruik

---

## 📊 A. Database Schema Analyse

### A.1 Huidige Schema (20250225_create_booking_completion_tokens.sql)

```sql
CREATE TABLE IF NOT EXISTS public.booking_completion_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
    token TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
```

### A.2 Schema Validatie

| Kolom        | Type        | Verplicht        | Constraints                         | Status          |
| ------------ | ----------- | ---------------- | ----------------------------------- | --------------- |
| `id`         | UUID        | ✅ NOT NULL      | PRIMARY KEY                         | ✅ Correct      |
| `booking_id` | UUID        | ✅ NOT NULL      | FK → bookings.id, ON DELETE CASCADE | ✅ Correct      |
| `token`      | TEXT        | ✅ NOT NULL      | UNIQUE                              | ✅ Correct      |
| `expires_at` | TIMESTAMPTZ | ✅ NOT NULL      | -                                   | ✅ Correct      |
| `used_at`    | TIMESTAMPTZ | ❌ NULLABLE      | -                                   | ✅ Correct      |
| `created_at` | TIMESTAMPTZ | ✅ NOT NULL      | DEFAULT now()                       | ✅ Correct      |
| `updated_at` | TIMESTAMPTZ | ❌ **ONTBREEKT** | -                                   | ❌ **PROBLEEM** |

### A.3 Indexes Analyse

| Index                                      | Kolom        | Type                            | Status                          |
| ------------------------------------------ | ------------ | ------------------------------- | ------------------------------- |
| `idx_booking_completion_tokens_token`      | `token`      | B-tree                          | ✅ Aanwezig (UNIQUE constraint) |
| `idx_booking_completion_tokens_booking_id` | `booking_id` | B-tree                          | ✅ Aanwezig                     |
| `idx_booking_completion_tokens_expires_at` | `expires_at` | B-tree                          | ✅ Aanwezig                     |
| `idx_booking_completion_tokens_used_at`    | `used_at`    | Partial (WHERE used_at IS NULL) | ✅ Aanwezig                     |

### A.4 Constraints Analyse

| Constraint  | Type                                       | Status           | Opmerking                                            |
| ----------- | ------------------------------------------ | ---------------- | ---------------------------------------------------- |
| PRIMARY KEY | `id`                                       | ✅ Aanwezig      | Correct                                              |
| UNIQUE      | `token`                                    | ✅ Aanwezig      | Voorkomt duplicate tokens                            |
| FOREIGN KEY | `booking_id` → `bookings.id`               | ✅ Aanwezig      | Correct                                              |
| CHECK       | `used_at >= created_at OR used_at IS NULL` | ❌ **ONTBREEKT** | **PROBLEEM: Geen validatie**                         |
| UNIQUE      | `(booking_id, token)`                      | ❌ **ONTBREEKT** | **PROBLEEM: Kan meerdere tokens per booking hebben** |

### A.5 Schema Problemen

1. ❌ **`updated_at` kolom ontbreekt**
   - **Impact:** Geen tracking van token updates
   - **Risico:** Medium (niet kritiek, maar wel handig)

2. ❌ **Geen CHECK constraint op `used_at >= created_at`**
   - **Impact:** Invalid data mogelijk (used_at in verleden van created_at)
   - **Risico:** Low (logica voorkomt dit, maar database constraint is veiliger)

3. ❌ **Geen UNIQUE constraint op `(booking_id, token)`**
   - **Impact:** Meerdere tokens per booking mogelijk (hoewel token zelf UNIQUE is)
   - **Risico:** Low (token UNIQUE is voldoende, maar extra constraint is veiliger)

4. ⚠️ **Geen index op `(booking_id, used_at)` voor snelle queries**
   - **Impact:** Queries zoals "alle unused tokens voor een booking" zijn langzamer
   - **Risico:** Low (performance, niet data-integriteit)

---

## 🔍 B. Code-Path Analyse

### B.1 Token Creation (Waar worden tokens aangemaakt?)

#### B.1.1 `booking-checkout/index.ts` (Regels 178-224)

**Huidige Implementatie:**

```typescript
// Generate completion token for after-booking flow
const completionToken = generateBookingCompletionToken();
const expiryDate = getBookingCompletionExpiryDate();

// ... Stripe Checkout Session creation ...

// Call RPC function to create payment, token, and update booking status
const { data: checkoutResult, error: rpcError } = await supabase.rpc(
  'rpc_initiate_booking_checkout',
  {
    p_token_data: {
      token: completionToken,
      expires_at: expiryDate,
    },
    // ...
  },
);
```

**Problemen:**

1. ❌ **Token wordt gegenereerd VOOR RPC call**
   - **Risico:** Als RPC faalt, is token al gegenereerd maar niet opgeslagen
   - **Impact:** Token kan niet opnieuw gebruikt worden (UNIQUE constraint)

2. ❌ **Geen locking op booking row vóór token generatie**
   - **Risico:** Race condition: 2 checkout requests kunnen tegelijk tokens genereren
   - **Impact:** Beide tokens worden opgeslagen (hoewel UNIQUE voorkomt duplicates, maar race blijft)

3. ⚠️ **Token wordt gegenereerd in TypeScript, niet in database**
   - **Impact:** Niet atomisch met booking creation
   - **Risico:** Medium (maar RPC zorgt voor atomicity)

**Status:** ⚠️ **Gedeeltelijk veilig** (RPC zorgt voor atomicity, maar token generatie gebeurt buiten transactie)

---

#### B.1.2 `rpc_initiate_booking_checkout` (Regels 96-107)

**Huidige Implementatie:**

```sql
-- Step 3: Insert booking_completion_tokens record
INSERT INTO public.booking_completion_tokens (
    booking_id,
    token,
    expires_at,
    used_at
) VALUES (
    p_booking_id,
    p_token_data->>'token',
    (p_token_data->>'expires_at')::TIMESTAMPTZ,
    NULL
) ON CONFLICT (token) DO NOTHING; -- Prevent duplicate tokens
```

**Problemen:**

1. ❌ **`ON CONFLICT DO NOTHING` zonder error handling**
   - **Risico:** Als token al bestaat, wordt insert stil genegeerd
   - **Impact:** Geen feedback dat token al bestaat → booking heeft mogelijk geen token

2. ❌ **Geen check of booking al een token heeft**
   - **Risico:** Meerdere tokens per booking (hoewel niet direct problematisch)
   - **Impact:** Low (maar inconsistent)

3. ✅ **Wel in transactie** (goed!)

**Status:** ⚠️ **Gedeeltelijk veilig** (atomicity OK, maar error handling ontbreekt)

---

#### B.1.3 `rpc_process_checkout_session_completed` (Regels 155-178)

**Huidige Implementatie:**

```sql
-- Step 6: Check if completion token exists, create if not
SELECT EXISTS(
    SELECT 1
    FROM public.booking_completion_tokens
    WHERE booking_id = v_booking_id
    AND used_at IS NULL
) INTO v_token_exists;

IF NOT v_token_exists THEN
    INSERT INTO public.booking_completion_tokens (
        booking_id,
        token,
        expires_at,
        used_at
    ) VALUES (
        v_booking_id,
        gen_random_uuid()::TEXT, -- Placeholder - should use proper token generation
        now() + INTERVAL '14 days',
        NULL
    ) ON CONFLICT (token) DO NOTHING;
END IF;
```

**Problemen:**

1. ❌ **KRITIEK: Gebruikt `gen_random_uuid()::TEXT` als token**
   - **Risico:** Token is niet URL-safe, niet 32+ characters, niet cryptographically secure
   - **Impact:** **CRITICAL** - Token format mismatch met rest van systeem

2. ❌ **Geen locking op booking row vóór token check**
   - **Risico:** Race condition: 2 webhooks kunnen tegelijk token aanmaken
   - **Impact:** Medium (maar ON CONFLICT voorkomt duplicates)

3. ⚠️ **Fallback token creation (niet primary flow)**
   - **Impact:** Dit is een fallback, maar moet wel correct zijn

**Status:** ❌ **ONVEILIG** (token format incorrect, race condition mogelijk)

---

### B.2 Token Validatie (Waar worden tokens gevalideerd?)

#### B.2.1 `booking-complete/index.ts` (Regels 49-83)

**Huidige Implementatie:**

```typescript
// Get booking from token
const { data: tokenData, error: tokenError } = await supabase
  .from('booking_completion_tokens')
  .select('booking_id, used_at, expires_at')
  .eq('token', validated.token)
  .single();

if (tokenError || !tokenData) {
  return new Response(/* Invalid token */);
}

if (tokenData.used_at) {
  return new Response(/* Token already used */);
}

if (tokenData.expires_at && new Date(tokenData.expires_at) < new Date()) {
  return new Response(/* Token expired */);
}
```

**Problemen:**

1. ❌ **Geen SELECT FOR UPDATE (geen locking)**
   - **Risico:** **CRITICAL RACE CONDITION**
   - **Scenario:**
     - Request 1: SELECT token → used_at IS NULL
     - Request 2: SELECT token → used_at IS NULL (tegelijkertijd!)
     - Request 1: RPC call → markeert token als used
     - Request 2: RPC call → markeert token als used (duplicate processing!)

2. ❌ **Validatie gebeurt in Edge Function, niet in RPC**
   - **Risico:** Validatie en consumptie zijn niet atomisch
   - **Impact:** Race condition mogelijk tussen validatie en RPC call

3. ⚠️ **Validatie logica is duplicaat van RPC validatie**
   - **Impact:** Inconsistent gedrag mogelijk

**Status:** ❌ **ONVEILIG** (geen locking, race condition)

---

#### B.2.2 `rpc_complete_booking_with_pilgrims` (Regels 51-86)

**Huidige Implementatie:**

```sql
-- Step 1: Validate token and lock token row
SELECT
    bct.booking_id,
    bct.used_at,
    bct.expires_at,
    b.booking_number,
    b.trip_id,
    b.organisation_id,
    b.version
INTO
    v_booking_id,
    v_token_used_at,
    v_token_expires_at,
    v_booking_number,
    v_trip_id,
    v_organisation_id,
    v_current_version
FROM public.booking_completion_tokens bct
INNER JOIN public.bookings b ON b.id = bct.booking_id
WHERE bct.token = p_token
FOR UPDATE OF bct, b; -- Lock both token and booking rows

-- Check if token exists
IF v_booking_id IS NULL THEN
    RAISE EXCEPTION 'Token not found or invalid';
END IF;

-- Check if token already used
IF v_token_used_at IS NOT NULL THEN
    RAISE EXCEPTION 'Token has already been used';
END IF;

-- Check if token expired
IF v_token_expires_at < now() THEN
    RAISE EXCEPTION 'Token has expired';
END IF;
```

**Problemen:**

1. ✅ **SELECT FOR UPDATE gebruikt** (goed!)
2. ✅ **Validatie gebeurt in transactie** (goed!)
3. ⚠️ **Geen check of token format geldig is**
   - **Impact:** Low (maar extra validatie is veiliger)

**Status:** ✅ **VEILIG** (locking aanwezig, validatie correct)

---

### B.3 Token Consumptie (Waar worden tokens gemarkeerd als gebruikt?)

#### B.3.1 `rpc_complete_booking_with_pilgrims` (Regels 244-247)

**Huidige Implementatie:**

```sql
-- Step 5: Mark token as used
UPDATE public.booking_completion_tokens
SET used_at = now()
WHERE token = p_token;
```

**Problemen:**

1. ✅ **Gebeurt in transactie** (goed!)
2. ✅ **Gebeurt na SELECT FOR UPDATE** (goed!)
3. ⚠️ **Geen check of token al used_at heeft**
   - **Impact:** Low (SELECT FOR UPDATE voorkomt dit, maar extra check is veiliger)
4. ❌ **Geen `updated_at` kolom** (kan niet tracken wanneer token werd geüpdatet)

**Status:** ✅ **VEILIG** (maar kan verbeterd worden)

---

### B.4 Code-Path Overzicht

| Flow                                 | Token Creation  | Token Validatie  | Token Consumptie | Transactie | Locking         |
| ------------------------------------ | --------------- | ---------------- | ---------------- | ---------- | --------------- |
| `booking-checkout`                   | ✅ TypeScript   | ❌ N/A           | ❌ N/A           | ✅ RPC     | ⚠️ RPC only     |
| `rpc_initiate_booking_checkout`      | ✅ SQL INSERT   | ❌ N/A           | ❌ N/A           | ✅ Ja      | ⚠️ Booking only |
| `webhook-stripe` (completed)         | ⚠️ Fallback SQL | ❌ N/A           | ❌ N/A           | ✅ RPC     | ❌ Geen         |
| `booking-complete`                   | ❌ N/A          | ❌ Edge Function | ❌ N/A           | ❌ N/A     | ❌ **GEEN**     |
| `rpc_complete_booking_with_pilgrims` | ❌ N/A          | ✅ SQL + Lock    | ✅ SQL UPDATE    | ✅ Ja      | ✅ **Ja**       |

---

## 🚨 C. Risk Matrix

### C.1 Critical Risks

#### Risk #1: Race Condition in Token Validatie (booking-complete)

**Locatie:** `booking-complete/index.ts` (regels 49-83)

**Scenario:**

1. Request A: SELECT token → `used_at IS NULL` ✅
2. Request B: SELECT token → `used_at IS NULL` ✅ (tegelijkertijd!)
3. Request A: RPC call → markeert token als used
4. Request B: RPC call → markeert token als used (duplicate processing!)

**Impact:**

- Dubbele verwerking van booking-complete
- Dubbele creation van trip_pilgrims records
- Data inconsistentie

**Waarschijnlijkheid:** Medium (twee gelijktijdige requests mogelijk)

**Prioriteit:** 🔴 **CRITICAL**

---

#### Risk #2: Token Generatie buiten Transactie (booking-checkout)

**Locatie:** `booking-checkout/index.ts` (regels 178-224)

**Scenario:**

1. Token wordt gegenereerd in TypeScript
2. RPC call faalt (bijv. booking status invalid)
3. Token is al gegenereerd maar niet opgeslagen
4. Volgende checkout request genereert nieuw token
5. Eerste token kan niet meer gebruikt worden (UNIQUE constraint)

**Impact:**

- Token waste (niet kritiek, maar inefficient)
- Mogelijk token collision (zeer onwaarschijnlijk met 32+ chars)

**Waarschijnlijkheid:** Low (RPC faalt zelden)

**Prioriteit:** 🟠 **HIGH**

---

#### Risk #3: Incorrect Token Format in Fallback (webhook)

**Locatie:** `rpc_process_checkout_session_completed` (regel 174)

**Scenario:**

- Fallback token creation gebruikt `gen_random_uuid()::TEXT`
- Dit is niet URL-safe, niet 32+ characters, niet cryptographically secure
- Token format mismatch met rest van systeem

**Impact:**

- Token kan niet gebruikt worden in booking-complete (format mismatch)
- Security risico (zwakkere token)

**Waarschijnlijkheid:** Low (fallback wordt zelden gebruikt)

**Prioriteit:** 🟠 **HIGH**

---

### C.2 High Risks

#### Risk #4: Geen Error Handling bij Token Conflict

**Locatie:** `rpc_initiate_booking_checkout` (regel 107)

**Scenario:**

- `ON CONFLICT (token) DO NOTHING` zonder error
- Als token al bestaat, wordt insert stil genegeerd
- Booking heeft mogelijk geen token

**Impact:**

- Booking zonder token → booking-complete kan niet werken
- Geen feedback naar Edge Function

**Waarschijnlijkheid:** Very Low (token UNIQUE voorkomt dit meestal)

**Prioriteit:** 🟡 **MEDIUM**

---

#### Risk #5: Meerdere Tokens per Booking

**Locatie:** `rpc_initiate_booking_checkout` + `rpc_process_checkout_session_completed`

**Scenario:**

- Checkout maakt token aan
- Webhook maakt ook token aan (fallback)
- Booking heeft nu 2 tokens

**Impact:**

- Inconsistentie (welke token moet gebruikt worden?)
- Confusion in booking-complete flow

**Waarschijnlijkheid:** Low (fallback wordt zelden gebruikt)

**Prioriteit:** 🟡 **MEDIUM**

---

### C.3 Medium Risks

#### Risk #6: Geen `updated_at` Tracking

**Locatie:** Database schema

**Impact:**

- Geen audit trail van token updates
- Moeilijker te debuggen

**Prioriteit:** 🟢 **LOW**

---

#### Risk #7: Geen CHECK Constraint op `used_at >= created_at`

**Locatie:** Database schema

**Impact:**

- Invalid data mogelijk (zeer onwaarschijnlijk)
- Database-level validatie ontbreekt

**Prioriteit:** 🟢 **LOW**

---

## 📋 D. Fix-Plan

### D.1 Database Migraties

#### Migratie 1: Add `updated_at` Column

**Bestand:** `migrations/20250225_add_updated_at_to_booking_completion_tokens.sql`

```sql
ALTER TABLE public.booking_completion_tokens
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now() NOT NULL;

-- Create trigger to auto-update updated_at
CREATE OR REPLACE FUNCTION update_booking_completion_tokens_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_booking_completion_tokens_updated_at
BEFORE UPDATE ON public.booking_completion_tokens
FOR EACH ROW
EXECUTE FUNCTION update_booking_completion_tokens_updated_at();
```

**Prioriteit:** 🟢 **LOW** (nice to have)

---

#### Migratie 2: Add CHECK Constraint

**Bestand:** `migrations/20250225_add_check_constraint_booking_completion_tokens.sql`

```sql
ALTER TABLE public.booking_completion_tokens
ADD CONSTRAINT check_used_at_after_created_at
CHECK (used_at IS NULL OR used_at >= created_at);
```

**Prioriteit:** 🟢 **LOW** (defensive)

---

#### Migratie 3: Add Composite Index

**Bestand:** `migrations/20250225_add_composite_index_booking_completion_tokens.sql`

```sql
CREATE INDEX IF NOT EXISTS idx_booking_completion_tokens_booking_id_used_at
ON public.booking_completion_tokens(booking_id, used_at)
WHERE used_at IS NULL;
```

**Prioriteit:** 🟢 **LOW** (performance)

---

### D.2 RPC Functions

#### RPC 1: `rpc_generate_booking_completion_token`

**Bestand:** `migrations/20250225_rpc_generate_booking_completion_token.sql`

**Doel:** Atomische token generatie met locking

**Functionaliteit:**

- SELECT ... FOR UPDATE op bookings row
- Check of booking al een unused token heeft
- Genereer cryptographically secure token (32+ chars, URL-safe)
- INSERT token in booking_completion_tokens
- Return token + expiry

**Parameters:**

- `p_booking_id UUID`
- `p_expires_in_days INTEGER DEFAULT 14`

**Returns:**

- `token TEXT`
- `expires_at TIMESTAMPTZ`

**Prioriteit:** 🔴 **CRITICAL**

---

#### RPC 2: `rpc_consume_booking_completion_token`

**Bestand:** `migrations/20250225_rpc_consume_booking_completion_token.sql`

**Doel:** Atomische token validatie + consumptie

**Functionaliteit:**

- SELECT ... FOR UPDATE op booking_completion_tokens row
- Valideer token (exists, not expired, not used)
- UPDATE used_at = now()
- Return validation status

**Parameters:**

- `p_token TEXT`
- `p_booking_id UUID` (optional, voor extra validatie)

**Returns:**

- `is_valid BOOLEAN`
- `booking_id UUID`
- `error_message TEXT` (als invalid)

**Prioriteit:** 🔴 **CRITICAL**

---

### D.3 Edge Functions Refactoring

#### Refactor 1: `booking-checkout/index.ts`

**Wijzigingen:**

- Verwijder token generatie in TypeScript
- Roep `rpc_generate_booking_completion_token` aan
- Gebruik returned token voor Stripe success URL

**Prioriteit:** 🔴 **CRITICAL**

---

#### Refactor 2: `booking-complete/index.ts`

**Wijzigingen:**

- Verwijder token validatie in Edge Function
- Roep `rpc_consume_booking_completion_token` aan vóór RPC call
- Gebruik returned booking_id voor RPC call

**Prioriteit:** 🔴 **CRITICAL**

---

#### Refactor 3: `rpc_process_checkout_session_completed`

**Wijzigingen:**

- Verwijder fallback token creation (of gebruik correcte token generatie)
- Gebruik `rpc_generate_booking_completion_token` als fallback nodig is

**Prioriteit:** 🟠 **HIGH**

---

#### Refactor 4: `rpc_initiate_booking_checkout`

**Wijzigingen:**

- Verwijder token INSERT (token wordt nu gegenereerd via RPC)
- Of: gebruik `rpc_generate_booking_completion_token` binnen deze RPC

**Prioriteit:** 🟠 **HIGH**

---

#### Refactor 5: `rpc_complete_booking_with_pilgrims`

**Wijzigingen:**

- Verwijder token validatie (wordt nu gedaan via `rpc_consume_booking_completion_token`)
- Verwijder token UPDATE (wordt nu gedaan via `rpc_consume_booking_completion_token`)
- Focus alleen op pilgrim processing

**Prioriteit:** 🔴 **CRITICAL**

---

### D.4 Helper Functions

#### Helper 1: `createCompletionToken()` in `booking.queries.ts`

**Functionaliteit:**

- Wrapper rond `rpc_generate_booking_completion_token`
- Error handling
- Type safety

**Prioriteit:** 🟡 **MEDIUM**

---

#### Helper 2: `validateCompletionToken()` in `booking.queries.ts`

**Functionaliteit:**

- Wrapper rond `rpc_consume_booking_completion_token`
- Error handling
- Type safety

**Prioriteit:** 🟡 **MEDIUM**

---

#### Helper 3: `consumeCompletionToken()` in `booking.queries.ts`

**Functionaliteit:**

- Alias voor `validateCompletionToken` (validatie + consumptie zijn gecombineerd)
- Of: aparte functie als we validatie en consumptie willen scheiden

**Prioriteit:** 🟡 **MEDIUM**

---

### D.5 Implementatie Volgorde

1. **Database Migraties** (3 migraties)
   - Migratie 1: `updated_at` kolom
   - Migratie 2: CHECK constraint
   - Migratie 3: Composite index

2. **RPC Functions** (2 RPC functions)
   - RPC 1: `rpc_generate_booking_completion_token`
   - RPC 2: `rpc_consume_booking_completion_token`

3. **Helper Functions** (3 helpers)
   - Helper 1: `createCompletionToken()`
   - Helper 2: `validateCompletionToken()`
   - Helper 3: `consumeCompletionToken()`

4. **Edge Functions Refactoring** (5 refactors)
   - Refactor 1: `booking-checkout/index.ts`
   - Refactor 2: `booking-complete/index.ts`
   - Refactor 3: `rpc_process_checkout_session_completed`
   - Refactor 4: `rpc_initiate_booking_checkout`
   - Refactor 5: `rpc_complete_booking_with_pilgrims`

---

## 📊 E. Samenvatting Risico's

| Risk # | Beschrijving                       | Prioriteit  | Impact                | Waarschijnlijkheid |
| ------ | ---------------------------------- | ----------- | --------------------- | ------------------ |
| 1      | Race condition in token validatie  | 🔴 CRITICAL | Dubbele verwerking    | Medium             |
| 2      | Token generatie buiten transactie  | 🟠 HIGH     | Token waste           | Low                |
| 3      | Incorrect token format in fallback | 🟠 HIGH     | Token onbruikbaar     | Low                |
| 4      | Geen error handling bij conflict   | 🟡 MEDIUM   | Booking zonder token  | Very Low           |
| 5      | Meerdere tokens per booking        | 🟡 MEDIUM   | Inconsistentie        | Low                |
| 6      | Geen updated_at tracking           | 🟢 LOW      | Geen audit trail      | N/A                |
| 7      | Geen CHECK constraint              | 🟢 LOW      | Invalid data mogelijk | Very Low           |

---

## 🎯 F. Kritieke Fixes (Must Have)

1. ✅ **RPC voor token generatie** (`rpc_generate_booking_completion_token`)
   - Atomische token generatie
   - Locking op booking row
   - Voorkomt race conditions

2. ✅ **RPC voor token consumptie** (`rpc_consume_booking_completion_token`)
   - Atomische validatie + consumptie
   - SELECT FOR UPDATE
   - Voorkomt dubbele verwerking

3. ✅ **Refactor booking-complete** (verwijder validatie uit Edge Function)
   - Gebruik RPC voor validatie + consumptie
   - Voorkomt race condition

4. ✅ **Refactor booking-checkout** (verwijder token generatie uit TypeScript)
   - Gebruik RPC voor token generatie
   - Atomische operatie

---

## 📝 G. Optionele Verbeteringen (Nice to Have)

1. 🟢 **`updated_at` kolom toevoegen**
2. 🟢 **CHECK constraint toevoegen**
3. 🟢 **Composite index toevoegen**
4. 🟢 **Helper functions toevoegen**

---

**Einde FASE_2_10_5_ANALYSE.md**
