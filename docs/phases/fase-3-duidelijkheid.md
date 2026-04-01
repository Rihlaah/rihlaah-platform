# Fase 3: Database Trigger - Wat moet je doen?

## 📋 Overzicht

**Fase 3 bestaat ALLEEN uit SQL statements** - geen code wijzigingen nodig.

**Wat jij doet**:

1. SQL scripts kopiëren uit het implementatieplan
2. SQL scripts uitvoeren in Supabase SQL Editor
3. Verificatie queries uitvoeren om te checken of het werkt

**Wat ik doe**:

- Niets in deze fase - jij voert alleen SQL uit

---

## Stap 3.1: Maak trigger functie

**Wat je moet doen**:

1. Open Supabase SQL Editor
2. Kopieer het SQL script uit `implementatieplan-automatische-pelgrim-status.md` (regel ~380-492)
3. Voer het script uit
4. Check of er geen errors zijn

**SQL Script locatie**:

- Bestand: `implementatieplan-automatische-pelgrim-status.md`
- Sectie: "Fase 3.1: Verbeterde trigger functie"
- Regel: ~380-492

**Verificatie**:

```sql
-- Check of functie bestaat
SELECT
    proname AS function_name
FROM pg_proc
WHERE proname = 'update_pilgrim_status_for_trip';
-- Verwachte: 1 row met function_name = 'update_pilgrim_status_for_trip'
```

---

## Stap 3.2: Maak trigger

**Wat je moet doen**:

1. Open Supabase SQL Editor
2. Kopieer het SQL script uit `implementatieplan-automatische-pelgrim-status.md` (regel ~514-539)
3. Voer het script uit
4. Check of er geen errors zijn

**SQL Script locatie**:

- Bestand: `implementatieplan-automatische-pelgrim-status.md`
- Sectie: "Fase 3.2: Maak trigger"
- Regel: ~514-539

**Verificatie**:

```sql
-- Check of trigger bestaat
SELECT
    trigger_name,
    event_object_table
FROM information_schema.triggers
WHERE trigger_name = 'trip_dates_changed_update_pilgrim_status';
-- Verwachte: 1 row met trigger_name en event_object_table = 'trips'
```

---

## Stap 3.3: Test trigger

**Wat je moet doen**:

1. Open Supabase SQL Editor
2. Kopieer het test script uit `implementatieplan-automatische-pelgrim-status.md` (regel ~563+)
3. Vervang `<trip_id>` met een echte trip ID uit jouw database
4. Voer het test script uit
5. Check of status updates gebeuren

**SQL Script locatie**:

- Bestand: `implementatieplan-automatische-pelgrim-status.md`
- Sectie: "Fase 3.3: Test trigger"
- Regel: ~563+

---

## Samenvatting

**Fase 3 = ALLEEN SQL**:

- ✅ Stap 3.1: SQL functie aanmaken (jij voert uit)
- ✅ Stap 3.2: SQL trigger aanmaken (jij voert uit)
- ✅ Stap 3.3: SQL test scripts (jij voert uit)

**Geen code wijzigingen** - alleen database SQL scripts uitvoeren.

**Code wijzigingen komen later**:

- Fase 4: Trip aanmaak logica (TypeScript code)
- Fase 5: Cronjob implementatie (TypeScript code)
- Fase 6: UI wijzigingen (React/TypeScript code)

---

## Hulp nodig?

Als je vragen hebt over:

- Welk SQL script je moet gebruiken → gebruik de "Verbeterde versie" (regel ~380)
- Waar je het script moet uitvoeren → Supabase SQL Editor
- Of het werkt → voer verificatie queries uit
