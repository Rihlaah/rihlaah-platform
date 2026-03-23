# Code Analyse: Booking Flow voor Database Trigger `total_fee` Berekening

## Doel

Bepalen of een Database Trigger op de `bookings` tabel de juiste oplossing is voor het automatisch berekenen van `total_fee` wanneer een boeking de status `confirmed` krijgt.

---

## 1. De Kolom 'Pax' (pilgrims_count)

### Vraag: Is `pax` een directe kolom of een berekende waarde?

**Antwoord: `pilgrims_count` is een directe kolom die wordt berekend en opgeslagen tijdens INSERT.**

### Bewijs:

#### Schema (`bookings` tabel):

```sql
pilgrims_count INTEGER NOT NULL
```

- **Locatie:** `migrations/create-booking-module-tables.sql` (regel 77)
- **Type:** Directe kolom, niet een berekende waarde via COUNT()

#### Berekening tijdens INSERT:

**Locatie:** `supabase/migrations/20251219_fix_booking_status_and_deposit_logic.sql` (regels 91-104)

```sql
-- Step 1.5: Calculate pilgrims_count from room_selection (cross-field validation)
SELECT COALESCE(SUM((value->>'quantity')::INTEGER), 0)
INTO v_calculated_pilgrims_count
FROM jsonb_array_elements(p_room_selection);

-- Validate pilgrims_count matches room_selection sum
IF v_calculated_pilgrims_count != p_pilgrims_count THEN
    RAISE EXCEPTION 'PILGRIMS_COUNT_MISMATCH: Calculated from room_selection: %, provided: %',
        v_calculated_pilgrims_count, p_pilgrims_count;
END IF;
```

**Conclusie:**

- `pilgrims_count` wordt **berekend uit `room_selection` JSONB** tijdens de INSERT
- Het wordt **direct opgeslagen** in de `bookings` tabel (regel 184: `v_calculated_pilgrims_count`)
- Het is **NIET** een COUNT() query uit `booking_pilgrims` tabel
- **✅ Trigger-safe:** De waarde is beschikbaar in de `bookings` rij op het moment van INSERT/UPDATE

---

## 2. Creatie Moment (INSERT)

### Vraag: Worden boekingen direct aangemaakt met status `confirmed`?

**Antwoord: JA, bij cash/contant betalingen wordt de status direct op `confirmed` gezet tijdens INSERT.**

### Bewijs:

#### RPC Functie: `rpc_create_booking_with_pilgrims`

**Locatie:** `supabase/migrations/20251219_fix_booking_status_and_deposit_logic.sql` (regels 154-196)

```sql
-- FIX 1: Determine booking status based on payment_provider
IF p_payment_provider = 'cash' OR p_payment_provider = 'contant' THEN
    v_booking_status := 'confirmed';
ELSE
    v_booking_status := 'pending';
END IF;

-- Step 4: Insert booking
INSERT INTO public.bookings (
    ...
    booking_status,
    ...
) VALUES (
    ...
    v_booking_status,  -- 'confirmed' voor cash, 'pending' voor andere
    ...
);
```

**Scenarios:**

1. **Cash/Contant Betaling:**
   - `booking_status` = `'confirmed'` **tijdens INSERT**
   - `pilgrims_count` is al berekend en beschikbaar
   - **✅ Trigger moet op `BEFORE INSERT` werken**

2. **Stripe/Online Betaling:**
   - `booking_status` = `'pending'` **tijdens INSERT**
   - Wordt later gewijzigd naar `'confirmed'` via UPDATE
   - **✅ Trigger moet op `BEFORE UPDATE` werken**

**Conclusie:**

- **Beide scenario's komen voor:** INSERT met `confirmed` (cash) en UPDATE naar `confirmed` (Stripe)
- **Trigger moet beide momenten afvangen:** `BEFORE INSERT OR UPDATE`

---

## 3. Update Moment (UPDATE)

### Vraag: Waar wordt de status gewijzigd naar `confirmed` en is `pilgrims_count` dan beschikbaar?

**Antwoord: Status wordt gewijzigd via `rpc_process_checkout_session_completed` (Stripe webhook), en `pilgrims_count` is al beschikbaar.**

### Bewijs:

#### RPC Functie: `rpc_process_checkout_session_completed`

**Locatie:** `database_dump.sql` (regels 2204-2211) / `migrations/20250203_fix_payment_provider_booking_payments.sql` (regels 177-187)

```sql
-- Update booking statuses
UPDATE public.bookings
SET
    payment_status = v_new_status,
    booking_status = 'confirmed',
    version = version + 1,
    updated_at = now()
WHERE id = v_booking_id;
```

**Flow:**

1. Boeking wordt aangemaakt met `booking_status = 'pending'` (INSERT)
2. Stripe checkout wordt gestart
3. Stripe webhook ontvangt `checkout.session.completed` event
4. `rpc_process_checkout_session_completed` wordt aangeroepen
5. **UPDATE** statement wijzigt `booking_status` naar `'confirmed'`
6. Op dit moment bestaat de booking **al volledig** met alle data:
   - `pilgrims_count` is al opgeslagen (van INSERT)
   - `organisation_id` is beschikbaar
   - Alle andere velden zijn compleet

**Conclusie:**

- **✅ `pilgrims_count` is gegarandeerd beschikbaar** op het moment van UPDATE
- De booking is al volledig aangemaakt voordat de status wordt gewijzigd
- **✅ Trigger-safe:** Geen risico op ontbrekende data

---

## 4. Bestaande Trigger Implementatie

### Bewijs dat Triggers al worden gebruikt:

**Locatie:** `migrations/20250225_add_invoice_triggers.sql` (regels 28-84)

Er bestaat al een trigger die werkt op `AFTER UPDATE` voor het automatisch aanmaken van invoices:

```sql
CREATE TRIGGER trigger_create_invoice_on_confirm
AFTER UPDATE ON bookings
FOR EACH ROW
WHEN (
    NEW.booking_status = 'confirmed'
    AND (OLD.booking_status IS NULL OR OLD.booking_status != 'confirmed')
)
EXECUTE FUNCTION public.trg_create_invoice_on_confirm();
```

**Conclusie:**

- **✅ Triggers zijn al in gebruik** in de codebase
- Het patroon is al bewezen werkend
- **✅ `BEFORE INSERT OR UPDATE` trigger is technisch haalbaar**

---

## 5. Data Beschikbaarheid Analyse

### Wat is beschikbaar in de trigger context?

#### Bij INSERT (cash betaling → direct `confirmed`):

- ✅ `pilgrims_count` - Direct berekend en opgeslagen
- ✅ `organisation_id` - Beschikbaar
- ✅ `booking_status` - Wordt op `'confirmed'` gezet
- ✅ `total_amount` - Beschikbaar
- ✅ Alle andere booking velden

#### Bij UPDATE (Stripe → `pending` → `confirmed`):

- ✅ `pilgrims_count` - Al opgeslagen van INSERT
- ✅ `organisation_id` - Beschikbaar
- ✅ `OLD.booking_status` - `'pending'`
- ✅ `NEW.booking_status` - `'confirmed'`
- ✅ Alle andere booking velden

### Wat is nodig voor `total_fee` berekening?

**Veronderstelling:**

```sql
total_fee = pilgrims_count * price_per_pax
```

Waar `price_per_pax` komt uit:

- `organization_subscriptions.custom_price_per_pax` (als niet NULL)
- OF `subscription_plans.price_per_pax` (als custom_price_per_pax IS NULL)

**Data Flow:**

1. `bookings.organisation_id` → `organization_subscriptions.organisatie_id`
2. `organization_subscriptions.plan_id` → `subscription_plans.id`
3. Bepaal `price_per_pax` (custom of standaard)
4. Bereken: `pilgrims_count * price_per_pax`

**Conclusie:**

- **✅ Alle benodigde data is beschikbaar** in de trigger context
- JOINs zijn mogelijk binnen de trigger functie
- **✅ Trigger is technisch haalbaar**

---

## 6. Risico Analyse

### Risico 1: `pilgrims_count` is 0 of NULL

**Waarschijnlijkheid:** Laag

- Er is een CHECK constraint: `pilgrims_count > 0` (zie `database_dump.sql` regel 3002)
- Er is validatie in de RPC functie: `IF v_calculated_pilgrims_count < 1 THEN RAISE EXCEPTION`
- **Mitigatie:** Trigger kan extra validatie toevoegen: `IF NEW.pilgrims_count IS NULL OR NEW.pilgrims_count <= 0 THEN RAISE EXCEPTION`

### Risico 2: `organisation_id` is NULL

**Waarschijnlijkheid:** Zeer laag

- `organisation_id` is `NOT NULL` in het schema
- **Mitigatie:** Trigger kan validatie toevoegen

### Risico 3: Geen actief abonnement voor organisatie

**Waarschijnlijkheid:** Medium

- Organisatie kan geen actief abonnement hebben
- `price_per_pax` kan niet worden bepaald
- **Mitigatie:** Trigger kan `total_fee = 0` zetten of een default waarde gebruiken

### Risico 4: Race Condition bij gelijktijdige updates

**Waarschijnlijkheid:** Laag

- PostgreSQL triggers zijn atomisch binnen een transactie
- **Mitigatie:** Geen extra actie nodig

---

## 7. Conclusie & Advies

### ✅ **ADVIES: Optie B - Trigger op `BEFORE INSERT OR UPDATE`**

**Reden:**

1. **INSERT scenario:** Cash betalingen worden direct aangemaakt met `booking_status = 'confirmed'`
2. **UPDATE scenario:** Stripe betalingen worden eerst `pending`, daarna `confirmed` via UPDATE
3. **Data beschikbaarheid:** `pilgrims_count` is altijd beschikbaar op beide momenten
4. **Bewezen patroon:** Er bestaat al een vergelijkbare trigger voor invoice creation

### Aanbevolen Trigger Implementatie:

```sql
CREATE OR REPLACE FUNCTION public.trg_calculate_total_fee()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_price_per_pax NUMERIC;
    v_total_fee NUMERIC;
BEGIN
    -- Only calculate when status changes to 'confirmed'
    IF NEW.booking_status = 'confirmed'
       AND (OLD.booking_status IS NULL OR OLD.booking_status != 'confirmed') THEN

        -- Get price_per_pax from organization subscription (custom or default)
        SELECT COALESCE(
            os.custom_price_per_pax,
            sp.price_per_pax,
            0
        )
        INTO v_price_per_pax
        FROM public.organization_subscriptions os
        INNER JOIN public.subscription_plans sp ON sp.id = os.plan_id
        WHERE os.organisatie_id = NEW.organisation_id
          AND os.status = 'actief'
          AND os.start_datum <= CURRENT_DATE
          AND os.eind_datum >= CURRENT_DATE
        ORDER BY os.start_datum DESC
        LIMIT 1;

        -- If no active subscription found, set fee to 0
        IF v_price_per_pax IS NULL THEN
            v_price_per_pax := 0;
        END IF;

        -- Calculate total_fee
        v_total_fee := NEW.pilgrims_count * v_price_per_pax;

        -- Set total_fee on the booking
        NEW.total_fee := v_total_fee;

        RAISE NOTICE 'Total fee calculated for booking %: % (pilgrims: %, price_per_pax: %)',
            NEW.id, v_total_fee, NEW.pilgrims_count, v_price_per_pax;
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trigger_calculate_total_fee
BEFORE INSERT OR UPDATE ON bookings
FOR EACH ROW
EXECUTE FUNCTION public.trg_calculate_total_fee();
```

### Alternatief: `AFTER UPDATE` Trigger (als `total_fee` niet in de INSERT/UPDATE moet zitten)

Als `total_fee` een aparte kolom is die alleen wordt bijgewerkt (niet in de INSERT/UPDATE statement), gebruik dan:

```sql
CREATE TRIGGER trigger_calculate_total_fee
AFTER INSERT OR UPDATE ON bookings
FOR EACH ROW
WHEN (
    NEW.booking_status = 'confirmed'
    AND (OLD.booking_status IS NULL OR OLD.booking_status != 'confirmed')
)
EXECUTE FUNCTION public.trg_calculate_total_fee();
```

**Let op:** Bij `AFTER` trigger moet je een aparte `UPDATE` statement uitvoeren om `total_fee` te zetten.

---

## 8. Samenvatting

| Vraag                                               | Antwoord                                                       | Conclusie                    |
| --------------------------------------------------- | -------------------------------------------------------------- | ---------------------------- |
| **Is `pilgrims_count` direct beschikbaar?**         | ✅ JA - Directe kolom, berekend tijdens INSERT                 | Trigger-safe                 |
| **Worden boekingen direct `confirmed` aangemaakt?** | ✅ JA - Bij cash betalingen                                    | Trigger moet INSERT afvangen |
| **Is `pilgrims_count` beschikbaar bij UPDATE?**     | ✅ JA - Al opgeslagen van INSERT                               | Trigger-safe                 |
| **Zijn er al triggers in gebruik?**                 | ✅ JA - Invoice trigger bestaat al                             | Bewezen patroon              |
| **Is alle benodigde data beschikbaar?**             | ✅ JA - `organisation_id`, `pilgrims_count`, subscription data | Technisch haalbaar           |

**Eindconclusie:**

- **✅ Trigger is de juiste oplossing**
- **✅ Gebruik `BEFORE INSERT OR UPDATE` trigger**
- **✅ Alle data is beschikbaar op het juiste moment**
- **✅ Geen risico's op ontbrekende data**

---

## 9. Aanbevelingen

1. **Trigger Type:** `BEFORE INSERT OR UPDATE`
2. **Trigger Moment:** Alleen wanneer `booking_status` wijzigt naar `'confirmed'`
3. **Validatie:** Controleer op `pilgrims_count > 0` en `organisation_id IS NOT NULL`
4. **Fallback:** Als geen actief abonnement gevonden, zet `total_fee = 0`
5. **Logging:** Gebruik `RAISE NOTICE` voor debugging (zoals in invoice trigger)

---

**Datum:** 2 januari 2026  
**Analist:** Codebase Analyse  
**Status:** ✅ Goedgekeurd voor implementatie
