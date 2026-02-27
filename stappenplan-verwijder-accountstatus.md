# Stappenplan: Verwijderen van `accountstatus` uit `pilgrims` tabel

## Overzicht

Dit stappenplan beschrijft alle stappen die nodig zijn om de kolom `accountstatus` uit de `pilgrims` tabel te verwijderen en de applicatie volledig te laten werken met `users.status`.

---

## Fase 0: Voorbereiding en Backup

### Stap 0.1: Database Backup

**Actie**: Maak een volledige backup van de database

- **Tool**: Supabase Dashboard → Database → Backups
- **Of**: SQL dump via Supabase CLI
- **Reden**: Veiligheid bij data migratie

### Stap 0.2: Feature Branch

**Actie**: Maak een nieuwe feature branch

```bash
git checkout -b feature/remove-accountstatus
```

**Reden**: Isolatie van wijzigingen voor review

---

## Fase 1: Data Analyse en Migratie

### Stap 1.1: Analyseer Data Inconsistenties

**Actie**: Voer SQL query uit om inconsistenties te vinden

**Bestand**: `analyze-accountstatus-inconsistencies.sql` (nieuw aanmaken)

```sql
-- Check voor inconsistenties tussen pilgrims.accountstatus en users.status
SELECT
    p.id as pilgrim_id,
    p.voornaam,
    p.achternaam,
    p.email,
    p.accountstatus as pilgrim_accountstatus,
    u.id as user_id,
    u.status as user_status,
    u.auth_user_id,
    CASE
        WHEN p.accountstatus = 'active' AND u.status != 'actief' THEN 'INCONSISTENT'
        WHEN p.accountstatus = 'inactive' AND u.status != 'inactief' THEN 'INCONSISTENT'
        WHEN p.accountstatus = 'Actief' AND u.status != 'actief' THEN 'INCONSISTENT'
        WHEN p.accountstatus = 'Inactief' AND u.status != 'inactief' THEN 'INCONSISTENT'
        ELSE 'CONSISTENT'
    END as consistency_status
FROM pilgrims p
JOIN users u ON p.auth_user_id = u.auth_user_id
WHERE
    (p.accountstatus IN ('active', 'Actief') AND u.status != 'actief') OR
    (p.accountstatus IN ('inactive', 'Inactief') AND u.status != 'inactief')
ORDER BY consistency_status DESC, p.voornaam, p.achternaam;
```

**Verwachting**:

- Als er inconsistenties zijn: noteer deze en bepaal welke waarde de juiste is
- Als er geen inconsistenties zijn: ga door naar stap 1.2

### Stap 1.2: Migreer Data (indien nodig)

**Actie**: Update `users.status` op basis van `pilgrims.accountstatus` voor inconsistenties

**Bestand**: `migrate-accountstatus-to-users-status.sql` (nieuw aanmaken)

```sql
-- Migreer accountstatus naar users.status voor inconsistenties
-- Let op: Pas dit alleen aan als er inconsistenties zijn gevonden in stap 1.1

BEGIN;

-- Update users.status op basis van pilgrims.accountstatus
UPDATE users u
SET
    status = CASE
        WHEN p.accountstatus IN ('active', 'Actief') THEN 'actief'
        WHEN p.accountstatus IN ('inactive', 'Inactief') THEN 'inactief'
        ELSE u.status -- Behoud huidige waarde als accountstatus onbekend is
    END,
    updated_at = now()
FROM pilgrims p
WHERE
    u.auth_user_id = p.auth_user_id
    AND (
        (p.accountstatus IN ('active', 'Actief') AND u.status != 'actief') OR
        (p.accountstatus IN ('inactive', 'Inactief') AND u.status != 'inactief')
    );

-- Verifieer de migratie
SELECT
    COUNT(*) as total_pilgrims,
    COUNT(CASE WHEN u.status = 'actief' THEN 1 END) as active_users,
    COUNT(CASE WHEN u.status = 'inactief' THEN 1 END) as inactive_users,
    COUNT(CASE WHEN u.status NOT IN ('actief', 'inactief') THEN 1 END) as other_status
FROM pilgrims p
JOIN users u ON p.auth_user_id = u.auth_user_id;

-- Als alles correct is, commit de transactie
COMMIT;
-- Als er problemen zijn, gebruik: ROLLBACK;
```

**Verificatie**:

- Controleer of alle pelgrims nu een correcte `users.status` hebben
- Controleer of er geen data verloren is gegaan

---

## Fase 2: Code Aanpassingen

### Stap 2.1: TypeScript Types

**Bestand**: `lib/types.ts`
**Regel**: 494

**Actie**: Verwijder `accountstatus` uit `Pilgrim` interface

```typescript
// VERWIJDER deze regel:
accountstatus: 'Actief' | 'Inactief';
```

**Verificatie**: TypeScript compileert zonder errors

---

### Stap 2.2: Database Service - Create Functie

**Bestand**: `lib/database.ts`
**Regels**: 3560-3573, 3573

**Actie**:

1. Verwijder normalisatie logica voor `accountstatus` (regels 3560-3567)
2. Verwijder `accountstatus: normalizedAccountstatus` uit insert statement (regel 3573)

**Voor**:

```typescript
// Normalize accountstatus: convert Dutch values to English lowercase
const normalizedAccountstatus = (() => {
  const status = (pilgrimData.accountstatus || 'active').toString().toLowerCase().trim();
  if (status === 'actief') return 'active';
  if (status === 'inactief') return 'inactive';
  if (status === 'active' || status === 'inactive') return status;
  return 'active'; // Default to 'active' if invalid value
})();

const { data: pilgrimRecord, error: pilgrimError } = await supabase.from('pilgrims').insert({
  ...pilgrimData,
  accountstatus: normalizedAccountstatus, // Use normalized value
  // ...
});
```

**Na**:

```typescript
const { data: pilgrimRecord, error: pilgrimError } = await supabase.from('pilgrims').insert({
  ...pilgrimData,
  // accountstatus verwijderd - gebruik users.status in plaats daarvan
  // ...
});
```

**Verificatie**:

- `pilgrimService.createWithUser()` werkt nog steeds
- `users.status` wordt correct gezet (is al 'actief' op regel 3541)

---

### Stap 2.3: Database Service - UpdateStatus Functie

**Bestand**: `lib/database.ts`
**Regels**: 3423-3442

**Actie**: Verwijder of deprecate `pilgrimService.updateStatus()`

**Optie A**: Verwijder volledig (aanbevolen)

- Verwijder de hele functie `updateStatus()` uit `pilgrimService`
- Deze functie wordt niet gebruikt in de UI

**Optie B**: Deprecate met warning

```typescript
// DEPRECATED: Use userService.updateStatus() instead
// This function updates pilgrims.accountstatus which is no longer used
async updateStatus(pilgrimId: string, status: 'Actief' | 'Inactief') {
  console.warn('pilgrimService.updateStatus() is deprecated. Use userService.updateStatus() instead.')
  // ... bestaande code behouden voor backwards compatibility
}
```

**Aanbeveling**: Optie A (volledig verwijderen) omdat de functie niet wordt gebruikt

**Verificatie**: Geen code roept deze functie aan (check met grep)

---

### Stap 2.4: Pelgrim Aanmaken Formulier

**Bestand**: `app/dashboard/organisator/pelgrims/nieuw/page.tsx`
**Regels**: 55, 192, 400-406

**Actie**:

1. Verwijder `accountstatus` uit formulier state (regel 55)
2. Verwijder `accountstatus` uit `pilgrimData` object (regel 192)
3. Verwijder dropdown voor status uit UI (regels 400-406)

**Stap 2.4.1**: Verwijder uit state

```typescript
// VERWIJDER deze regel:
accountstatus: 'Actief' as 'Actief' | 'Inactief',
```

**Stap 2.4.2**: Verwijder uit submit

```typescript
// VERWIJDER deze regel uit pilgrimData object:
accountstatus: formData.accountstatus,
```

**Stap 2.4.3**: Verwijder dropdown uit UI

```typescript
// VERWIJDER dit hele div blok (regels 397-407):
<div>
  <label className="block text-sm font-medium text-gray-700 mb-2">Status</label>
  <select
    value={formData.accountstatus}
    onChange={(e) => handleInputChange('accountstatus', e.target.value)}
    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
  >
    <option value="Actief">Actief</option>
    <option value="Inactief">Inactief</option>
  </select>
</div>
```

**Verificatie**:

- Formulier compileert zonder errors
- Pelgrim kan nog steeds worden aangemaakt
- `users.status` wordt automatisch op 'actief' gezet (via `pilgrimService.createWithUser()`)

---

### Stap 2.5: Excel Import

**Bestand**: `app/api/import/pilgrims/route.ts`
**Regels**: 103, 130, 157, 184, 211, 244, 711-717

**Actie**:

1. Verwijder `accountstatus` uit Excel template definitie (regel 103)
2. Verwijder `accountstatus` uit voorbeelddata (regels 130, 157, 184, 211)
3. Verwijder Excel kolom breedte definitie (regel 244)
4. Verwijder normalisatie logica (regels 711-717)

**Stap 2.5.1**: Verwijder uit template definitie

```typescript
// VERWIJDER deze regel:
accountstatus: 'Accountstatus',
```

**Stap 2.5.2**: Verwijder uit voorbeelddata

```typescript
// VERWIJDER accountstatus uit alle voorbeeldrijen (regels 130, 157, 184, 211):
accountstatus: 'active', // VERWIJDER
```

**Stap 2.5.3**: Verwijder kolom breedte

```typescript
// VERWIJDER deze regel:
{ wch: 12 }, // accountstatus
```

**Stap 2.5.4**: Verwijder normalisatie logica

```typescript
// VERWIJDER dit hele blok (regels 711-717):
accountstatus: (() => {
  const status = (row.accountstatus || 'active').toString().toLowerCase().trim()
  if (status === 'actief') return 'active'
  if (status === 'inactief') return 'inactive'
  if (status === 'active' || status === 'inactive') return status
  return 'active'
})(),
```

**Opmerking**: `users.status` wordt al correct gezet op 'actief' bij import (regel 647 in dezelfde file)

**Verificatie**:

- Excel template wordt gegenereerd zonder `accountstatus` kolom
- Import werkt nog steeds
- Geïmporteerde pelgrims krijgen `users.status = 'actief'`

---

### Stap 2.6: Data Ophalen Queries

**Bestand**: `app/dashboard/organisator/pelgrims/page.tsx`
**Regel**: 63

**Actie**: Verwijder `accountstatus` uit select query

```typescript
// VERWIJDER accountstatus uit de select query:
.select(`
  id,
  voornaam,
  achternaam,
  email,
  mobiel,
  profielfoto_url,
  accountstatus, // VERWIJDER deze regel
  trip_pilgrims (
    trips (
      reisnaam,
      status
    )
  )
`)
```

**Verificatie**:

- Query werkt nog steeds
- Geen TypeScript errors
- UI werkt nog steeds (accountstatus wordt toch niet gebruikt in UI)

---

### Stap 2.7: SQL Queries

**Bestand**: `find-missing-pilgrims.sql`
**Regel**: 29

**Actie**: Verwijder `accountstatus` uit query (indien aanwezig)

```sql
-- VERWIJDER deze regel:
p.accountstatus as pilgrim_status,
```

**Verificatie**: Query werkt nog steeds

---

## Fase 3: Database Cleanup

### Stap 3.1: Verwijder Kolom uit Database

**Actie**: Voer SQL uit om kolom te verwijderen

**Bestand**: `remove-accountstatus-column.sql` (nieuw aanmaken)

```sql
-- ============================================
-- Remove accountstatus column from pilgrims table
-- ============================================
-- WAARSCHUWING: Voer dit alleen uit na:
-- 1. Data migratie (Fase 1)
-- 2. Code aanpassingen (Fase 2)
-- 3. Grondige testen (Fase 4)

-- Stap 1: Verifieer dat er geen code meer accountstatus gebruikt
-- (Dit moet al gedaan zijn in Fase 2)

-- Stap 2: Verwijder de kolom
ALTER TABLE public.pilgrims
DROP COLUMN IF EXISTS accountstatus;

-- Stap 3: Verifieer dat de kolom is verwijderd
SELECT
    column_name,
    data_type,
    is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'pilgrims'
  AND column_name = 'accountstatus';
-- Deze query moet 0 rows teruggeven

-- Stap 4: Verifieer dat de constraint automatisch is verwijderd
SELECT
    constraint_name,
    constraint_type
FROM information_schema.table_constraints
WHERE table_schema = 'public'
  AND table_name = 'pilgrims'
  AND constraint_name LIKE '%accountstatus%';
-- Deze query moet 0 rows teruggeven
```

**Verificatie**:

- Kolom is verwijderd uit database
- Constraint is automatisch verwijderd (PostgreSQL doet dit automatisch)

---

## Fase 4: Testen

### Stap 4.1: Unit Tests (indien aanwezig)

**Actie**: Update tests die `accountstatus` gebruiken

- Verwijder assertions voor `accountstatus`
- Verifieer dat tests slagen

### Stap 4.2: Functionele Tests

#### Test 4.2.1: Pelgrim Aanmaken

**Actie**:

1. Log in als organisator
2. Ga naar "Pelgrims" → "Nieuw"
3. Vul formulier in (zonder status dropdown - deze moet weg zijn)
4. Submit formulier
5. Verifieer:
   - Pelgrim wordt aangemaakt
   - `users.status = 'actief'` in database
   - Geen errors in console

#### Test 4.2.2: Excel Import

**Actie**:

1. Log in als organisator
2. Ga naar "Pelgrims" → "Import"
3. Download Excel template
4. Verifieer: Template bevat GEEN `accountstatus` kolom
5. Vul template in met testdata
6. Upload en import
7. Verifieer:
   - Import werkt zonder errors
   - Geïmporteerde pelgrims hebben `users.status = 'actief'`
   - Geen errors in console

#### Test 4.2.3: Pelgrim Overzicht

**Actie**:

1. Log in als organisator
2. Ga naar "Pelgrims"
3. Verifieer:
   - Lijst wordt correct getoond
   - Geen errors in console
   - Geen TypeScript errors

#### Test 4.2.4: Pelgrim Detail Pagina

**Actie**:

1. Log in als organisator
2. Ga naar "Pelgrims" → klik op een pelgrim
3. Verifieer:
   - Detail pagina wordt correct getoond
   - "Accountstatus" label toont `users.status` (zoals voorheen)
   - Status toggle werkt (update `users.status`)
   - Geen errors in console

#### Test 4.2.5: Toegangscontrole

**Actie**:

1. Maak een pelgrim aan met `users.status = 'inactief'`
2. Log in als deze pelgrim
3. Verifieer:
   - Login wordt geweigerd (zoals verwacht)
   - Error message wordt getoond
4. Update `users.status = 'actief'`
5. Log opnieuw in
6. Verifieer:
   - Login werkt
   - Pelgrim kan dashboard gebruiken

#### Test 4.2.6: Status Update

**Actie**:

1. Log in als organisator
2. Ga naar "Pelgrims" → klik op een pelgrim
3. Klik op "Account deactiveren" button
4. Verifieer:
   - `users.status` wordt geupdate naar 'inactief'
   - Button tekst verandert naar "Account activeren"
5. Klik op "Account activeren"
6. Verifieer:
   - `users.status` wordt geupdate naar 'actief'
   - Button tekst verandert naar "Account deactiveren"

### Stap 4.3: Regression Tests

**Actie**: Test alle functionaliteit die met pelgrims te maken heeft:

- Pelgrim aanmaken
- Pelgrim bewerken
- Pelgrim verwijderen
- Pelgrim documenten uploaden
- Pelgrim notities
- Pelgrim relaties
- Kamerindeling
- Reizen koppelen

**Verificatie**: Alles werkt nog steeds zoals voorheen

---

## Fase 5: Code Review en Merge

### Stap 5.1: Code Review

**Actie**:

1. Review alle wijzigingen
2. Check of alle `accountstatus` verwijzingen zijn verwijderd
3. Verifieer dat geen functionaliteit is gebroken

### Stap 5.2: Commit en Push

**Actie**:

```bash
git add .
git commit -m "Remove accountstatus column from pilgrims table

- Remove accountstatus from TypeScript types
- Remove accountstatus from Excel import
- Remove accountstatus from pilgrim creation form
- Remove accountstatus from database queries
- Drop accountstatus column from pilgrims table
- All status management now uses users.status exclusively"
git push origin feature/remove-accountstatus
```

### Stap 5.3: Merge naar Main

**Actie**:

1. Maak Pull Request
2. Review en approve
3. Merge naar `main`
4. Verifieer dat alles werkt op `main`

### Stap 5.4: Database Migratie Uitvoeren

**Actie**:

1. Voer `remove-accountstatus-column.sql` uit in Supabase SQL Editor
2. Verifieer dat kolom is verwijderd
3. Verifieer dat applicatie nog steeds werkt

---

## Fase 6: Cleanup

### Stap 6.1: Verwijder Tijdelijke Bestanden

**Actie**: Verwijder (of archiveer) tijdelijke SQL bestanden:

- `analyze-accountstatus-inconsistencies.sql`
- `migrate-accountstatus-to-users-status.sql`
- `remove-accountstatus-column.sql`

### Stap 6.2: Documentatie Update

**Actie**: Update documentatie (indien aanwezig):

- Verwijder referenties naar `accountstatus` uit documentatie
- Update API documentatie (indien aanwezig)
- Update user guides (indien aanwezig)

---

## Checklist

Gebruik deze checklist om te verifiëren dat alle stappen zijn uitgevoerd:

### Fase 1: Data Migratie

- [ ] Database backup gemaakt
- [ ] Feature branch aangemaakt
- [ ] Data inconsistenties geanalyseerd
- [ ] Data gemigreerd (indien nodig)
- [ ] Migratie geverifieerd

### Fase 2: Code Aanpassingen

- [ ] TypeScript types aangepast
- [ ] Database service create functie aangepast
- [ ] Database service updateStatus functie verwijderd/deprecated
- [ ] Pelgrim aanmaken formulier aangepast
- [ ] Excel import aangepast
- [ ] Data ophalen queries aangepast
- [ ] SQL queries aangepast

### Fase 3: Database Cleanup

- [ ] Kolom verwijderd uit database
- [ ] Verificatie uitgevoerd

### Fase 4: Testen

- [ ] Unit tests aangepast (indien aanwezig)
- [ ] Pelgrim aanmaken getest
- [ ] Excel import getest
- [ ] Pelgrim overzicht getest
- [ ] Pelgrim detail pagina getest
- [ ] Toegangscontrole getest
- [ ] Status update getest
- [ ] Regression tests uitgevoerd

### Fase 5: Code Review en Merge

- [ ] Code review uitgevoerd
- [ ] Commits gemaakt
- [ ] Pull Request gemaakt
- [ ] Gemerged naar main
- [ ] Database migratie uitgevoerd

### Fase 6: Cleanup

- [ ] Tijdelijke bestanden verwijderd
- [ ] Documentatie geupdate

---

## Risico's en Mitigatie

### Risico 1: Data Verlies

**Mitigatie**:

- Volledige database backup vooraf
- Data migratie in transactie (met rollback mogelijkheid)
- Verificatie queries na migratie

### Risico 2: Breaking Changes

**Mitigatie**:

- Grondige code review
- Uitgebreide testen
- Staged rollout (test → staging → production)

### Risico 3: TypeScript Errors

**Mitigatie**:

- TypeScript compileert voor elke wijziging
- Alle types consistent updaten

### Risico 4: Excel Import Breaking

**Mitigatie**:

- Test Excel import grondig
- Verifieer dat template correct wordt gegenereerd
- Test met verschillende data scenarios

---

## Geschatte Tijd

- **Fase 1 (Data Migratie)**: 1-2 uur
- **Fase 2 (Code Aanpassingen)**: 2-3 uur
- **Fase 3 (Database Cleanup)**: 15 minuten
- **Fase 4 (Testen)**: 2-3 uur
- **Fase 5 (Code Review en Merge)**: 1 uur
- **Fase 6 (Cleanup)**: 30 minuten

**Totaal**: ~7-10 uur

---

## Conclusie

Dit stappenplan zorgt voor een veilige en gestructureerde verwijdering van de `accountstatus` kolom uit de `pilgrims` tabel. Door deze stappen te volgen, wordt de data consistentie behouden en wordt de applicatie vereenvoudigd zonder functionaliteit te verliezen.
