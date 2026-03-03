# Supabase Migratie Instructies: rpc_complete_booking_with_pilgrims

## Stap 1: SQL Migratie Uitvoeren

### Optie A: Via Supabase Dashboard (Aanbevolen)

1. **Open Supabase Dashboard**
   - Ga naar je project: https://supabase.com/dashboard
   - Selecteer je project

2. **Ga naar SQL Editor**
   - Klik op "SQL Editor" in de linker sidebar
   - Klik op "New query"

3. **Kopieer en Plak de SQL**
   - Open het bestand: `migrations/20250225_rpc_complete_booking_with_pilgrims.sql`
   - Kopieer de **hele inhoud** (van `-- =====================================================` tot het einde)
   - Plak in de SQL Editor

4. **Voer de Query Uit**
   - Klik op "Run" (of druk `Cmd+Enter` / `Ctrl+Enter`)
   - Wacht tot de query succesvol is uitgevoerd
   - Je zou moeten zien: "Success. No rows returned"

### Optie B: Via Supabase CLI (Als je CLI hebt geïnstalleerd)

```bash
# Zorg dat je in de project root bent
cd /Users/anassazzouz/rihlaah-mvp

# Voer de migratie uit
supabase db push
```

## Stap 2: Verificatie

### Check of de Functie Correct is Aangemaakt

Voer deze query uit in de SQL Editor:

```sql
-- Check of de functie bestaat
SELECT
    routine_name,
    routine_type,
    data_type as return_type
FROM information_schema.routines
WHERE routine_schema = 'public'
  AND routine_name = 'rpc_complete_booking_with_pilgrims';
```

**Verwachte output:**

- `routine_name`: `rpc_complete_booking_with_pilgrims`
- `routine_type`: `FUNCTION`
- `return_type`: `TABLE`

### Check de Functie Parameters

```sql
-- Check de functie parameters
SELECT
    parameter_name,
    data_type,
    parameter_default
FROM information_schema.parameters
WHERE specific_schema = 'public'
  AND specific_name = 'rpc_complete_booking_with_pilgrims'
ORDER BY ordinal_position;
```

**Verwachte output:**

- `p_token` (TEXT)
- `p_pilgrims_data` (jsonb)
- `p_expected_version` (integer, nullable)

## Stap 3: Test de Functie (Optioneel)

### Test Query (Met Dummy Data)

⚠️ **LET OP:** Deze test query gebruikt dummy data. Pas aan naar je eigen test data.

```sql
-- Test de functie met dummy data
-- VERVANG de token en booking_id met echte waarden uit je database

SELECT * FROM public.rpc_complete_booking_with_pilgrims(
    p_token := 'test-token-123', -- VERVANG met echte token
    p_pilgrims_data := '[
        {
            "booking_pilgrim_id": "00000000-0000-0000-0000-000000000001",
            "first_name": "Test",
            "last_name": "Pelgrim",
            "birthdate": "1990-01-01",
            "gender": "man",
            "nationaliteit": "Nederlandse",
            "email": "test@example.com",
            "phone": "0612345678",
            "address": "Teststraat 1",
            "postal_code": "1234AB",
            "city": "Amsterdam",
            "paspoortnummer": "AB123456",
            "paspoort_vervaldatum": "2030-01-01",
            "visum_status": "Geldig",
            "medical_conditions": ["ADHD", "Diabetes"],
            "wheelchair_usage": false,
            "auth_user_id": null,
            "noodcontact_naam": "Test Contact",
            "noodcontact_mobiel": "0612345679",
            "noodcontact_relatie": "Partner",
            "voorkeursmethode_contact": "Email"
        }
    ]'::jsonb,
    p_expected_version := NULL
);
```

## Stap 4: Check Database Constraints

### Verifieer dat de Unique Index Bestaat

```sql
-- Check unique index op email per organisatie
SELECT
    indexname,
    indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename = 'pilgrims'
  AND indexname LIKE '%email%';
```

**Verwachte output:**

- `unique_pilgrim_email_per_org` index moet bestaan

## Stap 5: Update Edge Function Schema (Nog Te Doen)

⚠️ **BELANGRIJK:** Het `PilgrimDataSchema` in `supabase/functions/_shared/booking/booking.schemas.ts` moet worden uitgebreid met de nieuwe velden voordat de frontend deze kan versturen.

**Nieuwe velden die moeten worden toegevoegd:**

- `email` (string, optional)
- `phone` (string, optional)
- `address` (string, optional)
- `postal_code` (string, optional)
- `city` (string, optional)
- `medical_conditions` (array of strings, optional)
- `wheelchair_usage` (boolean, optional)
- `auth_user_id` (string UUID, optional)

**Locatie:** `supabase/functions/_shared/booking/booking.schemas.ts`

## Troubleshooting

### Fout: "function already exists"

- Dit is normaal als de functie al bestaat
- De `CREATE OR REPLACE FUNCTION` statement overschrijft de oude versie
- Geen actie nodig

### Fout: "column does not exist"

- Check of de kolommen `medische_aandoeningen`, `rolstoel`, en `auth_user_id` bestaan in de `pilgrims` tabel
- Als ze niet bestaan, voer eerst de tabel migratie uit

### Fout: "unique constraint violation"

- Dit betekent dat er al een pelgrim bestaat met hetzelfde email binnen dezelfde organisatie
- Dit is verwacht gedrag (idempotency)
- De functie zou moeten updaten in plaats van inserten

## Volgende Stappen

1. ✅ SQL migratie uitvoeren (Stap 1)
2. ✅ Verificatie (Stap 2)
3. ⚠️ Edge Function schema updaten (Stap 5)
4. ⚠️ Frontend aanpassen om nieuwe velden te versturen
5. ⚠️ Testen met echte data

---

**Gemaakt op:** 2025-02-25  
**Bestand:** `migrations/20250225_rpc_complete_booking_with_pilgrims.sql`
