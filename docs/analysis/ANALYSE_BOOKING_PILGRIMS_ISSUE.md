# Analyse: booking_pilgrims worden niet aangemaakt

## Probleem

Bij het aanmaken van een boeking worden `booking_pilgrims` records niet automatisch aangemaakt, ondanks dat de RPC functie `rpc_create_booking_with_pilgrims` dit zou moeten doen.

## Mogelijke Oorzaken

### 1. ✅ OPGELOST: Parametervolgorde Mismatch

- **Status:** GEFIXED
- **Probleem:** `p_payment_provider` werd op verkeerde positie doorgegeven
- **Oplossing:** Parameter volgorde aangepast in `app/api/booking/create/route.ts`

### 2. ⚠️ MOGELIJK: RPC Functie Migratie Niet Uitgevoerd

- **Probleem:** De migratie `202502_add_payment_provider_to_rpc.sql` is mogelijk niet uitgevoerd in de database
- **Impact:** De database heeft nog de oude versie van de functie (zonder `p_payment_provider` parameter)
- **Check:** Run `debug-booking-pilgrims-issue.sql` Step 1 om de functie signature te verifiëren

### 3. ⚠️ MOGELIJK: Exception Wordt Stil Opgevangen

- **Probleem:** De RPC functie heeft `EXCEPTION WHEN OTHERS THEN RAISE;` wat betekent dat errors worden doorgegeven
- **Maar:** Als de INSERT faalt, wordt de error mogelijk niet correct doorgegeven aan de API route
- **Check:** Kijk naar de console logs in de Next.js API route voor RPC errors

### 4. ⚠️ MOGELIJK: Lege Array (Geen Pilgrims Toegevoegd)

- **Probleem:** Als `v_pilgrims_to_create` leeg is, wordt er niets geïnserteerd
- **Scenario:**
  - Als `p_main_booker` leeg is of NULL
  - Als `p_room_selection` leeg is
  - Als `v_persons_for_room` 0 of negatief is
- **Check:** Verifieer dat `p_main_booker` en `p_room_selection` correct worden doorgegeven

### 5. ⚠️ MOGELIJK: Constraint Violation

- **Probleem:** De INSERT kan falen door constraint violations:
  - `first_name` of `last_name` zijn NULL (NOT NULL constraint)
  - `type` is niet 'main' of 'additional' (CHECK constraint)
- **Check:** Verifieer dat alle required fields correct worden doorgegeven

### 6. ⚠️ MOGELIJK: Transaction Rollback

- **Probleem:** Als er een error optreedt na de booking INSERT maar voor de booking_pilgrims INSERT, wordt alles gerollbackt
- **Maar:** Als de booking WEL wordt aangemaakt, dan is dit niet het probleem
- **Check:** Verifieer of bookings WEL worden aangemaakt (dan is dit niet het probleem)

### 7. ⚠️ MOGELIJK: Verkeerde Functie Versie Actief

- **Probleem:** Er zijn meerdere versies van de RPC functie in verschillende migraties:
  - `20250225_rpc_create_booking_with_pilgrims.sql` (oude versie, 9 parameters)
  - `202502_add_payment_provider_to_rpc.sql` (nieuwe versie, 10 parameters)
- **Impact:** Als de oude versie actief is, accepteert deze geen `p_payment_provider` parameter
- **Check:** Run `debug-booking-pilgrims-issue.sql` Step 1 om te zien welke versie actief is

## Debug Stappen

### Stap 1: Verifieer RPC Functie Signature

```sql
-- Run: debug-booking-pilgrims-issue.sql Step 1
-- Check of de functie 10 parameters heeft (inclusief p_payment_provider)
```

### Stap 2: Check Recent Bookings

```sql
-- Run: debug-booking-pilgrims-issue.sql Step 2 & 4
-- Check of bookings worden aangemaakt maar zonder booking_pilgrims
```

### Stap 3: Check Console Logs

- Open Next.js console logs
- Zoek naar `[booking/create] RPC error:` messages
- Check of er errors zijn die niet worden getoond

### Stap 4: Test RPC Functie Direct

```sql
-- Test de functie direct met dummy data
SELECT * FROM rpc_create_booking_with_pilgrims(
    'your-org-id'::UUID,
    'your-trip-id'::UUID,
    'TEST-CODE',
    '{"first_name": "Test", "last_name": "User", "email": "test@example.com", "gender": "man"}'::JSONB,
    '[{"quantity": 1, "room_type": "2-persoons", "room_type_label": "2-persoons"}]'::JSONB,
    1,
    'full',
    '{"total_amount": 1000, "rooms_amount": 1000, "extras_amount": 0}'::JSONB,
    NULL::JSONB,
    'ideal'::TEXT
);

-- Check daarna of booking_pilgrims zijn aangemaakt
SELECT * FROM booking_pilgrims WHERE booking_id = (SELECT id FROM bookings ORDER BY created_at DESC LIMIT 1);
```

### Stap 5: Check Exception Handling

- De functie heeft `EXCEPTION WHEN OTHERS THEN RAISE;`
- Dit betekent dat errors worden doorgegeven
- Maar check of de error message duidelijk is

## Meest Waarschijnlijke Oorzaak

**Hypothese:** De migratie `202502_add_payment_provider_to_rpc.sql` is niet uitgevoerd, waardoor de database nog de oude versie van de functie heeft (9 parameters). Wanneer de API route 10 parameters doorgeeft (inclusief `p_payment_provider`), faalt de functie call of wordt de laatste parameter genegeerd, waardoor de functie mogelijk niet correct wordt uitgevoerd.

## Oplossing

1. **Verifieer migratie status:** Check of `202502_add_payment_provider_to_rpc.sql` is uitgevoerd
2. **Run migratie indien nodig:** Voer de migratie uit in Supabase SQL Editor
3. **Verifieer functie signature:** Gebruik `debug-booking-pilgrims-issue.sql` Step 1
4. **Test opnieuw:** Maak een nieuwe boeking en check of booking_pilgrims worden aangemaakt
