# Fase 2.11 — High Risk Fixes: Volledig Implementatieplan

**Datum:** 2025-02-25  
**Module:** Rihlaah Booking Module  
**Fase:** 2.11 - High Risk Fixes (Complete Implementatieplan)

---

## 📋 Inhoudsopgave

1. [Deel 1: Analyse per High-Risk Probleem](#deel-1-analyse-per-high-risk-probleem)
2. [Deel 2: Volledig Fix-Plan](#deel-2-volledig-fix-plan)
3. [Deel 3: Implementatievolgorde](#deel-3-implementatievolgorde)
4. [Deel 4: Definition of Done](#deel-4-definition-of-done)

---

# Deel 1: Analyse per High-Risk Probleem

## 1. Room Availability Race Condition (CRITICAL HIGH RISK)

### Probleembeschrijving

**Exacte Locatie in Code:**

- `supabase/functions/booking-create/index.ts` (regels 174-215)
- `migrations/20250225_rpc_create_booking_with_pilgrims.sql` (geen room availability check)

**Hoe Overbooking Nu Kan Plaatsvinden:**

**Scenario 1: Twee gelijktijdige requests**

```
Tijd | Request A                          | Request B                          | Database State
-----|-------------------------------------|-------------------------------------|----------------
T1   | SELECT room_type_counts            |                                     | count = 5
T2   |                                     | SELECT room_type_counts            | count = 5
T3   | Valideert: quantity=3 <= count=5 ✅|                                     | count = 5
T4   |                                     | Valideert: quantity=3 <= count=5 ✅| count = 5
T5   | INSERT booking                     |                                     | count = 5 (nog niet geüpdatet!)
T6   |                                     | INSERT booking                     | count = 5 (nog niet geüpdatet!)
T7   | COMMIT                             |                                     | count = 5 (booking A gemaakt)
T8   |                                     | COMMIT                             | count = 5 (booking B gemaakt)
Resultaat: 6 bookings voor 5 beschikbare kamers! ❌
```

**Scenario 2: Count wordt niet geüpdatet**

- `room_type_counts.count` wordt **NOOIT** geüpdatet na booking creation
- Count blijft altijd hetzelfde, ongeacht hoeveel bookings er zijn gemaakt
- Overbooking is **GARANTEERD** bij meerdere gelijktijdige requests

**Queries die Schrijven naar room_type_counts:**

- ❌ **GEEN** - `room_type_counts` wordt alleen gelezen, nooit geschreven na booking
- ✅ Alleen organisator kan `room_type_counts` updaten via admin panel
- ❌ Geen automatische decrement bij booking creation

**Queries die Schrijven naar room_availability:**

- ✅ `room_availability` wordt gebruikt voor room assignment (na booking-complete)
- ❌ Maar `room_type_counts.count` wordt niet gebruikt voor availability check

**Queries die Schrijven naar trip_pilgrims:**

- ✅ `trip_pilgrims` wordt aangemaakt in `rpc_complete_booking_with_pilgrims`
- ❌ Maar dit gebeurt NA booking creation, niet tijdens

### Locking Analyse

**Is SELECT FOR UPDATE Nodig?**

- ✅ **JA** - `room_type_counts` rows moeten worden gelockt tijdens booking creation
- ✅ Lock moet gebeuren in RPC function (niet in Edge Function)
- ✅ Lock moet gebeuren VOOR validatie, niet erna

**Is Atomic Decrement Nodig?**

- ✅ **JA** - `room_type_counts.count` moet worden gedecrementeerd na succesvolle booking
- ✅ Decrement moet in dezelfde transactie als booking insert
- ✅ Als booking faalt, moet count niet worden gedecrementeerd (rollback)

**Waar Race Conditions Exact Ontstaan:**

1. **Tijdens `booking-create`** (Edge Function):
   - Regel 175: `getRoomTypeCountsByIds()` - geen locking
   - Regel 193: `validateRoomSelection()` - gebruikt oude count
   - Regel 280: `rpc_create_booking_with_pilgrims()` - geen room availability check

2. **Tijdens `rpc_create_booking_with_pilgrims`** (RPC):
   - Geen room availability check
   - Geen locking op `room_type_counts`
   - Geen decrement van `room_type_counts.count`

### Integratie Zonder Flow te Breken

**Huidige Flow:**

```
booking-create/index.ts:
1. Valideer input
2. GET room_type_counts (geen locking)
3. Valideer room selection
4. Calculate price
5. RPC: rpc_create_booking_with_pilgrims
   - Geen room availability check
   - Geen count decrement
```

**Nieuwe Flow (met fix):**

```
booking-create/index.ts:
1. Valideer input
2. GET room_type_counts (voor prijsberekening, geen locking nodig)
3. Valideer room selection (pre-check, kan fout zijn)
4. Calculate price
5. RPC: rpc_create_booking_with_pilgrims
   - LOCK room_type_counts rows (SELECT FOR UPDATE)
   - Valideer availability (met locked data)
   - INSERT booking
   - DECREMENT room_type_counts.count
   - COMMIT (of rollback bij error)
```

**Backwards Compatibility:**

- ✅ Geen breaking changes voor API contract
- ⚠️ Bestaande bookings kunnen inconsistent zijn (count niet gedecrementeerd)
- ✅ Nieuwe bookings worden correct afgehandeld

---

## 2. Prijswijziging tussen create → checkout (HIGH RISK)

### Probleembeschrijving

**Exacte Locatie in Code:**

- `supabase/functions/booking-create/index.ts` (regels 240-280) - prijs wordt opgeslagen
- `supabase/functions/booking-checkout/index.ts` (regels 131-144) - prijs wordt herberekend

**Hoe Prijzen Nu Kunnen Verschillen:**

**Scenario:**

```
Tijd | Actie                                    | Database State
-----|------------------------------------------|----------------
T1   | booking-create: GET room_type_counts    | price_per_person = 100
T2   | Calculate price: 3 × 100 = 300          |
T3   | INSERT booking: total_amount = 300      | bookings.total_amount = 300
T4   | Organisator wijzigt prijs               | price_per_person = 150
T5   | booking-checkout: GET room_type_counts  | price_per_person = 150
T6   | Re-calculate price: 3 × 150 = 450       |
T7   | Stripe Checkout: amount = 450           | bookings.total_amount = 300 (oud!)
Resultaat: Booking heeft verkeerde prijs opgeslagen! ❌
```

**Waar Prijs Opnieuw Wordt Berekend:**

- ✅ `booking-create`: Prijs wordt berekend en opgeslagen in `bookings.total_amount`
- ✅ `booking-checkout`: Prijs wordt **herberekend** maar booking wordt **niet geüpdatet**
- ❌ Discrepantie tussen `bookings.total_amount` en Stripe checkout amount

**Impact op Deposit:**

- Als deposit percentage 25% is:
  - Create: deposit = 300 × 0.25 = 75
  - Checkout: deposit = 450 × 0.25 = 112.50
  - ❌ Klant betaalt 112.50 maar booking heeft 75 opgeslagen

**Impact op Bestellingen die Openstaan:**

- Bookings in `pending` status hebben mogelijk verkeerde prijs
- Checkout gebruikt nieuwe prijs, maar booking heeft oude prijs
- Inconsistente data tussen booking en payment

### Oplossingsvoorstellen

#### Voorstel 1: Prijs Snapshotten (Huidige Implementatie Verbeteren)

**Huidige Implementatie:**

- ✅ Prijs wordt al opgeslagen in `bookings.total_amount` (snapshot)
- ❌ Maar checkout herberekent en gebruikt nieuwe prijs

**Verbetering:**

- ✅ Gebruik opgeslagen prijs uit booking (niet herberekenen)
- ✅ Valideer dat prijs niet te veel is veranderd (waarschuwing)
- ✅ Update booking als prijs significant is veranderd (>20%)

**Voordelen:**

- ✅ Klant betaalt wat hij heeft gezien tijdens create
- ✅ Geen verrassingen bij checkout
- ✅ Consistente data

**Nadelen:**

- ⚠️ Als prijs is verlaagd, betaalt klant te veel
- ⚠️ Als prijs is verhoogd, organisator krijgt te weinig

#### Voorstel 2: Prijs Revalidatie + Mismatch Errors

**Implementatie:**

- ✅ Checkout herberekent prijs (huidige implementatie)
- ✅ Vergelijk met opgeslagen prijs
- ✅ Als verschil > 5%: waarschuw organisator (niet blokkeer)
- ✅ Als verschil > 20%: blokkeer checkout, force re-create booking
- ✅ Update booking met nieuwe prijs als verschil < 20%

**Voordelen:**

- ✅ Detecteert prijs wijzigingen
- ✅ Beschermt tegen grote verschillen
- ✅ Flexibel voor kleine wijzigingen

**Nadelen:**

- ⚠️ Complexere logica
- ⚠️ Klant kan verrast worden door prijs wijziging

**Aanbeveling:** **Voorstel 1 (Prijs Snapshotten)** - eenvoudiger en eerlijker voor klant

---

## 3. Ontbrekende Database Constraints (HIGH)

### Volledige Constraint-Scan

#### 3.1 `bookings` Tabel

**Huidige Constraints:**

- ✅ `booking_number` UNIQUE
- ✅ `organisation_id` FK → `organisaties.id`
- ✅ `trip_id` FK → `trips.id`
- ✅ `main_pilgrim_id` FK → `pilgrims.id`

**Ontbrekende Constraints:**

1. **CHECK: `pilgrims_count > 0`**
   - **Risico:** Booking met 0 pilgrims mogelijk
   - **Impact:** HIGH - invalid data
   - **SQL:**

   ```sql
   ALTER TABLE bookings
   ADD CONSTRAINT check_pilgrims_count_positive
   CHECK (pilgrims_count > 0);
   ```

2. **CHECK: `total_amount >= 0`**
   - **Risico:** Negatieve prijzen mogelijk
   - **Impact:** HIGH - invalid data
   - **SQL:**

   ```sql
   ALTER TABLE bookings
   ADD CONSTRAINT check_total_amount_non_negative
   CHECK (total_amount >= 0);
   ```

3. **CHECK: `rooms_amount >= 0`**
   - **Risico:** Negatieve prijzen mogelijk
   - **Impact:** HIGH - invalid data
   - **SQL:**

   ```sql
   ALTER TABLE bookings
   ADD CONSTRAINT check_rooms_amount_non_negative
   CHECK (rooms_amount >= 0);
   ```

4. **CHECK: `extras_amount >= 0`**
   - **Risico:** Negatieve prijzen mogelijk
   - **Impact:** HIGH - invalid data
   - **SQL:**

   ```sql
   ALTER TABLE bookings
   ADD CONSTRAINT check_extras_amount_non_negative
   CHECK (extras_amount >= 0);
   ```

5. **CHECK: `booking_status IN ('pending', 'confirmed', 'cancelled')`**
   - **Risico:** Invalid status values mogelijk
   - **Impact:** HIGH - invalid data
   - **SQL:**

   ```sql
   ALTER TABLE bookings
   ADD CONSTRAINT check_booking_status
   CHECK (booking_status IN ('pending', 'confirmed', 'cancelled'));
   ```

6. **CHECK: `payment_status IN ('unpaid', 'awaiting_payment', 'paid', 'deposit_paid', 'failed')`**
   - **Risico:** Invalid status values mogelijk
   - **Impact:** HIGH - invalid data
   - **SQL:**

   ```sql
   ALTER TABLE bookings
   ADD CONSTRAINT check_payment_status
   CHECK (payment_status IN ('unpaid', 'awaiting_payment', 'paid', 'deposit_paid', 'failed'));
   ```

7. **CHECK: `payment_method IN ('full', 'deposit')`**
   - **Risico:** Invalid payment method mogelijk
   - **Impact:** HIGH - invalid data
   - **SQL:**

   ```sql
   ALTER TABLE bookings
   ADD CONSTRAINT check_payment_method
   CHECK (payment_method IN ('full', 'deposit'));
   ```

8. **CHECK: `pilgrims_count = SUM(room_selection[].quantity)`**
   - **Risico:** Inconsistente data tussen pilgrims_count en room_selection
   - **Impact:** HIGH - invalid data
   - **SQL:**

   ```sql
   ALTER TABLE bookings
   ADD CONSTRAINT check_pilgrims_count_matches_room_selection
   CHECK (
     pilgrims_count = (
       SELECT COALESCE(SUM((value->>'quantity')::INTEGER), 0)
       FROM jsonb_array_elements(room_selection)
     )
   );
   ```

9. **CHECK: `total_amount = rooms_amount + extras_amount`**
   - **Risico:** Inconsistente data tussen total_amount en sum
   - **Impact:** HIGH - invalid data
   - **SQL:**
   ```sql
   ALTER TABLE bookings
   ADD CONSTRAINT check_total_amount_matches_sum
   CHECK (total_amount = rooms_amount + COALESCE(extras_amount, 0));
   ```

#### 3.2 `booking_pilgrims` Tabel

**Huidige Constraints:**

- ✅ `type` CHECK (`type IN ('main', 'additional')`)
- ✅ `booking_id` FK → `bookings.id`

**Ontbrekende Constraints:**

1. **CHECK: `first_name IS NOT NULL AND length(trim(first_name)) > 0`**
   - **Risico:** Lege strings mogelijk
   - **Impact:** MEDIUM - invalid data
   - **SQL:**

   ```sql
   ALTER TABLE booking_pilgrims
   ADD CONSTRAINT check_first_name_not_empty
   CHECK (first_name IS NOT NULL AND length(trim(first_name)) > 0);
   ```

2. **CHECK: `last_name IS NOT NULL AND length(trim(last_name)) > 0`**
   - **Risico:** Lege strings mogelijk
   - **Impact:** MEDIUM - invalid data
   - **SQL:**

   ```sql
   ALTER TABLE booking_pilgrims
   ADD CONSTRAINT check_last_name_not_empty
   CHECK (last_name IS NOT NULL AND length(trim(last_name)) > 0);
   ```

3. **CHECK: `gender IN ('man', 'vrouw') OR gender IS NULL`**
   - **Risico:** Invalid gender values mogelijk
   - **Impact:** MEDIUM - invalid data
   - **SQL:**
   ```sql
   ALTER TABLE booking_pilgrims
   ADD CONSTRAINT check_gender_valid
   CHECK (gender IS NULL OR gender IN ('man', 'vrouw'));
   ```

#### 3.3 `booking_payments` Tabel

**Huidige Constraints:**

- ✅ `payment_type` CHECK (`payment_type IN ('full', 'deposit', 'remainder')`)
- ✅ `booking_id` FK → `bookings.id`

**Ontbrekende Constraints:**

1. **CHECK: `amount > 0`**
   - **Risico:** Negatieve of nul bedragen mogelijk
   - **Impact:** HIGH - invalid data
   - **SQL:**

   ```sql
   ALTER TABLE booking_payments
   ADD CONSTRAINT check_amount_positive
   CHECK (amount > 0);
   ```

2. **CHECK: `currency IN ('EUR', 'USD', 'GBP')`** (of andere valuta)
   - **Risico:** Invalid currency codes mogelijk
   - **Impact:** MEDIUM - invalid data
   - **SQL:**

   ```sql
   ALTER TABLE booking_payments
   ADD CONSTRAINT check_currency_valid
   CHECK (currency IN ('EUR', 'USD', 'GBP'));
   ```

3. **CHECK: `application_fee_amount >= 0 OR application_fee_amount IS NULL`**
   - **Risico:** Negatieve application fees mogelijk
   - **Impact:** MEDIUM - invalid data
   - **SQL:**
   ```sql
   ALTER TABLE booking_payments
   ADD CONSTRAINT check_application_fee_non_negative
   CHECK (application_fee_amount IS NULL OR application_fee_amount >= 0);
   ```

#### 3.4 `room_type_counts` Tabel

**Huidige Constraints:**

- ✅ `(accommodation_id, room_type)` UNIQUE
- ✅ `accommodation_id` FK → `trip_accommodations.id`

**Ontbrekende Constraints:**

1. **CHECK: `count >= 0`**
   - **Risico:** Negatieve counts mogelijk
   - **Impact:** HIGH - invalid data
   - **SQL:**

   ```sql
   ALTER TABLE room_type_counts
   ADD CONSTRAINT check_count_non_negative
   CHECK (count >= 0);
   ```

2. **CHECK: `price_per_person >= 0 OR price_per_person IS NULL`**
   - **Risico:** Negatieve prijzen mogelijk
   - **Impact:** HIGH - invalid data
   - **SQL:**
   ```sql
   ALTER TABLE room_type_counts
   ADD CONSTRAINT check_price_per_person_non_negative
   CHECK (price_per_person IS NULL OR price_per_person >= 0);
   ```

#### 3.5 `booking_completion_tokens` Tabel

**Huidige Constraints:**

- ✅ `token` UNIQUE
- ✅ `booking_id` FK → `bookings.id`

**Ontbrekende Constraints:**

1. **CHECK: `expires_at > created_at`**
   - **Risico:** Token kan direct expired zijn
   - **Impact:** MEDIUM - invalid data
   - **SQL:**

   ```sql
   ALTER TABLE booking_completion_tokens
   ADD CONSTRAINT check_expires_at_after_created_at
   CHECK (expires_at > created_at);
   ```

2. **CHECK: `used_at >= created_at OR used_at IS NULL`**
   - **Risico:** used_at kan in verleden van created_at zijn
   - **Impact:** LOW - invalid data
   - **SQL:**
   ```sql
   ALTER TABLE booking_completion_tokens
   ADD CONSTRAINT check_used_at_after_created_at
   CHECK (used_at IS NULL OR used_at >= created_at);
   ```

### Impact op Bestaande Data

**Risico's:**

- ⚠️ CHECK constraints kunnen bestaande data breken
- ⚠️ Data cleanup nodig vóór constraint toevoeging
- ⚠️ Migration strategy nodig

**Migration Strategy:**

1. **Data cleanup script** - fix invalid data vóór constraint toevoeging
2. **Gradual rollout** - test op staging eerst
3. **Rollback plan** - constraints kunnen worden verwijderd

---

## 4. Status Model Inconsistenties (HIGH)

### Mogelijke Verkeerde State Transitions

**Huidige State Machine (Niet Geenforced):**

```
booking_status:
  pending → confirmed (via webhook)
  pending → cancelled (via admin)
  confirmed → cancelled (via admin)

payment_status:
  unpaid → awaiting_payment (via checkout)
  awaiting_payment → paid (via webhook)
  awaiting_payment → failed (via webhook)
  unpaid → paid (direct, via webhook)
  paid → refunded (via admin, TODO)
```

**Illegale Transitions die Nu Wél Kunnen:**

1. **`pending` → `confirmed` zonder payment**
   - Kan gebeuren als webhook wordt aangeroepen zonder payment
   - **Locatie:** `rpc_process_checkout_session_completed`
   - **Fix:** Valideer dat payment_status = 'paid' vóór booking_status = 'confirmed'

2. **`confirmed` → `pending`**
   - Kan gebeuren als admin booking status handmatig wijzigt
   - **Locatie:** Admin panel (niet in booking module, maar mogelijk)
   - **Fix:** State machine enforcement

3. **`cancelled` → `confirmed`**
   - Kan gebeuren als admin booking status handmatig wijzigt
   - **Locatie:** Admin panel
   - **Fix:** State machine enforcement

4. **`paid` → `unpaid`**
   - Kan gebeuren als payment status handmatig wordt gewijzigd
   - **Locatie:** Admin panel
   - **Fix:** State machine enforcement

**Waar Transitions Plaatsvinden:**

1. **`rpc_create_booking_with_pilgrims`** (regel 95-96):
   - Sets: `booking_status = 'pending'`, `payment_status = 'unpaid'`
   - ✅ Correct

2. **`rpc_initiate_booking_checkout`** (regel 112):
   - Updates: `payment_status = 'awaiting_payment'`
   - ✅ Correct (booking_status blijft 'pending')

3. **`rpc_process_checkout_session_completed`** (regel 147-152):
   - Updates: `payment_status = 'paid'`, `booking_status = 'confirmed'`
   - ✅ Correct, maar geen validatie van huidige status

4. **`rpc_process_payment_failed`** (regel 85-90):
   - Updates: `payment_status = 'failed'`
   - ✅ Correct (booking_status blijft 'pending')

**Conflicten tussen booking_status en payment_status:**

1. **`booking_status = 'confirmed'` maar `payment_status = 'unpaid'`**
   - ❌ Illegale state
   - **Fix:** CHECK constraint

2. **`booking_status = 'pending'` maar `payment_status = 'paid'`**
   - ❌ Illegale state (webhook niet verwerkt)
   - **Fix:** CHECK constraint + detection

3. **`booking_status = 'cancelled'` maar `payment_status = 'paid'`**
   - ⚠️ Legale state (refund nodig)
   - **Fix:** Detection + alert

**Welke States Missing Zijn:**

- ❌ `refunded` status (TODO in webhook code)
- ❌ `partially_refunded` status
- ❌ `disputed` status

**Correcte State Machine:**

```
States:
  booking_status: {pending, confirmed, cancelled}
  payment_status: {unpaid, awaiting_payment, paid, deposit_paid, failed, refunded}

Valid Combinations:
  (pending, unpaid) ✅
  (pending, awaiting_payment) ✅
  (pending, failed) ✅
  (confirmed, paid) ✅
  (confirmed, deposit_paid) ✅
  (cancelled, unpaid) ✅
  (cancelled, paid) ✅ (refund needed)
  (cancelled, refunded) ✅

Invalid Combinations:
  (confirmed, unpaid) ❌
  (confirmed, awaiting_payment) ❌
  (confirmed, failed) ❌
  (pending, paid) ❌ (webhook not processed)
  (pending, deposit_paid) ❌ (webhook not processed)
```

**Hoe Transitions Kunnen Worden Afgedwongen:**

1. **Database-level CHECK constraint:**

   ```sql
   ALTER TABLE bookings
   ADD CONSTRAINT check_booking_payment_status_consistency
   CHECK (
     (booking_status = 'pending' AND payment_status IN ('unpaid', 'awaiting_payment', 'failed'))
     OR
     (booking_status = 'confirmed' AND payment_status IN ('paid', 'deposit_paid'))
     OR
     (booking_status = 'cancelled')
   );
   ```

2. **RPC-level state machine function:**

   ```sql
   CREATE OR REPLACE FUNCTION public.validate_booking_status_transition(
     p_current_booking_status TEXT,
     p_new_booking_status TEXT,
     p_current_payment_status TEXT,
     p_new_payment_status TEXT
   ) RETURNS BOOLEAN AS $$
   BEGIN
     -- Valid transitions logic
     -- Return TRUE if valid, FALSE if invalid
   END;
   $$ LANGUAGE plpgsql;
   ```

3. **Edge Function-level pre-check:**
   - Valideer status transitions vóór RPC call
   - Return error als transition invalid is

---

## 5. Cross-Field Validaties (HIGH)

### Matrix van Cross-Field Validatieproblemen

| Field 1               | Field 2                            | Probleem             | Impact | Locatie                              |
| --------------------- | ---------------------------------- | -------------------- | ------ | ------------------------------------ |
| `pilgrims_count`      | `room_selection[].quantity` sum    | Mismatch mogelijk    | HIGH   | `booking-create/index.ts:143`        |
| `total_amount`        | `rooms_amount + extras_amount`     | Mismatch mogelijk    | HIGH   | `rpc_create_booking_with_pilgrims`   |
| `room_type_booked`    | `room_selection[].room_type_label` | Mismatch mogelijk    | MEDIUM | `rpc_complete_booking_with_pilgrims` |
| `booking_status`      | `payment_status`                   | Inconsistente states | HIGH   | Alle flows                           |
| `gender`              | `co_bookers_together`              | Gender separation    | MEDIUM | Room assignment                      |
| `trip_settings.flags` | `booking_status`                   | Flags vs status      | MEDIUM | `booking-checkout`                   |

### Concrete Oplossingen

#### 1. `pilgrims_count` vs `room_selection[].quantity` sum

**Probleem:**

- Client kan `pilgrims_count` manipuleren
- Validatie gebeurt alleen in Edge Function, niet in RPC

**Oplossing:**

- ✅ Bereken `pilgrims_count` automatisch uit `room_selection` in RPC
- ✅ Verwijder `pilgrims_count` parameter uit RPC (of maak optioneel)
- ✅ CHECK constraint in database

**Locatie:**

- `migrations/20250225_rpc_create_booking_with_pilgrims.sql` (regel 27, 88)
- `supabase/functions/booking-create/index.ts` (regel 143-157)

#### 2. `total_amount` vs `rooms_amount + extras_amount`

**Probleem:**

- Client kan `total_amount` manipuleren
- Validatie gebeurt niet

**Oplossing:**

- ✅ Bereken `total_amount` automatisch in RPC
- ✅ CHECK constraint in database

**Locatie:**

- `migrations/20250225_rpc_create_booking_with_pilgrims.sql` (regel 89-91)

#### 3. `room_type_booked` vs `room_selection[].room_type_label`

**Probleem:**

- `room_type_booked` komt uit `booking_pilgrims.preferred_roomtype`
- Geen validatie dat dit bestaat in `room_selection`

**Oplossing:**

- ✅ Valideer in `rpc_complete_booking_with_pilgrims`
- ✅ Check dat `preferred_roomtype` exists in `bookings.room_selection`

**Locatie:**

- `migrations/20250225_rpc_complete_booking_with_pilgrims.sql` (regel 240-242)

#### 4. `booking_status` vs `payment_status`

**Probleem:**

- Inconsistente states mogelijk
- Geen enforcement

**Oplossing:**

- ✅ CHECK constraint (zie sectie 4)
- ✅ State machine function

**Locatie:**

- Alle RPC functions die status updaten

#### 5. `gender` vs `co_bookers_together`

**Probleem:**

- Gender separation nodig voor room assignment
- `co_bookers_together = true` betekent same-gender pilgrims

**Oplossing:**

- ✅ Validatie in room assignment logic (bestaande code)
- ⚠️ Geen fix nodig in booking module (wordt afgehandeld in room assignment)

**Locatie:**

- `lib/automaticRoomAssignment.ts` (bestaande code)

#### 6. `trip_settings.flags` vs `booking_status`

**Probleem:**

- Flags kunnen wijzigen tussen create en checkout
- Geen validatie dat flags consistent zijn met booking status

**Oplossing:**

- ✅ Re-validate flags in checkout (huidige implementatie)
- ✅ Error als flags inconsistent zijn

**Locatie:**

- `supabase/functions/booking-checkout/index.ts` (regel 100-129)

---

# Deel 2: Volledig Fix-Plan

## Fix HR-01: Room Availability Locking

### Wat Er Misgaat

- Twee gelijktijdige requests kunnen overbooking veroorzaken
- `room_type_counts.count` wordt niet geüpdatet na booking
- Geen locking op `room_type_counts` rows

### Waar Het Misgaat

- **Bestand:** `migrations/20250225_rpc_create_booking_with_pilgrims.sql`
- **Regel:** Geen room availability check (hele functie)
- **Bestand:** `supabase/functions/booking-create/index.ts`
- **Regel:** 174-215 (geen locking)

### Wat de Fix Precies Moet Zijn

**SQL Migratie:**

```sql
-- migrations/20250225_rpc_create_booking_with_pilgrims_room_locking.sql
-- Update rpc_create_booking_with_pilgrims to add room availability locking

CREATE OR REPLACE FUNCTION public.rpc_create_booking_with_pilgrims(
    -- ... existing parameters ...
)
RETURNS TABLE (...) AS $$
DECLARE
    -- ... existing variables ...
    v_room_type_count RECORD;
    v_room_item JSONB;
    v_requested_quantity INTEGER;
    v_available_count INTEGER;
BEGIN
    -- ... existing code (booking number generation) ...

    -- NEW: Step 1.5: Lock and validate room availability
    FOR v_room_item IN SELECT * FROM jsonb_array_elements(p_room_selection) LOOP
        v_requested_quantity := (v_room_item->>'quantity')::INTEGER;

        -- Lock room_type_counts row
        SELECT id, count, is_bookable, price_per_person
        INTO v_room_type_count
        FROM public.room_type_counts
        WHERE id = (v_room_item->>'room_type_count_id')::UUID
        FOR UPDATE; -- Lock row to prevent concurrent modifications

        -- Check if room type exists
        IF NOT FOUND THEN
            RAISE EXCEPTION 'Room type % not found', v_room_item->>'room_type_count_id';
        END IF;

        -- Check if room is bookable
        IF NOT v_room_type_count.is_bookable THEN
            RAISE EXCEPTION 'Room type % is not bookable', v_room_type_count.id;
        END IF;

        -- Check availability
        IF v_requested_quantity > v_room_type_count.count THEN
            RAISE EXCEPTION 'Room type % is not available (requested: %, available: %)',
                v_room_type_count.id, v_requested_quantity, v_room_type_count.count;
        END IF;

        -- Decrement count (will be committed with booking)
        UPDATE public.room_type_counts
        SET count = count - v_requested_quantity,
            updated_at = now()
        WHERE id = v_room_type_count.id;
    END LOOP;

    -- ... existing code (booking insert, booking_pilgrims insert) ...
END;
$$;
```

**RPC Updates:**

- ✅ Add room availability locking
- ✅ Add availability validation
- ✅ Add count decrement
- ✅ All in same transaction

**Edge Function Updates:**

- ✅ Geen wijzigingen nodig (validatie blijft als pre-check)
- ✅ RPC zal definitieve validatie doen

**Backwards Compatibility:**

- ✅ Geen breaking changes voor API
- ⚠️ Bestaande bookings kunnen inconsistent zijn (count niet gedecrementeerd)
- ✅ Data cleanup script nodig voor bestaande bookings

**Test Cases:**

1. Twee gelijktijdige requests voor laatste kamer → slechts één moet slagen
2. Request voor meer kamers dan beschikbaar → moet falen met duidelijke error
3. Request na count update → moet nieuwe count gebruiken
4. Booking failure → count moet niet worden gedecrementeerd (rollback)

---

## Fix HR-02: Pricing Mismatch Protection

### Wat Er Misgaat

- Prijs kan wijzigen tussen create en checkout
- Checkout herberekent prijs maar update booking niet
- Discrepantie tussen `bookings.total_amount` en Stripe amount

### Waar Het Misgaat

- **Bestand:** `supabase/functions/booking-checkout/index.ts`
- **Regel:** 131-144 (prijs herberekening)
- **Bestand:** `migrations/20250225_rpc_initiate_booking_checkout.sql`
- **Regel:** Geen prijs validatie

### Wat de Fix Precies Moet Zijn

**SQL Migratie:**

- ❌ Geen nieuwe migratie nodig
- ✅ Update bestaande RPC om prijs te valideren

**RPC Updates:**

```sql
-- In rpc_initiate_booking_checkout:
-- Add price validation (optional, as safeguard)

-- Compare stored price with recalculated price
-- If difference > 20%, log warning but don't block
-- Use stored price for Stripe (not recalculated)
```

**Edge Function Updates:**

```typescript
// supabase/functions/booking-checkout/index.ts
// Regel 131-144: Gebruik opgeslagen prijs uit booking

// OLD:
const priceResult = calculatePrice(priceInput);
const paymentAmount =
  validated.payment_method === 'deposit' && priceResult.depositAmount
    ? priceResult.depositAmount
    : priceResult.totalAmount;

// NEW:
// Use stored price from booking (snapshot)
const storedTotalAmount = booking.total_amount;
const storedRoomsAmount = booking.rooms_amount;
const storedExtrasAmount = booking.extras_amount || 0;

// Recalculate for validation only
const priceResult = calculatePrice(priceInput);
const recalculatedTotal = priceResult.totalAmount;

// Check for significant price difference (>20%)
const priceDifference = Math.abs(storedTotalAmount - recalculatedTotal);
const priceDifferencePercent = (priceDifference / storedTotalAmount) * 100;

if (priceDifferencePercent > 20) {
  // Log warning but don't block (price snapshot is source of truth)
  console.warn(
    `Price mismatch detected: stored=${storedTotalAmount}, recalculated=${recalculatedTotal}, diff=${priceDifferencePercent}%`,
  );
  // Optionally: notify organisator via email
}

// Use stored price for payment (snapshot is source of truth)
const paymentAmount =
  validated.payment_method === 'deposit' && booking.deposit_amount
    ? booking.deposit_amount
    : storedTotalAmount;
```

**Backwards Compatibility:**

- ✅ Geen breaking changes
- ✅ Bestaande bookings blijven werken
- ✅ Prijs snapshot is source of truth

**Test Cases:**

1. Prijs wijzigt tussen create en checkout → checkout gebruikt opgeslagen prijs
2. Prijs verschil > 20% → waarschuwing wordt gelogd
3. Deposit calculation → gebruikt opgeslagen deposit_amount

---

## Fix HR-03: CHECK Constraints

### Wat Er Misgaat

- Invalid data kan worden opgeslagen
- Geen database-level validatie
- Negatieve prijzen, invalid status values mogelijk

### Waar Het Misgaat

- **Bestand:** `migrations/create-booking-module-tables.sql`
- **Regel:** Alle tabellen (geen CHECK constraints)

### Wat de Fix Precies Moet Zijn

**SQL Migratie:**

```sql
-- migrations/20250225_booking_check_constraints.sql

-- 1. bookings table constraints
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

ALTER TABLE bookings
ADD CONSTRAINT check_pilgrims_count_matches_room_selection
CHECK (
  pilgrims_count = (
    SELECT COALESCE(SUM((value->>'quantity')::INTEGER), 0)
    FROM jsonb_array_elements(room_selection)
  )
);

ALTER TABLE bookings
ADD CONSTRAINT check_total_amount_matches_sum
CHECK (total_amount = rooms_amount + COALESCE(extras_amount, 0));

ALTER TABLE bookings
ADD CONSTRAINT check_booking_payment_status_consistency
CHECK (
  (booking_status = 'pending' AND payment_status IN ('unpaid', 'awaiting_payment', 'failed'))
  OR
  (booking_status = 'confirmed' AND payment_status IN ('paid', 'deposit_paid'))
  OR
  (booking_status = 'cancelled')
);

-- 2. booking_pilgrims table constraints
ALTER TABLE booking_pilgrims
ADD CONSTRAINT check_first_name_not_empty
CHECK (first_name IS NOT NULL AND length(trim(first_name)) > 0);

ALTER TABLE booking_pilgrims
ADD CONSTRAINT check_last_name_not_empty
CHECK (last_name IS NOT NULL AND length(trim(last_name)) > 0);

ALTER TABLE booking_pilgrims
ADD CONSTRAINT check_gender_valid
CHECK (gender IS NULL OR gender IN ('man', 'vrouw'));

-- 3. booking_payments table constraints
ALTER TABLE booking_payments
ADD CONSTRAINT check_amount_positive
CHECK (amount > 0);

ALTER TABLE booking_payments
ADD CONSTRAINT check_currency_valid
CHECK (currency IN ('EUR', 'USD', 'GBP'));

ALTER TABLE booking_payments
ADD CONSTRAINT check_application_fee_non_negative
CHECK (application_fee_amount IS NULL OR application_fee_amount >= 0);

-- 4. room_type_counts table constraints
ALTER TABLE room_type_counts
ADD CONSTRAINT check_count_non_negative
CHECK (count >= 0);

ALTER TABLE room_type_counts
ADD CONSTRAINT check_price_per_person_non_negative
CHECK (price_per_person IS NULL OR price_per_person >= 0);

-- 5. booking_completion_tokens table constraints
ALTER TABLE booking_completion_tokens
ADD CONSTRAINT check_expires_at_after_created_at
CHECK (expires_at > created_at);

ALTER TABLE booking_completion_tokens
ADD CONSTRAINT check_used_at_after_created_at
CHECK (used_at IS NULL OR used_at >= created_at);
```

**Data Cleanup Script:**

```sql
-- migrations/20250225_booking_data_cleanup.sql
-- Fix invalid data before adding constraints

-- Fix negative amounts
UPDATE bookings SET total_amount = 0 WHERE total_amount < 0;
UPDATE bookings SET rooms_amount = 0 WHERE rooms_amount < 0;
UPDATE bookings SET extras_amount = 0 WHERE extras_amount < 0;

-- Fix zero pilgrims_count
UPDATE bookings SET pilgrims_count = 1 WHERE pilgrims_count <= 0;

-- Fix invalid status values
UPDATE bookings SET booking_status = 'pending' WHERE booking_status NOT IN ('pending', 'confirmed', 'cancelled');
UPDATE bookings SET payment_status = 'unpaid' WHERE payment_status NOT IN ('unpaid', 'awaiting_payment', 'paid', 'deposit_paid', 'failed');

-- Fix pilgrims_count mismatch
UPDATE bookings b
SET pilgrims_count = (
  SELECT COALESCE(SUM((value->>'quantity')::INTEGER), 0)
  FROM jsonb_array_elements(b.room_selection)
)
WHERE pilgrims_count != (
  SELECT COALESCE(SUM((value->>'quantity')::INTEGER), 0)
  FROM jsonb_array_elements(b.room_selection)
);

-- Fix total_amount mismatch
UPDATE bookings
SET total_amount = rooms_amount + COALESCE(extras_amount, 0)
WHERE total_amount != rooms_amount + COALESCE(extras_amount, 0);

-- Fix booking/payment status inconsistencies
UPDATE bookings
SET payment_status = 'unpaid'
WHERE booking_status = 'pending' AND payment_status NOT IN ('unpaid', 'awaiting_payment', 'failed');

UPDATE bookings
SET payment_status = 'paid'
WHERE booking_status = 'confirmed' AND payment_status NOT IN ('paid', 'deposit_paid');
```

**RPC Updates:**

- ❌ Geen RPC updates nodig (constraints zijn database-level)

**Edge Function Updates:**

- ❌ Geen Edge Function updates nodig (constraints zijn database-level)

**Backwards Compatibility:**

- ⚠️ Data cleanup nodig vóór constraint toevoeging
- ⚠️ Constraints kunnen bestaande data breken
- ✅ Nieuwe bookings worden correct gevalideerd

**Test Cases:**

1. Invalid data insert → moet falen met constraint error
2. Valid data insert → moet slagen
3. Data cleanup script → moet invalid data fixen

---

## Fix HR-04: Status Model Enforcement

### Wat Er Misgaat

- Invalid status transitions mogelijk
- Geen state machine enforcement
- Inconsistente states tussen booking_status en payment_status

### Waar Het Misgaat

- **Bestand:** Alle RPC functions die status updaten
- **Bestand:** Admin panel (mogelijk handmatige status wijzigingen)

### Wat de Fix Precies Moet Zijn

**SQL Migratie:**

```sql
-- migrations/20250225_booking_status_state_machine.sql

-- 1. State machine validation function
CREATE OR REPLACE FUNCTION public.validate_booking_status_transition(
    p_current_booking_status TEXT,
    p_new_booking_status TEXT,
    p_current_payment_status TEXT,
    p_new_payment_status TEXT
) RETURNS BOOLEAN AS $$
BEGIN
    -- Valid transitions for booking_status
    IF p_current_booking_status = 'pending' AND p_new_booking_status IN ('confirmed', 'cancelled') THEN
        RETURN TRUE;
    END IF;

    IF p_current_booking_status = 'confirmed' AND p_new_booking_status = 'cancelled' THEN
        RETURN TRUE;
    END IF;

    -- Invalid transitions
    IF p_current_booking_status = 'confirmed' AND p_new_booking_status = 'pending' THEN
        RETURN FALSE;
    END IF;

    IF p_current_booking_status = 'cancelled' AND p_new_booking_status IN ('pending', 'confirmed') THEN
        RETURN FALSE;
    END IF;

    -- Valid combinations of booking_status and payment_status
    IF p_new_booking_status = 'pending' AND p_new_payment_status NOT IN ('unpaid', 'awaiting_payment', 'failed') THEN
        RETURN FALSE;
    END IF;

    IF p_new_booking_status = 'confirmed' AND p_new_payment_status NOT IN ('paid', 'deposit_paid') THEN
        RETURN FALSE;
    END IF;

    -- Default: allow transition
    RETURN TRUE;
END;
$$ LANGUAGE plpgsql;

-- 2. CHECK constraint (already in Fix HR-03)
-- check_booking_payment_status_consistency

-- 3. Update RPC functions to use state machine
-- (See RPC Updates below)
```

**RPC Updates:**

```sql
-- In rpc_process_checkout_session_completed:
-- Add state machine validation

IF NOT public.validate_booking_status_transition(
    v_current_booking_status,
    'confirmed',
    v_current_payment_status,
    'paid'
) THEN
    RAISE EXCEPTION 'Invalid status transition: booking_status % -> confirmed, payment_status % -> paid',
        v_current_booking_status, v_current_payment_status;
END IF;
```

**Edge Function Updates:**

- ❌ Geen Edge Function updates nodig (validatie gebeurt in RPC)

**Backwards Compatibility:**

- ✅ Geen breaking changes (alleen extra validatie)
- ✅ Bestaande bookings blijven werken
- ⚠️ Invalid transitions worden nu geblokkeerd

**Test Cases:**

1. Valid transition → moet slagen
2. Invalid transition → moet falen met duidelijke error
3. Status consistency → moet worden gehandhaafd

---

## Fix HR-05: Cross-Field Validation Framework

### Wat Er Misgaat

- Inconsistente data tussen gerelateerde velden
- Geen gecentraliseerde validatie
- Validatie gebeurt op verschillende plaatsen

### Waar Het Misgaat

- **Bestand:** `migrations/20250225_rpc_create_booking_with_pilgrims.sql`
- **Regel:** 27, 88 (pilgrims_count parameter)
- **Bestand:** `supabase/functions/booking-create/index.ts`
- **Regel:** 143-157 (pilgrims_count validatie)

### Wat de Fix Precies Moet Zijn

**SQL Migratie:**

- ✅ CHECK constraints (zie Fix HR-03)
- ✅ RPC updates om automatisch te berekenen

**RPC Updates:**

```sql
-- In rpc_create_booking_with_pilgrims:
-- Calculate pilgrims_count automatically from room_selection

-- OLD:
-- p_pilgrims_count INTEGER,

-- NEW:
-- Remove p_pilgrims_count parameter, calculate from room_selection

DECLARE
    v_calculated_pilgrims_count INTEGER;
BEGIN
    -- Calculate pilgrims_count from room_selection
    SELECT COALESCE(SUM((value->>'quantity')::INTEGER), 0)
    INTO v_calculated_pilgrims_count
    FROM jsonb_array_elements(p_room_selection);

    -- Use calculated value instead of parameter
    INSERT INTO bookings (
        -- ...
        pilgrims_count,
        -- ...
    ) VALUES (
        -- ...
        v_calculated_pilgrims_count, -- Instead of p_pilgrims_count
        -- ...
    );
END;
```

**Edge Function Updates:**

```typescript
// supabase/functions/booking-create/index.ts
// Regel 143-157: Remove pilgrims_count validation (RPC will calculate)

// OLD:
const totalPilgrimsFromRooms = calculateTotalPilgrims(validated.room_selection);
if (totalPilgrimsFromRooms !== validated.pilgrims_count) {
  return new Response(/* Error */);
}

// NEW:
// Remove validation (RPC will calculate automatically)
// Keep as pre-check for user feedback, but don't block
const totalPilgrimsFromRooms = calculateTotalPilgrims(validated.room_selection);
if (totalPilgrimsFromRooms !== validated.pilgrims_count) {
  // Log warning but don't block (RPC will fix it)
  console.warn(`Pilgrims count mismatch: ${totalPilgrimsFromRooms} vs ${validated.pilgrims_count}`);
}
```

**Backwards Compatibility:**

- ⚠️ RPC signature wijzigt (p_pilgrims_count wordt optioneel of verwijderd)
- ✅ Edge Function kan worden aangepast om backwards compatible te blijven
- ✅ Bestaande bookings blijven werken

**Test Cases:**

1. pilgrims_count mismatch → RPC berekent automatisch correcte waarde
2. total_amount mismatch → CHECK constraint blokkeert
3. Cross-field validaties → werken correct

---

# Deel 3: Implementatievolgorde

## Stap 1: Data Cleanup (VOOR alle constraints)

**Doel:** Fix invalid data vóór constraint toevoeging

**Migraties:**

1. `migrations/20250225_booking_data_cleanup.sql`

**Test:**

- Run cleanup script
- Verify invalid data is fixed
- Check data consistency

**Parallel mogelijk:** ❌ Nee (moet eerst)

---

## Stap 2: CHECK Constraints (Database-level validatie)

**Doel:** Voorkom invalid data op database-level

**Migraties:**

1. `migrations/20250225_booking_check_constraints.sql`

**Test:**

- Try to insert invalid data → moet falen
- Try to insert valid data → moet slagen
- Check existing data → moet consistent zijn

**Parallel mogelijk:** ✅ Ja (kan parallel met Stap 3)

---

## Stap 3: Room Availability Locking (CRITICAL)

**Doel:** Voorkom overbooking

**Migraties:**

1. `migrations/20250225_rpc_create_booking_with_pilgrims_room_locking.sql`

**Test:**

- Twee gelijktijdige requests → slechts één moet slagen
- Overbooking → moet falen
- Count decrement → moet correct werken

**Parallel mogelijk:** ❌ Nee (moet na Stap 2, kan parallel met Stap 4)

---

## Stap 4: Status State Machine (HIGH)

**Doel:** Voorkom invalid status transitions

**Migraties:**

1. `migrations/20250225_booking_status_state_machine.sql`
2. Update alle RPC functions met state machine validatie

**Test:**

- Invalid transitions → moeten falen
- Valid transitions → moeten slagen
- Status consistency → moet worden gehandhaafd

**Parallel mogelijk:** ✅ Ja (kan parallel met Stap 3)

---

## Stap 5: Pricing Mismatch Protection (HIGH)

**Doel:** Voorkom prijs inconsistenties

**Edge Function Updates:**

1. `supabase/functions/booking-checkout/index.ts` (regel 131-144)

**Test:**

- Prijs wijziging → checkout gebruikt opgeslagen prijs
- Prijs verschil > 20% → waarschuwing wordt gelogd

**Parallel mogelijk:** ✅ Ja (kan parallel met andere stappen)

---

## Stap 6: Cross-Field Validation Framework (HIGH)

**Doel:** Voorkom data inconsistenties

**Migraties:**

1. Update `rpc_create_booking_with_pilgrims` om automatisch te berekenen

**Edge Function Updates:**

1. `supabase/functions/booking-create/index.ts` (regel 143-157)

**Test:**

- pilgrims_count mismatch → RPC berekent automatisch
- Cross-field validaties → werken correct

**Parallel mogelijk:** ✅ Ja (kan parallel met andere stappen)

---

## Implementatievolgorde Overzicht

```
Stap 1: Data Cleanup
  ↓
Stap 2: CHECK Constraints ──┐
  ↓                         │
Stap 3: Room Locking ────────┼──→ Parallel mogelijk
  ↓                         │
Stap 4: Status Machine ─────┘
  ↓
Stap 5: Pricing Protection (parallel)
  ↓
Stap 6: Cross-Field Validation (parallel)
```

---

# Deel 4: Definition of Done

## Alle Race Conditions Opgelost

- ✅ Room availability race condition → opgelost met SELECT FOR UPDATE
- ✅ Token race condition → al opgelost in Fase 2.10.5
- ✅ Booking number race condition → al opgelost in Fase 2.10.1

**Validatie:**

- Twee gelijktijdige requests voor laatste kamer → slechts één slaagt
- Count wordt correct gedecrementeerd
- Geen overbooking mogelijk

---

## Alle Prijsvalidatie Consistent

- ✅ Prijs snapshot wordt gebruikt in checkout
- ✅ Prijs wijzigingen worden gedetecteerd
- ✅ Geen discrepantie tussen booking en payment

**Validatie:**

- Prijs wijziging tussen create en checkout → checkout gebruikt opgeslagen prijs
- Prijs verschil > 20% → waarschuwing wordt gelogd
- Deposit calculation → gebruikt opgeslagen deposit_amount

---

## Alle Constraints Correct Toegevoegd

- ✅ CHECK constraints op alle relevante tabellen
- ✅ Data cleanup vóór constraint toevoeging
- ✅ Geen invalid data mogelijk

**Validatie:**

- Invalid data insert → faalt met constraint error
- Valid data insert → slaagt
- Bestaande data → is consistent

---

## Alle Status Transitions Logisch en Enforced

- ✅ State machine function geïmplementeerd
- ✅ Invalid transitions worden geblokkeerd
- ✅ Status consistency wordt gehandhaafd

**Validatie:**

- Valid transition → slaagt
- Invalid transition → faalt met duidelijke error
- Status consistency → wordt gehandhaafd

---

## Alle Cross-Field Validaties Correct

- ✅ pilgrims_count wordt automatisch berekend
- ✅ total_amount wordt automatisch berekend
- ✅ Cross-field validaties werken correct

**Validatie:**

- pilgrims_count mismatch → RPC berekent automatisch
- total_amount mismatch → CHECK constraint blokkeert
- Cross-field validaties → werken correct

---

## Geen Breaking Changes voor Bestaande Data

- ✅ Data cleanup script uitgevoerd
- ✅ Bestaande bookings blijven werken
- ✅ Geen data loss

**Validatie:**

- Bestaande bookings → kunnen worden opgehaald
- Bestaande bookings → kunnen worden geüpdatet
- Geen data corruptie

---

## Geen Linter Errors

- ✅ TypeScript code → geen linter errors
- ✅ SQL code → geen syntax errors
- ✅ Alle bestanden → correct geformatteerd

**Validatie:**

- Run linter → geen errors
- Run type check → geen errors
- Code review → alle checks slagen

---

## Geen Security Regressies

- ✅ RLS policies blijven intact
- ✅ Geen nieuwe security vulnerabilities
- ✅ Input validatie blijft correct

**Validatie:**

- Security scan → geen nieuwe vulnerabilities
- RLS policies → werken correct
- Input validatie → werkt correct

---

## Alle Tests Uitvoerbaar

- ✅ Unit tests → alle slagen
- ✅ Integration tests → alle slagen
- ✅ End-to-end tests → alle slagen

**Validatie:**

- Run test suite → alle tests slagen
- Test coverage → minimaal 80%
- Edge cases → zijn getest

---

## Checklist

- [ ] Stap 1: Data cleanup script uitgevoerd
- [ ] Stap 2: CHECK constraints toegevoegd
- [ ] Stap 3: Room availability locking geïmplementeerd
- [ ] Stap 4: Status state machine geïmplementeerd
- [ ] Stap 5: Pricing mismatch protection geïmplementeerd
- [ ] Stap 6: Cross-field validation framework geïmplementeerd
- [ ] Alle tests slagen
- [ ] Geen linter errors
- [ ] Geen security regressies
- [ ] Bestaande data blijft werken
- [ ] Documentatie bijgewerkt

---

**Einde FASE_2_11_IMPLEMENTATIEPLAN.md**
