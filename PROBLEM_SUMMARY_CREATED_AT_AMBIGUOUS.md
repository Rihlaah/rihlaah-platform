# Probleem Samenvatting: "column reference 'created_at' is ambiguous"

## Probleem Beschrijving

Bij het maken van een boeking via de public booking page (`app/(public)/book/[orgSlug]/[tripSlug]/page.tsx`) krijgt de gebruiker de volgende error:

```
Error: column reference "created_at" is ambiguous
Code: 42702
Details: It could refer to either a PL/pgSQL variable or a table column.
```

De error komt uit de PostgreSQL RPC functie `rpc_create_booking_with_pilgrims` die wordt aangeroepen via de Next.js API route `/api/booking/create`.

## Huidige Status

**Verificatie Resultaten:**

- ✅ `v_created_at TIMESTAMPTZ` is gedeclareerd in DECLARE sectie
- ✅ RETURNING clause gebruikt: `RETURNING id, created_at INTO v_booking_id, v_created_at`
- ✅ RETURN QUERY gebruikt: `v_created_at` (niet `created_at`)

**Maar de error blijft bestaan!**

## Wat is al geprobeerd

### 1. Eerste Fix Pogingen

- **`migrations/fix_rpc_created_at_ambiguous.sql`**: Toegevoegd `v_created_at` variabele declaratie en gebruikt in RETURN QUERY
- **`migrations/fix_created_at_direct.sql`**: Volledige functie vervanging met fix
- **`migrations/fix_created_at_simple.sql`**: Eenvoudigere versie van de fix

### 2. Verificatie Scripts

- **`migrations/verify_rpc_function_fix_v2.sql`**: Controleert of fix is toegepast
- **`migrations/debug_return_query.sql`**: Toont de RETURN QUERY sectie
- **`migrations/check_all_created_at_usage.sql`**: Controleert alle uses van created_at

**Resultaat**: Alle verificaties tonen dat de fix correct is toegepast, maar de error blijft.

### 3. Force Recreate Pogingen

- **`migrations/force_fix_created_at.sql`**:
  - DROP FUNCTION met CASCADE
  - Split RETURNING clause in twee stappen (eerst `id`, dan aparte SELECT voor `created_at`)
  - Expliciete tabel prefix gebruikt

**Resultaat**: Error blijft bestaan.

## Technische Details

### Functie Structuur

```sql
CREATE OR REPLACE FUNCTION public.rpc_create_booking_with_pilgrims(
    p_organisation_id UUID,
    p_trip_id UUID,
    p_trip_reiscode TEXT,
    p_main_booker JSONB,
    p_room_selection JSONB,
    p_pilgrims_count INTEGER,
    p_payment_method TEXT,
    p_calculated_amounts JSONB,
    p_extras_selection JSONB DEFAULT NULL
)
RETURNS TABLE (
    booking_id UUID,
    booking_number TEXT,
    created_at TIMESTAMPTZ,  -- Return type
    payment_status TEXT,
    booking_status TEXT,
    version INTEGER
)
```

### Problematische Sectie

De error komt waarschijnlijk uit de RETURNING clause:

```sql
INSERT INTO public.bookings (...)
VALUES (...)
RETURNING id, created_at INTO v_booking_id, v_created_at;
```

PostgreSQL geeft aan dat `created_at` ambigu is - het kan zowel een PL/pgSQL variabele als een tabel kolom zijn.

### Huidige Fix (in force_fix_created_at.sql)

```sql
-- Split in twee stappen:
RETURNING id INTO v_booking_id;

SELECT created_at INTO v_created_at
FROM public.bookings
WHERE id = v_booking_id;
```

## Mogelijke Oorzaken

1. **Caching**: PostgreSQL/Supabase cached de oude functie definitie
2. **Meerdere Functie Versies**: Er zijn mogelijk meerdere versies van de functie actief
3. **Trigger Probleem**: Een trigger op de `bookings` tabel gebruikt mogelijk `created_at` zonder expliciete context
4. **Return Type Conflict**: De RETURNS TABLE definitie heeft `created_at TIMESTAMPTZ` wat mogelijk conflicteert
5. **Subquery/CTE**: Er is mogelijk een subquery of CTE die `created_at` gebruikt zonder expliciete context

## Database Context

- **Database**: Supabase (PostgreSQL)
- **Functie**: `rpc_create_booking_with_pilgrims`
- **Return Type**: 6 kolommen (basis versie, geen room locking versie)
- **Tabel**: `public.bookings` heeft kolom `created_at TIMESTAMPTZ`

## Bestanden Betrokken

- `app/api/booking/create/route.ts` - Next.js API route die de RPC functie aanroept
- `app/(public)/book/[orgSlug]/[tripSlug]/TabNavigation.tsx` - Frontend component met `handleBooking` functie
- `migrations/202502_booking_number_format_update.sql` - Originele migratie met de functie
- `migrations/fix_created_at_simple.sql` - Eenvoudige fix versie
- `migrations/force_fix_created_at.sql` - Meest recente fix poging

## Wat Nog Niet Geprobeerd Is

1. Controleren of er triggers zijn op de `bookings` tabel die `created_at` gebruiken
2. Controleren of er meerdere functies met dezelfde naam maar verschillende signatures zijn
3. De functie volledig herschrijven zonder gebruik van RETURNING created_at
4. Gebruik maken van een CTE of subquery om de ambiguïteit te vermijden
5. Controleren of er een andere functie of view is die `created_at` als variabele gebruikt

## Vraag voor Gemini

Hoe kunnen we de "column reference 'created_at' is ambiguous" error oplossen in de PostgreSQL functie `rpc_create_booking_with_pilgrims` wanneer:

- De variabele `v_created_at` correct is gedeclareerd
- RETURN QUERY correct `v_created_at` gebruikt
- Maar de RETURNING clause `created_at INTO v_created_at` nog steeds ambiguïteit veroorzaakt
- Alle verificaties tonen dat de fix correct is toegepast, maar de error blijft

Wat zijn mogelijke oorzaken en oplossingen?
