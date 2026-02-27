# Database Setup voor Pelgrim Import Functionaliteit

## Overzicht

Voor de pelgrim import functionaliteit moet de `trip_pilgrims` junction table worden aangemaakt in Supabase.

## Benodigde SQL Scripts

### 1. create-trip-pilgrims-table.sql

**Doel**: Creëert de koppeltabel tussen trips en pilgrims

**Wat het doet**:

- Maakt `trip_pilgrims` tabel aan met relaties naar `trips` en `pilgrims`
- Configureert RLS policies voor organisator toegang
- Voegt indexes toe voor optimale performance
- Voorkomt duplicate entries met UNIQUE constraint

**Status**: ⚠️ **NOG UITVOEREN IN SUPABASE**

## Installatie Instructies

### Stap 1: Open Supabase SQL Editor

1. Ga naar je Supabase project dashboard
2. Klik op "SQL Editor" in de linker sidebar
3. Klik op "New query"

### Stap 2: Voer het script uit

1. Open `create-trip-pilgrims-table.sql`
2. Kopieer de volledige inhoud
3. Plak in de Supabase SQL Editor
4. Klik op "Run" (of druk op Ctrl/Cmd + Enter)

### Stap 3: Verificatie

Na het uitvoeren, controleer of:

```sql
-- Check of de tabel bestaat
SELECT * FROM public.trip_pilgrims LIMIT 1;

-- Check RLS policies
SELECT * FROM pg_policies WHERE tablename = 'trip_pilgrims';
```

## Volgorde van Uitvoering

Dit script kan alleen worden uitgevoerd **nadat** de volgende tabellen bestaan:

- ✅ `public.trips`
- ✅ `public.pilgrims`

## Na de Setup

### Test de Import Functionaliteit

1. Log in als organisator
2. Ga naar een reis
3. Klik op "Importeren" in de Pelgrims sectie
4. Download het template
5. Vul 1-2 test pelgrims in
6. Upload en importeer

### Verwacht Resultaat

- Pelgrims worden aangemaakt als users
- Pelgrims worden gekoppeld aan de reis
- Import resultaten worden getoond (succes/fouten)

## Rollback (indien nodig)

Als je de tabel wilt verwijderen:

```sql
-- Verwijder de tabel en alle data
DROP TABLE IF EXISTS public.trip_pilgrims CASCADE;
```

⚠️ **Let op**: Dit verwijdert ALLE koppelingen tussen trips en pilgrims!

## Troubleshooting

### Error: "relation trips does not exist"

**Oplossing**: De `trips` tabel bestaat nog niet. Voer eerst de trip creation scripts uit.

### Error: "relation pilgrims does not exist"

**Oplossing**: De `pilgrims` tabel bestaat nog niet. Voer eerst `create-pilgrims-table.sql` uit.

### Error: "permission denied"

**Oplossing**: Je hebt niet genoeg rechten. Zorg dat je als admin bent ingelogd in Supabase.

## Gerelateerde Bestanden

- `create-trip-pilgrims-table.sql` - De uit te voeren SQL
- `app/api/import/pilgrims/route.ts` - Import API endpoint
- `components/ui/PilgrimImportModal.tsx` - Import modal component
- `public/pelgrims-import-template.xlsx` - Excel template voor import

---

**Versie**: 1.0  
**Datum**: Oktober 2025
