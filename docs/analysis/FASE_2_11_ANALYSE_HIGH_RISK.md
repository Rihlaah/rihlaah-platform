# Fase 2.11 — High Risk Fixes Analyse

**Datum:** 2025-02-25  
**Module:** Rihlaah Booking Module  
**Fase:** 2.11 - High Risk Fixes (Analyse)

---

## 📋 Inhoudsopgave

1. [Scope van High Risk Fixes](#scope-van-high-risk-fixes)
2. [A. Race Conditions buiten Transacties](#a-race-conditions-buiten-transacties)
3. [B. Validatiefouten en Cross-Field Checks](#b-validatiefouten-en-cross-field-checks)
4. [C. Database Beperkingen en Ontbrekende Constraints](#c-database-beperkingen-en-ontbrekende-constraints)
5. [D. Statusmodel & State Machine Inconsistenties](#d-statusmodel--state-machine-inconsistenties)
6. [E. Prijs- en Roomconfig Edge Cases](#e-prijs--en-roomconfig-edge-cases)
7. [Implementatievoorstel](#implementatievoorstel)

---

## Scope van High Risk Fixes

### Wat zijn High Risk Fixes?

**High Risk Fixes** zijn problemen die:

- **Niet direct crashes veroorzaken** (zoals Critical Fixes)
- **Wel kunnen leiden tot data inconsistentie** of **security issues**
- **Complexer zijn om op te lossen** dan Critical Fixes
- **Meerdere flows beïnvloeden** of **edge cases** betreffen
- **Niet volledig worden afgevangen** door bestaande validaties

### Verschil met Critical Fixes

| Aspect           | Critical Fixes                 | High Risk Fixes                      |
| ---------------- | ------------------------------ | ------------------------------------ |
| **Impact**       | Systeem crasht of blokkeert    | Data inconsistentie, security issues |
| **Urgentie**     | Direct oplossen                | Binnen 1-2 weken                     |
| **Complexiteit** | Relatief eenvoudig             | Complexer, vereist meer analyse      |
| **Scope**        | Enkele flows                   | Meerdere flows of edge cases         |
| **Voorbeelden**  | Missing table, no transactions | Race conditions, missing validations |

### Wat is al opgelost?

**Fase 2.10.1 - 2.10.5 hebben opgelost:**

- ✅ Database transacties (RPC functions)
- ✅ Optimistic locking (version column)
- ✅ Token race conditions (SELECT FOR UPDATE)
- ✅ Idempotency voor webhooks (stripe_event_log)
- ✅ Price calculation engine
- ✅ Token generatie/consumptie atomicity

**Wat blijft over (High Risk):**

- ⚠️ Room availability race conditions
- ⚠️ Price change during booking
- ⚠️ Cross-field validations
- ⚠️ Database constraints
- ⚠️ Status model inconsistencies
- ⚠️ Room config edge cases

---

## A. Race Conditions buiten Transacties

### A.1 Room Availability Race Condition

#### Probleem

**Locatie:** `booking-create/index.ts` (regels 140-200)

**Scenario:**

1. Request A: SELECT `room_type_counts` → `count = 5` ✅
2. Request B: SELECT `room_type_counts` → `count = 5` ✅ (tegelijkertijd!)
3. Request A: Valideert `quantity = 3` → OK
4. Request B: Valideert `quantity = 3` → OK
5. Request A: INSERT booking → success
6. Request B: INSERT booking → success
7. **Resultaat:** 6 bookings voor 5 beschikbare kamers! ❌

**Huidige Code:**

```typescript
// booking-create/index.ts
const roomTypeCounts = await getRoomTypeCountsByIds(supabase, roomTypeIds);
// ... validation ...
if (room.quantity > roomTypeCount.count) {
  // Error
}
// ... later ...
await supabase.rpc("rpc_create_booking_with_pilgrims", { ... });
```

**Probleem:**

- ❌ Geen locking op `room_type_counts` row
- ❌ Geen atomic check-and-decrement
- ❌ `room_type_counts.count` wordt niet bijgewerkt na booking

**Impact:**

- 🔴 **CRITICAL:** Overbooking mogelijk
- 🔴 **CRITICAL:** Meer bookings dan beschikbare kamers
- ⚠️ Data inconsistentie tussen bookings en room_type_counts

**Waarschijnlijkheid:** Medium (twee gelijktijdige requests mogelijk)

**Betrokken Flows:**

- `booking-create` (room availability check)
- `booking-checkout` (hervalidatie, maar te laat)

---

#### Fix Voorstel

**Technisch Voorstel:**

1. **Lock `room_type_counts` row** tijdens booking creation
2. **Atomic check-and-decrement** in RPC function
3. **Update `room_type_counts.count`** na succesvolle booking

**Database Voorstel:**

```sql
-- In rpc_create_booking_with_pilgrims:
-- Step 1: Lock room_type_counts rows
SELECT id, count, is_bookable, price_per_person
FROM room_type_counts
WHERE id = ANY(p_room_type_ids)
FOR UPDATE; -- Lock rows to prevent concurrent modifications

-- Step 2: Validate availability
IF requested_quantity > available_count THEN
    RAISE EXCEPTION 'Room type % is not available (requested: %, available: %)', ...;
END IF;

-- Step 3: Decrement count (after booking insert)
UPDATE room_type_counts
SET count = count - requested_quantity
WHERE id = room_type_id;
```

**Validatie Voorstel:**

- Check `room_type_counts.count >= requested_quantity` in RPC
- Fail fast als niet beschikbaar
- Return error message met beschikbare count

**Transactie Voorstel:**

- Alles in één RPC transactie:
  1. Lock room_type_counts
  2. Validate availability
  3. Insert booking
  4. Decrement counts
  5. Commit (of rollback bij error)

**Backwards Compatibility:**

- ✅ Geen breaking changes (alleen extra validatie)
- ⚠️ Bestaande bookings kunnen inconsistent zijn (migration nodig)

**Test Cases:**

1. Twee gelijktijdige requests voor laatste kamer → slechts één moet slagen
2. Request voor meer kamers dan beschikbaar → moet falen
3. Request na count update → moet nieuwe count gebruiken

---

### A.2 Price Change During Booking Race Condition

#### Probleem

**Locatie:** `booking-create/index.ts` + `booking-checkout/index.ts`

**Scenario:**

1. Request A: GET `room_type_counts` → `price_per_person = 100` ✅
2. Organisator wijzigt prijs → `price_per_person = 150` 💰
3. Request A: Calculate price → gebruikt `100` (oude prijs)
4. Request A: INSERT booking → `total_amount = 300` (3 × 100)
5. Request A: Checkout → herberekent met `150` → `total_amount = 450`
6. **Resultaat:** Booking heeft verkeerde prijs opgeslagen! ❌

**Huidige Code:**

```typescript
// booking-create/index.ts
const roomTypeCounts = await getRoomTypeCountsByIds(supabase, roomTypeIds);
// ... calculate price ...
const priceResult = calculatePrice({ roomSelection: ... });
// ... store in booking ...
```

**Probleem:**

- ❌ Prijs wordt opgeslagen op moment van create
- ❌ Prijs kan wijzigen tussen create en checkout
- ❌ Checkout herberekent, maar create heeft al verkeerde prijs opgeslagen

**Impact:**

- 🟠 **HIGH:** Booking met verkeerde prijs
- 🟠 **HIGH:** Klant betaalt mogelijk verkeerde bedrag
- ⚠️ Discrepantie tussen `bookings.total_amount` en checkout amount

**Waarschijnlijkheid:** Low (prijzen wijzigen niet vaak tijdens actieve bookings)

**Betrokken Flows:**

- `booking-create` (prijs opslaan)
- `booking-checkout` (prijs herberekenen)

---

#### Fix Voorstel

**Technisch Voorstel:**

1. **Snapshot prijzen** in `bookings` tabel (huidige implementatie is correct)
2. **Valideer prijs consistency** in checkout
3. **Optioneel:** Lock prijzen tijdens booking creation

**Database Voorstel:**

```sql
-- In rpc_create_booking_with_pilgrims:
-- Step 1: Lock room_type_counts rows (voor prijs snapshot)
SELECT id, price_per_person, is_bookable
FROM room_type_counts
WHERE id = ANY(p_room_type_ids)
FOR UPDATE;

-- Step 2: Store prices in booking (snapshot)
-- Dit gebeurt al via calculated_amounts parameter
```

**Validatie Voorstel:**

- In `booking-checkout`: vergelijk opgeslagen prijs met huidige prijs
- Als verschil > 5%: waarschuw organisator (niet blokkeren)
- Als verschil > 20%: blokkeer checkout, force re-create booking

**Transactie Voorstel:**

- Prijs snapshot gebeurt al in transactie (via RPC)
- Checkout validatie is extra check (niet in transactie)

**Backwards Compatibility:**

- ✅ Geen breaking changes
- ⚠️ Bestaande bookings kunnen prijs inconsistenties hebben

**Test Cases:**

1. Prijs wijzigt tussen create en checkout → checkout moet waarschuwen
2. Prijs wijzigt tijdens checkout → checkout moet nieuwe prijs gebruiken
3. Prijs snapshot wordt correct opgeslagen → booking heeft juiste prijs

---

### A.3 Extras Availability Race Condition

#### Probleem

**Locatie:** `booking-create/index.ts` (extras validatie)

**Scenario:**

1. Request A: GET `extras_config` → `is_active = true`, `max_quantity = 10` ✅
2. Organisator deactiveert extra → `is_active = false` ❌
3. Request A: Valideert extra → OK (oude data)
4. Request A: INSERT booking → extra wordt opgeslagen
5. **Resultaat:** Booking met gedeactiveerde extra! ❌

**Huidige Code:**

```typescript
// booking-create/index.ts
const extrasConfig = await getExtrasConfig(supabase, validated.organisation_id);
// ... validation ...
if (!extraConfig.is_active) {
  // Error
}
```

**Probleem:**

- ❌ Geen locking op `extras_config` (JSONB in settings)
- ❌ Validatie gebeurt op moment van create, niet checkout
- ❌ Extra kan worden gedeactiveerd tussen create en checkout

**Impact:**

- 🟡 **MEDIUM:** Booking met gedeactiveerde extra
- 🟡 **MEDIUM:** Klant kan extra niet meer gebruiken
- ⚠️ Inconsistente data

**Waarschijnlijkheid:** Low (extras worden niet vaak gedeactiveerd)

**Betrokken Flows:**

- `booking-create` (extras validatie)
- `booking-checkout` (geen hervalidatie)

---

#### Fix Voorstel

**Technisch Voorstel:**

1. **Snapshot extras config** in `bookings.extras_selection` (huidige implementatie)
2. **Valideer extras** in checkout (hervalidatie)
3. **Optioneel:** Lock settings tijdens booking creation

**Validatie Voorstel:**

- In `booking-checkout`: check of extras nog actief zijn
- Als extra gedeactiveerd: waarschuw, maar blokkeer niet (klant heeft al geboekt)
- Log warning voor organisator

**Backwards Compatibility:**

- ✅ Geen breaking changes
- ✅ Bestaande bookings blijven werken

**Test Cases:**

1. Extra wordt gedeactiveerd tussen create en checkout → checkout moet waarschuwen
2. Extra max_quantity wordt verlaagd → checkout moet nieuwe max gebruiken
3. Extra prijs wijzigt → checkout moet nieuwe prijs gebruiken

---

## B. Validatiefouten en Cross-Field Checks

### B.1 Pilgrims Count vs Room Selection Mismatch

#### Probleem

**Locatie:** `booking-create/index.ts` (regel 143-150)

**Huidige Validatie:**

```typescript
const totalPilgrimsFromRooms = calculateTotalPilgrims(validated.room_selection);
if (totalPilgrimsFromRooms !== validated.pilgrims_count) {
  return new Response(/* Error */);
}
```

**Probleem:**

- ✅ Validatie bestaat al (goed!)
- ⚠️ Maar gebeurt alleen in Edge Function, niet in RPC
- ⚠️ Client kan `pilgrims_count` manipuleren (als validatie wordt omzeild)

**Impact:**

- 🟠 **HIGH:** Inconsistente data tussen `bookings.pilgrims_count` en `room_selection`
- 🟠 **HIGH:** Booking met verkeerd aantal pilgrims
- ⚠️ Problemen bij room assignment (verkeerd aantal pilgrims)

**Waarschijnlijkheid:** Low (validatie voorkomt dit meestal)

**Betrokken Flows:**

- `booking-create` (validatie)

---

#### Fix Voorstel

**Database Voorstel:**

```sql
-- In rpc_create_booking_with_pilgrims:
-- Add CHECK constraint
ALTER TABLE bookings
ADD CONSTRAINT check_pilgrims_count_matches_room_selection
CHECK (
  pilgrims_count = (
    SELECT SUM((value->>'quantity')::INTEGER)
    FROM jsonb_array_elements(room_selection)
  )
);
```

**Validatie Voorstel:**

- ✅ Huidige validatie behouden (Edge Function)
- ✅ Extra validatie in RPC (database-level)
- ✅ Bereken `pilgrims_count` automatisch uit `room_selection` (niet client-provided)

**Backwards Compatibility:**

- ⚠️ CHECK constraint kan bestaande data breken (migration nodig)
- ✅ Nieuwe bookings worden correct gevalideerd

**Test Cases:**

1. `pilgrims_count = 5`, maar `room_selection` sum = 3 → moet falen
2. `pilgrims_count = 3`, maar `room_selection` sum = 5 → moet falen
3. `pilgrims_count = 5`, `room_selection` sum = 5 → moet slagen

---

### B.2 Booking Status vs Payment Status Inconsistency

#### Probleem

**Locatie:** Alle flows die status updaten

**Mogelijke Inconsistente States:**

1. `booking_status = 'confirmed'` maar `payment_status = 'unpaid'` ❌
2. `booking_status = 'pending'` maar `payment_status = 'paid'` ❌
3. `booking_status = 'cancelled'` maar `payment_status = 'paid'` ⚠️

**Huidige Code:**

```typescript
// booking-checkout/index.ts
// Update payment_status = 'awaiting_payment'
// booking_status blijft 'pending'

// webhook-stripe/index.ts
// Update payment_status = 'paid'
// Update booking_status = 'confirmed'
```

**Probleem:**

- ❌ Geen database-level validatie van status combinaties
- ❌ Status updates gebeuren los van elkaar
- ❌ Geen state machine enforcement

**Impact:**

- 🟠 **HIGH:** Inconsistente booking states
- 🟠 **HIGH:** Confusion in admin panel
- ⚠️ Mogelijke bugs in downstream logic

**Waarschijnlijkheid:** Medium (kan gebeuren bij partial failures)

**Betrokken Flows:**

- `booking-checkout` (status updates)
- `webhook-stripe` (status updates)
- `booking-complete` (status checks)

---

#### Fix Voorstel

**Database Voorstel:**

```sql
-- Add CHECK constraint for status consistency
ALTER TABLE bookings
ADD CONSTRAINT check_booking_payment_status_consistency
CHECK (
  -- Rule 1: confirmed requires paid or deposit_paid
  (booking_status = 'confirmed' AND payment_status IN ('paid', 'deposit_paid'))
  OR
  -- Rule 2: pending allows unpaid or awaiting_payment
  (booking_status = 'pending' AND payment_status IN ('unpaid', 'awaiting_payment'))
  OR
  -- Rule 3: cancelled allows any payment status (refunded later)
  (booking_status = 'cancelled')
);
```

**Validatie Voorstel:**

- ✅ Database-level CHECK constraint
- ✅ State machine in RPC functions
- ✅ Validatie in Edge Functions (pre-check)

**Transactie Voorstel:**

- Status updates gebeuren al in transacties (via RPC)
- Extra validatie voegt safety layer toe

**Backwards Compatibility:**

- ⚠️ CHECK constraint kan bestaande data breken (migration nodig)
- ✅ Nieuwe bookings worden correct gevalideerd

**Test Cases:**

1. `booking_status = 'confirmed'`, `payment_status = 'unpaid'` → moet falen
2. `booking_status = 'pending'`, `payment_status = 'paid'` → moet falen
3. `booking_status = 'confirmed'`, `payment_status = 'paid'` → moet slagen

---

### B.3 Room Type Booked vs Room Selection Mismatch

#### Probleem

**Locatie:** `booking-complete/index.ts` (trip_pilgrims creation)

**Huidige Code:**

```typescript
// In rpc_complete_booking_with_pilgrims:
INSERT INTO trip_pilgrims (
  room_type_booked,
  ...
) VALUES (
  (SELECT preferred_roomtype FROM booking_pilgrims WHERE id = v_booking_pilgrim_id),
  ...
);
```

**Probleem:**

- ⚠️ `room_type_booked` komt uit `booking_pilgrims.preferred_roomtype`
- ⚠️ `preferred_roomtype` komt uit `room_selection[].room_type_label`
- ⚠️ Geen validatie dat `room_type_booked` bestaat in `room_selection`

**Impact:**

- 🟡 **MEDIUM:** `trip_pilgrims.room_type_booked` kan inconsistent zijn
- 🟡 **MEDIUM:** Problemen bij room assignment (verkeerd room type)
- ⚠️ Data inconsistentie

**Waarschijnlijkheid:** Low (logica voorkomt dit meestal)

**Betrokken Flows:**

- `booking-complete` (trip_pilgrims creation)

---

#### Fix Voorstel

**Validatie Voorstel:**

```sql
-- In rpc_complete_booking_with_pilgrims:
-- Validate room_type_booked exists in room_selection
SELECT EXISTS(
  SELECT 1
  FROM jsonb_array_elements(
    (SELECT room_selection FROM bookings WHERE id = v_booking_id)
  ) AS room
  WHERE room->>'room_type_label' = v_room_type_booked
) INTO v_room_type_exists;

IF NOT v_room_type_exists THEN
  RAISE EXCEPTION 'Room type % not found in booking room_selection', v_room_type_booked;
END IF;
```

**Backwards Compatibility:**

- ✅ Geen breaking changes
- ✅ Bestaande bookings blijven werken

**Test Cases:**

1. `room_type_booked` bestaat in `room_selection` → moet slagen
2. `room_type_booked` bestaat niet in `room_selection` → moet falen
3. `room_type_booked` is NULL → moet falen (of toestaan?)

---

## C. Database Beperkingen en Ontbrekende Constraints

### C.1 Missing CHECK Constraints

#### Probleem

**Locatie:** `bookings` tabel

**Ontbrekende Constraints:**

1. ❌ `pilgrims_count > 0`
2. ❌ `total_amount >= 0`
3. ❌ `rooms_amount >= 0`
4. ❌ `extras_amount >= 0`
5. ❌ `booking_status IN ('pending', 'confirmed', 'cancelled')`
6. ❌ `payment_status IN ('unpaid', 'awaiting_payment', 'paid', 'deposit_paid', 'failed')`
7. ❌ `payment_method IN ('full', 'deposit')`

**Huidige Schema:**

```sql
CREATE TABLE bookings (
  pilgrims_count INTEGER NOT NULL,  -- Geen CHECK constraint
  total_amount NUMERIC NOT NULL,    -- Geen CHECK constraint
  booking_status TEXT NOT NULL,     -- Geen CHECK constraint
  payment_status TEXT NOT NULL,     -- Geen CHECK constraint
  ...
);
```

**Impact:**

- 🟠 **HIGH:** Invalid data kan worden opgeslagen
- 🟠 **HIGH:** Negatieve prijzen mogelijk
- 🟠 **HIGH:** Invalid status values mogelijk

**Waarschijnlijkheid:** Low (validatie voorkomt dit meestal, maar database constraint is veiliger)

---

#### Fix Voorstel

**Database Voorstel:**

```sql
-- Add CHECK constraints
ALTER TABLE bookings
ADD CONSTRAINT check_pilgrims_count_positive
CHECK (pilgrims_count > 0);

ALTER TABLE bookings
ADD CONSTRAINT check_total_amount_non_negative
CHECK (total_amount >= 0);

ALTER TABLE bookings
ADD CONSTRAINT check_rooms_amount_non_negative
CHECK (rooms_amount >= 0);

ALTER TABLE bookings
ADD CONSTRAINT check_extras_amount_non_negative
CHECK (extras_amount >= 0);

ALTER TABLE bookings
ADD CONSTRAINT check_booking_status
CHECK (booking_status IN ('pending', 'confirmed', 'cancelled'));

ALTER TABLE bookings
ADD CONSTRAINT check_payment_status
CHECK (payment_status IN ('unpaid', 'awaiting_payment', 'paid', 'deposit_paid', 'failed'));

ALTER TABLE bookings
ADD CONSTRAINT check_payment_method
CHECK (payment_method IN ('full', 'deposit'));
```

**Backwards Compatibility:**

- ⚠️ CHECK constraints kunnen bestaande data breken (migration nodig)
- ✅ Nieuwe bookings worden correct gevalideerd

**Test Cases:**

1. `pilgrims_count = 0` → moet falen
2. `total_amount = -100` → moet falen
3. `booking_status = 'invalid'` → moet falen

---

### C.2 Missing UNIQUE Constraints

#### Probleem

**Locatie:** `bookings` tabel

**Ontbrekende Constraints:**

1. ❌ `(organisation_id, booking_number)` UNIQUE (booking_number is al UNIQUE, maar extra constraint is veiliger)
2. ❌ `(trip_id, main_pilgrim_id)` UNIQUE? (Nee, één pilgrim kan meerdere bookings hebben)

**Huidige Schema:**

```sql
CREATE TABLE bookings (
  booking_number TEXT NOT NULL UNIQUE,  -- ✅ Al UNIQUE
  organisation_id UUID NOT NULL,
  trip_id UUID NOT NULL,
  main_pilgrim_id UUID,
  ...
);
```

**Impact:**

- 🟢 **LOW:** `booking_number` is al UNIQUE (voldoende)
- 🟢 **LOW:** Geen extra UNIQUE constraints nodig

**Waarschijnlijkheid:** Very Low

---

### C.3 Missing Foreign Key Constraints

#### Probleem

**Locatie:** `bookings` tabel

**Huidige Constraints:**

- ✅ `organisation_id` → `organisaties.id` (FK exists)
- ✅ `trip_id` → `trips.id` (FK exists)
- ✅ `main_pilgrim_id` → `pilgrims.id` (FK exists)

**Status:** ✅ Alle FK constraints aanwezig

---

## D. Statusmodel & State Machine Inconsistenties

### D.1 Invalid Status Transitions

#### Probleem

**Locatie:** Alle flows die status updaten

**Mogelijke Invalid Transitions:**

1. `pending` → `cancelled` (OK)
2. `pending` → `confirmed` (OK, via webhook)
3. `confirmed` → `pending` (❌ INVALID)
4. `confirmed` → `cancelled` (OK)
5. `cancelled` → `confirmed` (❌ INVALID)

**Huidige Code:**

```typescript
// Geen state machine enforcement
// Elke flow kan status direct updaten
await updateBookingStatus(supabase, bookingId, 'confirmed');
```

**Probleem:**

- ❌ Geen state machine enforcement
- ❌ Elke flow kan elke status zetten
- ❌ Geen validatie van status transitions

**Impact:**

- 🟠 **HIGH:** Invalid status transitions mogelijk
- 🟠 **HIGH:** Booking kan in invalid state komen
- ⚠️ Confusion in admin panel

**Waarschijnlijkheid:** Low (logica voorkomt dit meestal, maar enforcement is veiliger)

---

#### Fix Voorstel

**Database Voorstel:**

```sql
-- Create state machine function
CREATE OR REPLACE FUNCTION public.validate_booking_status_transition(
  p_current_status TEXT,
  p_new_status TEXT
) RETURNS BOOLEAN AS $$
BEGIN
  -- Valid transitions
  IF p_current_status = 'pending' AND p_new_status IN ('confirmed', 'cancelled') THEN
    RETURN TRUE;
  END IF;

  IF p_current_status = 'confirmed' AND p_new_status = 'cancelled' THEN
    RETURN TRUE;
  END IF;

  -- Invalid transitions
  RETURN FALSE;
END;
$$ LANGUAGE plpgsql;

-- Use in RPC functions
-- In rpc_process_checkout_session_completed:
IF NOT public.validate_booking_status_transition(v_current_booking_status, 'confirmed') THEN
  RAISE EXCEPTION 'Invalid status transition: % -> %', v_current_booking_status, 'confirmed';
END IF;
```

**Validatie Voorstel:**

- ✅ State machine function in database
- ✅ Validatie in RPC functions
- ✅ Validatie in Edge Functions (pre-check)

**Backwards Compatibility:**

- ✅ Geen breaking changes (alleen extra validatie)
- ✅ Bestaande bookings blijven werken

**Test Cases:**

1. `pending` → `confirmed` → moet slagen
2. `confirmed` → `pending` → moet falen
3. `cancelled` → `confirmed` → moet falen

---

### D.2 Payment Status vs Booking Status Dead-End States

#### Probleem

**Locatie:** Alle flows die status updaten

**Mogelijke Dead-End States:**

1. `booking_status = 'cancelled'`, `payment_status = 'paid'` → refund nodig
2. `booking_status = 'confirmed'`, `payment_status = 'failed'` → retry nodig
3. `booking_status = 'pending'`, `payment_status = 'paid'` → webhook niet verwerkt

**Huidige Code:**

```typescript
// Geen handling van dead-end states
// Status updates gebeuren los van elkaar
```

**Probleem:**

- ❌ Geen detection van dead-end states
- ❌ Geen automatic recovery
- ❌ Geen alerts voor organisator

**Impact:**

- 🟡 **MEDIUM:** Bookings kunnen in dead-end state blijven
- 🟡 **MEDIUM:** Manual intervention nodig
- ⚠️ Klant kan niet verder

**Waarschijnlijkheid:** Low (zeldzaam, maar problematisch als het gebeurt)

---

#### Fix Voorstel

**Technisch Voorstel:**

1. **Detect dead-end states** via periodic job
2. **Alert organisator** via email/notification
3. **Optioneel:** Automatic recovery (bijv. retry failed payment)

**Database Voorstel:**

```sql
-- Create function to detect dead-end states
CREATE OR REPLACE FUNCTION public.detect_booking_dead_end_states()
RETURNS TABLE (
  booking_id UUID,
  booking_status TEXT,
  payment_status TEXT,
  issue_description TEXT
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    b.id,
    b.booking_status,
    b.payment_status,
    CASE
      WHEN b.booking_status = 'cancelled' AND b.payment_status = 'paid' THEN
        'Cancelled booking with paid payment - refund needed'
      WHEN b.booking_status = 'confirmed' AND b.payment_status = 'failed' THEN
        'Confirmed booking with failed payment - retry needed'
      WHEN b.booking_status = 'pending' AND b.payment_status = 'paid' THEN
        'Pending booking with paid payment - webhook not processed'
      ELSE
        'Unknown issue'
    END
  FROM bookings b
  WHERE
    (b.booking_status = 'cancelled' AND b.payment_status = 'paid')
    OR
    (b.booking_status = 'confirmed' AND b.payment_status = 'failed')
    OR
    (b.booking_status = 'pending' AND b.payment_status = 'paid');
END;
$$ LANGUAGE plpgsql;
```

**Backwards Compatibility:**

- ✅ Geen breaking changes
- ✅ Bestaande bookings blijven werken

**Test Cases:**

1. Dead-end state detection → moet correct detecteren
2. Alert organisator → moet email sturen
3. Automatic recovery → moet retry failed payment

---

## E. Prijs- en Roomconfig Edge Cases

### E.1 Price Change During Booking

#### Probleem

**Zie A.2 (Price Change During Booking Race Condition)**

**Extra Edge Cases:**

1. **Prijs wordt verlaagd** tussen create en checkout → klant betaalt te veel
2. **Prijs wordt verhoogd** tussen create en checkout → klant betaalt te weinig
3. **Prijs wordt 0** tussen create en checkout → gratis booking

**Fix Voorstel:**

- ✅ Prijs snapshot in booking (huidige implementatie)
- ✅ Validatie in checkout (waarschuwing bij grote verschillen)
- ✅ Optioneel: Force re-create booking bij grote verschillen

---

### E.2 Room Type Deactivation During Booking

#### Probleem

**Locatie:** `booking-create/index.ts` (room type validatie)

**Scenario:**

1. Request A: GET `room_type_counts` → `is_bookable = true` ✅
2. Organisator deactiveert room type → `is_bookable = false` ❌
3. Request A: Valideert room type → OK (oude data)
4. Request A: INSERT booking → room type wordt opgeslagen
5. **Resultaat:** Booking met gedeactiveerd room type! ❌

**Huidige Code:**

```typescript
// booking-create/index.ts
const roomTypeCounts = await getRoomTypeCountsByIds(supabase, roomTypeIds);
// ... validation ...
if (!roomTypeCount.is_bookable) {
  // Error
}
```

**Probleem:**

- ❌ Geen locking op `room_type_counts` row
- ❌ Validatie gebeurt op moment van create, niet checkout
- ❌ Room type kan worden gedeactiveerd tussen create en checkout

**Impact:**

- 🟠 **HIGH:** Booking met gedeactiveerd room type
- 🟠 **HIGH:** Klant kan room type niet meer gebruiken
- ⚠️ Inconsistente data

**Waarschijnlijkheid:** Low (room types worden niet vaak gedeactiveerd)

---

#### Fix Voorstel

**Technisch Voorstel:**

1. **Lock `room_type_counts` row** tijdens booking creation
2. **Snapshot room type** in `bookings.room_selection` (huidige implementatie)
3. **Valideer room type** in checkout (hervalidatie)

**Database Voorstel:**

```sql
-- In rpc_create_booking_with_pilgrims:
-- Step 1: Lock room_type_counts rows
SELECT id, is_bookable, price_per_person, count
FROM room_type_counts
WHERE id = ANY(p_room_type_ids)
FOR UPDATE;

-- Step 2: Validate is_bookable
IF NOT room_type_count.is_bookable THEN
  RAISE EXCEPTION 'Room type % is not bookable', room_type_count.id;
END IF;
```

**Backwards Compatibility:**

- ✅ Geen breaking changes
- ✅ Bestaande bookings blijven werken

**Test Cases:**

1. Room type wordt gedeactiveerd tussen create en checkout → checkout moet waarschuwen
2. Room type wordt gedeactiveerd tijdens checkout → checkout moet falen
3. Room type snapshot wordt correct opgeslagen → booking heeft juiste room type

---

### E.3 Extra Deactivation During Booking

#### Probleem

**Zie A.3 (Extras Availability Race Condition)**

**Extra Edge Cases:**

1. **Extra wordt gedeactiveerd** tussen create en checkout → klant kan extra niet meer gebruiken
2. **Extra max_quantity wordt verlaagd** tussen create en checkout → klant heeft te veel extras
3. **Extra prijs wijzigt** tussen create en checkout → klant betaalt verkeerde prijs

**Fix Voorstel:**

- ✅ Extra snapshot in booking (huidige implementatie)
- ✅ Validatie in checkout (waarschuwing bij deactivatie)
- ✅ Optioneel: Force re-create booking bij grote verschillen

---

### E.4 Room Type Count Becomes Zero

#### Probleem

**Locatie:** `booking-create/index.ts` (room availability check)

**Scenario:**

1. Request A: GET `room_type_counts` → `count = 1` ✅
2. Request B: GET `room_type_counts` → `count = 1` ✅ (tegelijkertijd!)
3. Request A: Valideert `quantity = 1` → OK
4. Request B: Valideert `quantity = 1` → OK
5. Request A: INSERT booking → success, `count = 0`
6. Request B: INSERT booking → success, maar `count` is al 0!
7. **Resultaat:** Overbooking! ❌

**Huidige Code:**

```typescript
// booking-create/index.ts
if (room.quantity > roomTypeCount.count) {
  // Error
}
```

**Probleem:**

- ❌ Geen atomic check-and-decrement
- ❌ `count` wordt niet bijgewerkt na booking
- ❌ Race condition mogelijk

**Impact:**

- 🔴 **CRITICAL:** Overbooking mogelijk
- 🔴 **CRITICAL:** Meer bookings dan beschikbare kamers

**Waarschijnlijkheid:** Medium (twee gelijktijdige requests mogelijk)

---

#### Fix Voorstel

**Zie A.1 (Room Availability Race Condition)**

**Extra Fix:**

- ✅ Update `room_type_counts.count` na succesvolle booking
- ✅ Atomic check-and-decrement in RPC
- ✅ Fail fast als `count = 0`

---

## Implementatievoorstel

### Prioritering

**Fase 2.11.1 - Critical High Risk (Week 1):**

1. ✅ **A.1** - Room Availability Race Condition (CRITICAL)
2. ✅ **C.1** - Missing CHECK Constraints (HIGH)
3. ✅ **D.1** - Invalid Status Transitions (HIGH)

**Fase 2.11.2 - Important High Risk (Week 2):** 4. ✅ **A.2** - Price Change During Booking (HIGH) 5. ✅ **B.1** - Pilgrims Count vs Room Selection (HIGH) 6. ✅ **B.2** - Booking Status vs Payment Status (HIGH)

**Fase 2.11.3 - Nice to Have (Week 3):** 7. ✅ **A.3** - Extras Availability Race Condition (MEDIUM) 8. ✅ **B.3** - Room Type Booked vs Room Selection (MEDIUM) 9. ✅ **D.2** - Dead-End States Detection (MEDIUM) 10. ✅ **E.2** - Room Type Deactivation (MEDIUM)

---

### Implementatie Volgorde

#### Stap 1: Database Constraints (C.1)

**Doel:** Voorkom invalid data op database-level

**Migraties:**

1. `migrations/20250225_booking_check_constraints.sql`
2. `migrations/20250225_booking_status_state_machine.sql`

**Test:**

- Invalid data moet falen
- Valid data moet slagen

---

#### Stap 2: Room Availability Race Condition (A.1)

**Doel:** Voorkom overbooking

**Migraties:**

1. Update `rpc_create_booking_with_pilgrims` met room locking
2. Add `room_type_counts.count` decrement logic

**Test:**

- Twee gelijktijdige requests → slechts één moet slagen
- Overbooking moet falen

---

#### Stap 3: Status State Machine (D.1)

**Doel:** Voorkom invalid status transitions

**Migraties:**

1. `migrations/20250225_booking_status_state_machine.sql`
2. Update alle RPC functions met state machine validatie

**Test:**

- Invalid transitions moeten falen
- Valid transitions moeten slagen

---

#### Stap 4: Cross-Field Validations (B.1, B.2)

**Doel:** Voorkom data inconsistenties

**Migraties:**

1. Add CHECK constraints voor cross-field validations
2. Update RPC functions met extra validaties

**Test:**

- Inconsistente data moet falen
- Consistente data moet slagen

---

#### Stap 5: Price Change Handling (A.2)

**Doel:** Voorkom prijs inconsistenties

**Migraties:**

1. Add price validation in checkout
2. Add price snapshot validation

**Test:**

- Prijs wijzigingen moeten worden gedetecteerd
- Waarschuwingen moeten worden getoond

---

### Test Plan

**Unit Tests:**

- ✅ CHECK constraints werken correct
- ✅ State machine validatie werkt correct
- ✅ Room availability locking werkt correct

**Integration Tests:**

- ✅ Twee gelijktijdige bookings → slechts één slaagt
- ✅ Invalid status transitions → falen
- ✅ Cross-field validations → werken correct

**End-to-End Tests:**

- ✅ Volledige booking flow met alle validaties
- ✅ Edge cases (prijs wijzigingen, room deactivatie)
- ✅ Dead-end state detection

---

### Backwards Compatibility

**Breaking Changes:**

- ⚠️ CHECK constraints kunnen bestaande data breken
- ⚠️ State machine kan bestaande transitions blokkeren

**Migration Strategy:**

1. **Data cleanup** vóór constraint toevoeging
2. **Gradual rollout** (test op staging eerst)
3. **Rollback plan** (constraints kunnen worden verwijderd)

---

**Einde FASE_2_11_ANALYSE_HIGH_RISK.md**
