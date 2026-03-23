# Fase 2.10.5 — Implementatie Samenvatting: Critical Token Fixes

**Datum:** 2025-02-25  
**Doel:** Volledige hardening van `booking_completion_tokens` met race condition fixes, atomic token generatie/consumptie, en consistent gebruik.

---

## 📋 Overzicht Wijzigingen

### 1. Nieuwe Database Migraties (2 bestanden)

#### 1.1 `migrations/20250225_rpc_generate_booking_completion_token.sql`

**Doel:** Atomische token generatie binnen database

**Functionaliteit:**

- Genereert cryptographically secure token (48 hex characters = 24 bytes)
- Retry logic voor token collisions (max 5 pogingen)
- Valideert dat booking bestaat
- Slaat token op met 14 dagen expiry
- Retourneert volledige `booking_completion_tokens` record

**Belangrijke features:**

- ✅ Cryptographically secure (`gen_random_bytes` + `encode(..., 'hex')`)
- ✅ URL-safe (hex encoding)
- ✅ Atomische operatie (binnen transactie)
- ✅ Retry logic voor collisions
- ✅ SECURITY DEFINER voor service_role access

---

#### 1.2 `migrations/20250225_rpc_consume_booking_completion_token.sql`

**Doel:** Atomische token validatie + consumptie met row-level locking

**Functionaliteit:**

- SELECT FOR UPDATE op token row (voorkomt race conditions)
- Valideert token (exists, not expired, not used)
- Markeert token als used (`used_at = now()`)
- Retourneert bijgewerkte token record

**Belangrijke features:**

- ✅ Row-level locking (`SELECT FOR UPDATE`)
- ✅ Atomische validatie + consumptie
- ✅ Duidelijke error messages (TOKEN_NOT_FOUND, TOKEN_EXPIRED, TOKEN_ALREADY_USED)
- ✅ Voorkomt dubbele verwerking

---

### 2. Edge Functions Refactoring (2 bestanden)

#### 2.1 `supabase/functions/booking-checkout/index.ts`

**Wijzigingen:**

- ❌ Verwijderd: `generateBookingCompletionToken()` en `getBookingCompletionExpiryDate()` imports
- ✅ Toegevoegd: RPC call naar `rpc_generate_booking_completion_token` vóór Stripe checkout
- ✅ Token wordt nu atomisch gegenereerd binnen database
- ✅ Token wordt gebruikt voor success URL en afterfill invite email
- ✅ `rpc_initiate_booking_checkout` krijgt `p_token_data: null` (token al aangemaakt)

**Flow:**

1. Valideer booking status
2. **Genereer token via RPC** ← NIEUW
3. Maak Stripe Checkout Session
4. Roep `rpc_initiate_booking_checkout` aan (zonder token_data)
5. Stuur afterfill invite email met token

---

#### 2.2 `supabase/functions/booking-complete/index.ts`

**Wijzigingen:**

- ❌ Verwijderd: Directe token validatie in TypeScript (SELECT + checks)
- ✅ Toegevoegd: RPC call naar `rpc_consume_booking_completion_token` vóór RPC call
- ✅ Token validatie + consumptie gebeurt nu atomisch in database
- ✅ Error mapping naar HTTP status codes (404, 410, 400)
- ✅ `tokenRow[0].booking_id` gebruikt als single source of truth

**Flow:**

1. Parse input
2. **Valideer + consume token via RPC** ← NIEUW
3. Haal booking op (via `tokenRow.booking_id`)
4. Normaliseer pilgrim data
5. Roep `rpc_complete_booking_with_pilgrims` aan

**Error Handling:**

- `TOKEN_NOT_FOUND` → 404 Not Found
- `TOKEN_EXPIRED` → 410 Gone
- `TOKEN_ALREADY_USED` → 410 Gone
- `TOKEN_REQUIRED` → 400 Bad Request

---

### 3. Bestaande RPC Functions Aangepast (3 bestanden)

#### 3.1 `migrations/20250225_rpc_initiate_booking_checkout.sql`

**Wijzigingen:**

- ✅ Token insert is nu optioneel (alleen als `p_token_data` is opgegeven)
- ✅ Backward compatibility behouden
- ✅ Comment toegevoegd dat token normaal via `rpc_generate_booking_completion_token` wordt aangemaakt

**Reden:** Token wordt nu gegenereerd vóór deze RPC call, dus token insert is niet meer nodig.

---

#### 3.2 `migrations/20250225_rpc_process_checkout_session_completed.sql`

**Wijzigingen:**

- ❌ Verwijderd: `gen_random_uuid()::TEXT` als fallback token
- ✅ Toegevoegd: Call naar `rpc_generate_booking_completion_token` voor fallback
- ✅ Consistent token format (cryptographically secure, URL-safe)

**Reden:** Fallback token moet hetzelfde format hebben als primary token generatie.

---

#### 3.3 `migrations/20250225_rpc_complete_booking_with_pilgrims.sql`

**Wijzigingen:**

- ✅ Token update is nu idempotent (`WHERE token = p_token AND used_at IS NULL`)
- ✅ Comment toegevoegd dat token normaal al is geconsumeerd via `rpc_consume_booking_completion_token`

**Reden:** Token wordt nu geconsumeerd vóór deze RPC call, maar update blijft als safety check.

---

## 🔒 Security & Race Condition Fixes

### Probleem 1: Race Condition in Token Validatie (OPGELOST)

**Voor:**

- Token validatie in TypeScript zonder locking
- Twee requests konden tegelijk token gebruiken

**Na:**

- Token validatie + consumptie in RPC met `SELECT FOR UPDATE`
- Eerste request lockt token row
- Tweede request wacht of krijgt error

**Status:** ✅ **OPGELOST**

---

### Probleem 2: Token Generatie buiten Transactie (OPGELOST)

**Voor:**

- Token gegenereerd in TypeScript vóór RPC call
- Als RPC faalt, is token al gegenereerd maar niet opgeslagen

**Na:**

- Token gegenereerd binnen database via RPC
- Atomische operatie (generatie + insert in één transactie)

**Status:** ✅ **OPGELOST**

---

### Probleem 3: Incorrect Token Format in Fallback (OPGELOST)

**Voor:**

- Fallback gebruikte `gen_random_uuid()::TEXT` (niet URL-safe, niet cryptographically secure)

**Na:**

- Fallback gebruikt `rpc_generate_booking_completion_token` (consistent format)

**Status:** ✅ **OPGELOST**

---

## 📊 Nieuwe Token Flow

### Checkout Flow (booking-checkout)

```
1. Valideer booking status
2. [NIEUW] rpc_generate_booking_completion_token(booking_id)
   → Token wordt atomisch gegenereerd en opgeslagen
3. Maak Stripe Checkout Session (met token in success URL)
4. rpc_initiate_booking_checkout (zonder token_data)
5. Stuur afterfill invite email (met token in completion URL)
```

### Complete Flow (booking-complete)

```
1. Parse input (token uit URL/body)
2. [NIEUW] rpc_consume_booking_completion_token(token)
   → Token wordt gevalideerd + geconsumeerd (atomisch, met locking)
3. Haal booking op (via tokenRow.booking_id)
4. Normaliseer pilgrim data
5. rpc_complete_booking_with_pilgrims (token al geconsumeerd)
```

### Webhook Flow (fallback token creation)

```
1. Process payment
2. Check of token bestaat
3. [NIEUW] Als niet: rpc_generate_booking_completion_token(booking_id)
   → Consistent token format
```

---

## ✅ Validatie Checklist

### Database Migraties

- ✅ `rpc_generate_booking_completion_token` aangemaakt
- ✅ `rpc_consume_booking_completion_token` aangemaakt
- ✅ Beide RPC's hebben SECURITY DEFINER
- ✅ Beide RPC's hebben correcte error handling

### Edge Functions

- ✅ `booking-checkout` gebruikt nieuwe RPC voor token generatie
- ✅ `booking-complete` gebruikt nieuwe RPC voor token consumptie
- ✅ Error handling is correct (HTTP status codes)
- ✅ Geen directe token queries meer in TypeScript

### RPC Functions

- ✅ `rpc_initiate_booking_checkout` heeft optionele token insert
- ✅ `rpc_process_checkout_session_completed` gebruikt nieuwe RPC voor fallback
- ✅ `rpc_complete_booking_with_pilgrims` heeft idempotente token update

### Security

- ✅ Race conditions opgelost (SELECT FOR UPDATE)
- ✅ Token generatie is atomisch
- ✅ Token consumptie is atomisch
- ✅ Consistent token format (cryptographically secure, URL-safe)

---

## 🧪 Test Scenarios

### Test 1: Token Generatie

```sql
-- Test: Generate token for existing booking
SELECT * FROM rpc_generate_booking_completion_token('booking-uuid-here');

-- Expected: Returns token record with 48-character hex token
```

### Test 2: Token Consumptie

```sql
-- Test: Consume valid token
SELECT * FROM rpc_consume_booking_completion_token('token-here');

-- Expected: Returns token record with used_at set

-- Test: Try to consume same token again
SELECT * FROM rpc_consume_booking_completion_token('token-here');

-- Expected: Error "TOKEN_ALREADY_USED"
```

### Test 3: Race Condition

```sql
-- Simulate two concurrent requests
-- Request 1: SELECT ... FOR UPDATE (locks row)
-- Request 2: SELECT ... FOR UPDATE (waits or gets error)

-- Expected: Only one request succeeds
```

### Test 4: End-to-End Flow

1. Create booking via `booking-create`
2. Start checkout via `booking-checkout`
   - ✅ Token wordt gegenereerd
   - ✅ Token staat in database
3. Complete booking via `booking-complete` (met token)
   - ✅ Token wordt geconsumeerd
   - ✅ Token heeft `used_at` timestamp
4. Try to complete again (metzelfde token)
   - ✅ Error: "Token has already been used"

---

## 📝 Bestanden Gewijzigd

### Nieuwe Bestanden (2)

1. `migrations/20250225_rpc_generate_booking_completion_token.sql`
2. `migrations/20250225_rpc_consume_booking_completion_token.sql`

### Aangepaste Bestanden (5)

1. `supabase/functions/booking-checkout/index.ts`
2. `supabase/functions/booking-complete/index.ts`
3. `migrations/20250225_rpc_initiate_booking_checkout.sql`
4. `migrations/20250225_rpc_process_checkout_session_completed.sql`
5. `migrations/20250225_rpc_complete_booking_with_pilgrims.sql`

---

## 🚀 Deployment Instructies

### Stap 1: Database Migraties Uitvoeren

Voer de volgende migraties uit in Supabase SQL Editor (in volgorde):

1. `migrations/20250225_rpc_generate_booking_completion_token.sql`
2. `migrations/20250225_rpc_consume_booking_completion_token.sql`
3. `migrations/20250225_rpc_initiate_booking_checkout.sql` (update)
4. `migrations/20250225_rpc_process_checkout_session_completed.sql` (update)
5. `migrations/20250225_rpc_complete_booking_with_pilgrims.sql` (update)

### Stap 2: Edge Functions Deployen

De Edge Functions zijn al aangepast en kunnen worden gedeployed:

```bash
# Deploy alle Edge Functions
supabase functions deploy booking-checkout
supabase functions deploy booking-complete
```

### Stap 3: Validatie

Test de volledige flow:

1. Create booking
2. Start checkout (check token in database)
3. Complete booking (check token is consumed)
4. Try to complete again (should fail)

---

## ⚠️ Breaking Changes

**Geen breaking changes** voor externe API's. De wijzigingen zijn intern:

- Token generatie gebeurt nu via RPC (intern)
- Token consumptie gebeurt nu via RPC (intern)
- API endpoints blijven hetzelfde

**Backward Compatibility:**

- `rpc_initiate_booking_checkout` accepteert nog steeds `p_token_data` (optioneel)
- Fallback token creation blijft werken (via nieuwe RPC)

---

## 🎯 Resultaat

✅ **Alle kritieke race conditions opgelost**  
✅ **Token generatie is nu atomisch en cryptographically secure**  
✅ **Token consumptie is nu atomisch met row-level locking**  
✅ **Consistent token format door hele systeem**  
✅ **Geen breaking changes voor externe API's**

---

**Einde IMPLEMENTATIE_FASE_2_10_5_SAMENVATTING.md**
