# Stappenplan: Verwijderen van `status` kolom uit `guides` tabel

## Overzicht

Dit stappenplan beschrijft alle stappen die nodig zijn om de kolom `status` uit de `guides` tabel te verwijderen en de applicatie volledig te laten werken met `users.status`.

---

## Fase 0: Voorbereiding en Backup

### Stap 0.1: Database Backup

**Actie**: Maak een volledige backup van de database

- **Tool**: Supabase Dashboard → Database → Backups
- **Of**: Supabase CLI: `supabase db dump -f backup-before-remove-guides-status-YYYY-MM-DD.sql`
- **Reden**: Veiligheid bij data migratie

### Stap 0.2: Feature Branch

**Actie**: Feature branch is al aangemaakt (`feature/remove-guides-status`)

- **Status**: ✅ Branch bestaat al
- **Reden**: Isolatie van wijzigingen voor review

---

## Fase 1: Data Analyse en Migratie

### Stap 1.1: Analyseer Data Inconsistenties

**Actie**: Voer SQL query uit om inconsistenties te vinden

**Bestand**: `analyze-guides-status-inconsistencies.sql` (nieuw aanmaken)

```sql
-- Check voor inconsistenties tussen guides.status en users.status
SELECT
    g.id as guide_id,
    g.voornaam,
    g.achternaam,
    g.email,
    g.status as guide_status,
    u.id as user_id,
    u.status as user_status,
    u.auth_user_id,
    CASE
        WHEN g.status = 'actief' AND u.status != 'actief' THEN 'INCONSISTENT'
        WHEN g.status = 'inactief' AND u.status != 'inactief' THEN 'INCONSISTENT'
        WHEN g.status = 'pending' AND u.status != 'pending' THEN 'INCONSISTENT'
        ELSE 'CONSISTENT'
    END as consistency_status,
    CASE
        WHEN g.status = 'actief' AND u.status != 'actief' THEN
            'guides.status is actief maar users.status is ' || u.status
        WHEN g.status = 'inactief' AND u.status != 'inactief' THEN
            'guides.status is inactief maar users.status is ' || u.status
        WHEN g.status = 'pending' AND u.status != 'pending' THEN
            'guides.status is pending maar users.status is ' || u.status
        ELSE 'Consistent'
    END as inconsistency_description
FROM guides g
JOIN users u ON g.auth_user_id = u.auth_user_id
WHERE
    (g.status = 'actief' AND u.status != 'actief') OR
    (g.status = 'inactief' AND u.status != 'inactief') OR
    (g.status = 'pending' AND u.status != 'pending')
ORDER BY consistency_status DESC, g.voornaam, g.achternaam;

-- Overzicht statistieken
SELECT
    COUNT(*) as total_guides,
    COUNT(CASE WHEN g.status = 'actief' THEN 1 END) as guides_active_status,
    COUNT(CASE WHEN g.status = 'inactief' THEN 1 END) as guides_inactive_status,
    COUNT(CASE WHEN g.status = 'pending' THEN 1 END) as guides_pending_status,
    COUNT(CASE WHEN u.status = 'actief' THEN 1 END) as users_active_status,
    COUNT(CASE WHEN u.status = 'inactief' THEN 1 END) as users_inactive_status,
    COUNT(CASE WHEN u.status = 'pending' THEN 1 END) as users_pending_status,
    COUNT(CASE WHEN
        (g.status = 'actief' AND u.status = 'actief') OR
        (g.status = 'inactief' AND u.status = 'inactief') OR
        (g.status = 'pending' AND u.status = 'pending')
    THEN 1 END) as consistent_count,
    COUNT(CASE WHEN
        (g.status = 'actief' AND u.status != 'actief') OR
        (g.status = 'inactief' AND u.status != 'inactief') OR
        (g.status = 'pending' AND u.status != 'pending')
    THEN 1 END) as inconsistent_count
FROM guides g
JOIN users u ON g.auth_user_id = u.auth_user_id;
```

**Verwachting**:

- Als er inconsistenties zijn: noteer deze en bepaal welke waarde de juiste is (meestal `users.status`)
- Als er geen inconsistenties zijn: ga door naar stap 1.2

### Stap 1.2: Migreer Data (indien nodig)

**Actie**: Update `users.status` op basis van `guides.status` voor inconsistenties

**Bestand**: `migrate-guides-status-to-users-status.sql` (nieuw aanmaken)

```sql
-- Migreer guides.status naar users.status voor inconsistenties
-- Let op: Pas dit alleen aan als er inconsistenties zijn gevonden in stap 1.1

BEGIN;

-- Update users.status op basis van guides.status voor inconsistenties
UPDATE users u
SET
    status = CASE
        WHEN g.status = 'actief' THEN 'actief'
        WHEN g.status = 'inactief' THEN 'inactief'
        WHEN g.status = 'pending' THEN 'pending'
        ELSE u.status -- Behoud huidige waarde als guides.status onbekend is
    END,
    updated_at = now()
FROM guides g
WHERE
    u.auth_user_id = g.auth_user_id
    AND (
        (g.status = 'actief' AND u.status != 'actief') OR
        (g.status = 'inactief' AND u.status != 'inactief') OR
        (g.status = 'pending' AND u.status != 'pending')
    );

-- Verifieer de migratie
SELECT
    COUNT(*) as total_guides,
    COUNT(CASE WHEN u.status = 'actief' THEN 1 END) as active_users,
    COUNT(CASE WHEN u.status = 'inactief' THEN 1 END) as inactive_users,
    COUNT(CASE WHEN u.status = 'pending' THEN 1 END) as pending_users,
    COUNT(CASE WHEN u.status NOT IN ('actief', 'inactief', 'pending') THEN 1 END) as other_status
FROM guides g
JOIN users u ON g.auth_user_id = u.auth_user_id;

-- Als alles correct is, commit de transactie
COMMIT;
-- Als er problemen zijn, gebruik: ROLLBACK;
```

**Verificatie**:

- Controleer of alle guides nu een correcte `users.status` hebben
- Controleer of er geen data verloren is gegaan

---

## Fase 2: Code Aanpassingen

### Stap 2.1: TypeScript Types

**Bestand**: `lib/types.ts`
**Regel**: 58

**Actie**: Verwijder `status` uit `Guide` interface

```typescript
// VERWIJDER deze regel:
status: 'actief' | 'inactief' | 'pending';
```

**Verificatie**: TypeScript compileert zonder errors

---

### Stap 2.2: Database Service - Create Functie

**Bestand**: `lib/database.ts`
**Regels**: 2641, 2737

**Actie**:

1. Verwijder `status` uit `guideService.create()` insert (regel 2641)
2. Verwijder `status` uit `guideService.createWithUser()` guides insert (regel 2737)
3. Behoud `status` in `guideService.createWithUser()` users insert (regel 2708) - dit blijft!

**Voor `guideService.create()`**:

```typescript
// VERWIJDER status uit guideData object (regel 2641):
status: formData.status as 'actief' | 'inactief' | 'pending', // VERWIJDER
```

**Voor `guideService.createWithUser()`**:

```typescript
// BEHOUD status in users insert (regel 2708) - dit blijft:
status: formData.status as 'actief' | 'inactief' | 'pending', // BEHOUD

// VERWIJDER status uit guides insert (regel 2737):
status: formData.status as 'actief' | 'inactief' | 'pending', // VERWIJDER
```

**Verificatie**:

- `guideService.create()` werkt nog steeds (zonder status in guides)
- `guideService.createWithUser()` werkt nog steeds (status alleen in users)
- `users.status` wordt correct gezet

---

### Stap 2.3: Database Service - Update Functie

**Bestand**: `lib/database.ts`
**Regels**: 2816

**Actie**: Verwijder `status` uit `guideService.update()` functie

**Voor**:

```typescript
status: formData.status as 'actief' | 'inactief' | 'pending',
```

**Na**:

```typescript
// status verwijderd - gebruik users.status in plaats daarvan
// Als status moet worden geupdate, gebruik guideService.updateStatus() of userService.updateStatus()
```

**Verificatie**:

- `guideService.update()` werkt nog steeds
- Status updates gebeuren via `updateStatus()` functie (die al alleen `users.status` update)

---

### Stap 2.4: Database Service - UpdateStatus Functie

**Bestand**: `lib/database.ts`
**Regels**: 2887-2938

**Actie**: Verifieer dat `guideService.updateStatus()` alleen `users.status` update (dit is al correct!)

**Huidige implementatie**:

```typescript
// Update status ONLY in public.users (we ignore guides.status completely)
```

**Toelichting**: Deze functie is al correct - update alleen `users.status`. Geen wijzigingen nodig, alleen comment updaten om te bevestigen dat `guides.status` niet meer bestaat.

**Verificatie**: Functie werkt nog steeds (geen wijzigingen nodig)

---

### Stap 2.5: Begeleider Detail Pagina

**Bestand**: `app/dashboard/organisator/begeleiders/[guideId]/page.tsx`
**Regels**: 131, 212

**Actie**:

1. Verwijder `status: guideData.status` uit state initialisatie (regel 131)
2. Verwijder `status: guideData.status` uit editData state (regel 212)
3. Verifieer dat weergave al `guideUser.status` gebruikt (regel 1381) - dit is al correct!

**Stap 2.5.1**: Verwijder uit state initialisatie

```typescript
// VERWIJDER deze regel:
status: guideData.status,
```

**Stap 2.5.2**: Verwijder uit editData

```typescript
// VERWIJDER deze regel:
status: guideData.status,
```

**Verificatie**:

- State initialisatie werkt zonder `status`
- Edit functionaliteit werkt nog steeds
- Weergave gebruikt al `guideUser.status` (correct)

---

### Stap 2.6: Guide Dashboard (voor begeleiders zelf)

**Bestand**: `app/dashboard/guide/page.tsx`
**Regels**: 200-204

**Actie**: Verwijder fallback naar `guide.status`, gebruik alleen `userStatus`

**Voor**:

```typescript
{
  userStatus || guide.status || '-';
}
```

**Na**:

```typescript
{
  userStatus || '-';
}
```

**Toelichting**: `guide.status` bestaat niet meer, dus fallback moet worden verwijderd.

**Verificatie**:

- Dashboard werkt nog steeds
- Status wordt getoond uit `users.status`

---

### Stap 2.7: Admin Metrics

**Bestand**: `app/api/admin/metrics/route.ts`
**Regels**: 102-105

**Actie**: Wijzig query om `users.status` te gebruiken in plaats van `guides.status`

**Voor**:

```typescript
supabaseAdmin.from('guides').select('*', { count: 'exact', head: true }).eq('status', 'actief');
```

**Na**:

```typescript
// Count active guides via users table (not guides table)
supabaseAdmin
  .from('users')
  .select('*', { count: 'exact', head: true })
  .eq('role', 'guide')
  .eq('status', 'actief');
```

**Toelichting**: Telt nu actieve guides op basis van `users.status` in plaats van `guides.status`.

**Verificatie**:

- Admin metrics toont correct aantal actieve guides
- Telling is gebaseerd op `users.status`

---

### Stap 2.8: Data Ophalen Queries

**Bestand**: `app/dashboard/organisator/begeleiders/page.tsx`
**Regels**: 69-77

**Actie**: Verifieer dat query geen `status` selecteert (dit is al correct!)

**Huidige query**:

```typescript
.select(`
  id,
  voornaam,
  achternaam,
  email,
  mobiel,
  profielfoto_url,
  groep_id
`)
```

**Toelichting**: Query selecteert al geen `status` - dit is correct, geen wijzigingen nodig.

**Verificatie**: Query werkt nog steeds (geen wijzigingen nodig)

---

### Stap 2.9: SQL Queries

**Bestand**: `find-orphaned-guides.sql`
**Regels**: 24, 53, 68

**Actie**: Verwijder `g.status AS guide_status` uit queries

**Verificatie**: Query werkt nog steeds

---

## Fase 3: Testen

### Stap 3.1: Unit Tests (indien aanwezig)

**Actie**: Update tests die `guides.status` gebruiken

- Verwijder assertions voor `guides.status`
- Verifieer dat tests slagen

### Stap 3.2: Functionele Tests

#### Test 3.2.1: Guide Aanmaken

**Actie**:

1. Log in als organisator
2. Ga naar "Begeleiders" → "Nieuw"
3. Vul formulier in (met status dropdown)
4. Submit formulier
5. Verifieer:
   - Guide wordt aangemaakt
   - `users.status` is correct in database
   - Geen errors in console

#### Test 3.2.2: Guide Overzicht

**Actie**:

1. Log in als organisator
2. Ga naar "Begeleiders"
3. Verifieer:
   - Lijst wordt correct getoond
   - Geen errors in console

#### Test 3.2.3: Guide Detail Pagina

**Actie**:

1. Log in als organisator
2. Ga naar "Begeleiders" → klik op een guide
3. Verifieer:
   - Detail pagina wordt correct getoond
   - Status wordt getoond (uit `users.status`)
   - Status toggle werkt (update `users.status`)
   - Geen errors in console

#### Test 3.2.4: Status Toggle

**Actie**:

1. Log in als organisator
2. Ga naar "Begeleiders" → klik op een guide
3. Klik op "Account deactiveren" button
4. Verifieer:
   - `users.status` wordt geupdate naar 'inactief'
   - Button tekst verandert naar "Account activeren"
5. Klik op "Account activeren"
6. Verifieer:
   - `users.status` wordt geupdate naar 'actief'
   - Button tekst verandert naar "Account deactiveren"

#### Test 3.2.5: Guide Dashboard (voor begeleiders zelf)

**Actie**:

1. Log in als guide
2. Ga naar guide dashboard
3. Verifieer:
   - Status wordt getoond (uit `users.status`)
   - Geen errors in console
   - Geen fallback errors

#### Test 3.2.6: Admin Metrics

**Actie**:

1. Log in als admin
2. Ga naar admin dashboard
3. Verifieer:
   - "Begeleiders" sectie toont correct aantal actieve guides
   - Aantal komt overeen met `users.status = 'actief' AND role = 'guide'`
   - Geen errors in console

#### Test 3.2.7: Toegangscontrole

**Actie**:

1. Maak een guide aan met `users.status = 'inactief'`
2. Probeer in te loggen als deze guide
3. Verifieer:
   - Login wordt geweigerd
   - Error message wordt getoond
4. Update `users.status = 'actief'`
5. Log opnieuw in
6. Verifieer:
   - Login werkt
   - Guide kan dashboard gebruiken

### Stap 3.3: Regression Tests

**Actie**: Test alle functionaliteit die met guides te maken heeft:

- Guide aanmaken
- Guide bewerken
- Guide verwijderen
- Guide documenten uploaden
- Guide reizen toewijzen
- Guide groepen toewijzen

**Verificatie**: Alles werkt nog steeds zoals voorheen

---

## Fase 4: Database Cleanup

### Stap 4.1: Verwijder Kolom uit Database

**Actie**: Voer SQL uit om kolom te verwijderen

**Bestand**: `remove-guides-status-column.sql` (nieuw aanmaken)

```sql
-- ============================================
-- Remove status column from guides table
-- ============================================
-- WAARSCHUWING: Voer dit alleen uit na:
-- 1. Data migratie (Fase 1)
-- 2. Code aanpassingen (Fase 2)
-- 3. Grondige testen (Fase 3)

-- Stap 1: Verifieer dat de kolom bestaat
SELECT
    column_name,
    data_type,
    column_default,
    is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'guides'
  AND column_name = 'status';

-- Stap 2: Verifieer dat er geen actieve code meer status gebruikt
SELECT
    status,
    COUNT(*) as count
FROM guides
GROUP BY status
ORDER BY status;

-- Stap 3: Verwijder de kolom
ALTER TABLE public.guides
DROP COLUMN IF EXISTS status;

-- Stap 4: Verifieer dat de kolom is verwijderd
SELECT
    column_name,
    data_type,
    is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'guides'
  AND column_name = 'status';
-- Deze query moet 0 rows teruggeven

-- Stap 5: Verifieer dat de constraint automatisch is verwijderd
SELECT
    constraint_name,
    constraint_type
FROM information_schema.table_constraints
WHERE table_schema = 'public'
  AND table_name = 'guides'
  AND constraint_name LIKE '%status%';
-- Deze query moet 0 rows teruggeven (of alleen andere status constraints zoals documenten_verificatiestatus)

-- Stap 6: Verifieer dat de index automatisch is verwijderd
SELECT
    indexname,
    indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename = 'guides'
  AND indexname LIKE '%status%';
-- Deze query moet 0 rows teruggeven (of alleen andere status indexes)

-- Stap 7: Verifieer dat de tabel nog steeds werkt
SELECT
    id,
    voornaam,
    achternaam,
    email,
    auth_user_id
FROM guides
LIMIT 5;
-- Deze query moet zonder errors werken
```

**Verificatie**:

- Kolom is verwijderd uit database
- Constraint is automatisch verwijderd
- Index is automatisch verwijderd

---

## Fase 5: Code Review en Merge

### Stap 5.1: Code Review

**Actie**:

1. Review alle wijzigingen
2. Check of alle `guides.status` verwijzingen zijn verwijderd
3. Verifieer dat geen functionaliteit is gebroken

### Stap 5.2: Commit en Push

**Actie**:

```bash
git add .
git commit -m "Remove status column from guides table

- Remove status from TypeScript Guide interface
- Remove status from guide creation (guides table)
- Remove status from guide update (guides table)
- Update admin metrics to use users.status
- Remove status fallback from guide dashboard
- All status management now uses users.status exclusively"
git push origin feature/remove-guides-status
```

### Stap 5.3: Merge naar Main

**Actie**:

1. Maak Pull Request
2. Review en approve
3. Merge naar `main`
4. Verifieer dat alles werkt op `main`

### Stap 5.4: Database Migratie Uitvoeren

**Actie**:

1. Voer `remove-guides-status-column.sql` uit in Supabase SQL Editor
2. Verifieer dat kolom is verwijderd
3. Verifieer dat applicatie nog steeds werkt

---

## Fase 6: Cleanup

### Stap 6.1: Verwijder Tijdelijke Bestanden

**Actie**: Verwijder (of archiveer) tijdelijke SQL bestanden:

- `analyze-guides-status-inconsistencies.sql`
- `migrate-guides-status-to-users-status.sql`
- `remove-guides-status-column.sql`

### Stap 6.2: Documentatie Update

**Actie**: Update documentatie (indien aanwezig):

- Verwijder referenties naar `guides.status` uit documentatie
- Update API documentatie (indien aanwezig)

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
- [ ] Database service update functie aangepast
- [ ] Database service updateStatus functie geverifieerd
- [ ] Begeleider detail pagina aangepast
- [ ] Guide dashboard aangepast
- [ ] Admin metrics aangepast
- [ ] Data ophalen queries geverifieerd
- [ ] SQL queries aangepast

### Fase 3: Testen

- [ ] Unit tests aangepast (indien aanwezig)
- [ ] Guide aanmaken getest
- [ ] Guide overzicht getest
- [ ] Guide detail pagina getest
- [ ] Status toggle getest
- [ ] Guide dashboard getest
- [ ] Admin metrics getest
- [ ] Toegangscontrole getest
- [ ] Regression tests uitgevoerd

### Fase 4: Database Cleanup

- [ ] Kolom verwijderd uit database
- [ ] Constraint verwijderd (automatisch)
- [ ] Index verwijderd (automatisch)
- [ ] Verificatie uitgevoerd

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

## Belangrijke Verschillen met Pilgrims

### 1. **Create Functie**

- **Pilgrims**: `accountstatus` werd alleen in `pilgrims` tabel opgeslagen
- **Guides**: `status` wordt in **beide** tabellen opgeslagen (`users` en `guides`)
- **Actie**: Bij guides moeten we `status` verwijderen uit `guides` insert, maar behouden in `users` insert

### 2. **Admin Metrics**

- **Pilgrims**: Geen specifieke metrics die `accountstatus` gebruikten
- **Guides**: Admin metrics telt actieve guides op basis van `guides.status`
- **Actie**: Admin metrics moet worden aangepast om `users.status` te gebruiken

### 3. **Fallback Weergave**

- **Pilgrims**: Geen fallback weergave
- **Guides**: Guide dashboard gebruikt `guide.status` als fallback
- **Actie**: Fallback moet worden verwijderd

### 4. **State Initialisatie**

- **Pilgrims**: `accountstatus` werd niet gebruikt in state
- **Guides**: `status` wordt opgehaald en in state gezet
- **Actie**: State initialisatie moet worden aangepast

---

## Risico's en Mitigatie

### Risico 1: Data Verlies

**Mitigatie**:

- Volledige database backup vooraf
- Data migratie in transactie (met rollback mogelijkheid)
- Verificatie queries na migratie

### Risico 2: Admin Metrics Breaking

**Mitigatie**:

- Admin metrics query moet worden aangepast naar `users.status`
- Test grondig na wijziging

### Risico 3: Guide Dashboard Breaking

**Mitigatie**:

- Verwijder fallback naar `guide.status`
- Gebruik alleen `userStatus`

### Risico 4: State Initialisatie Breaking

**Mitigatie**:

- Verwijder `status` uit state initialisatie
- Verifieer dat alle functionaliteit nog werkt

---

## Geschatte Tijd

- **Fase 1 (Data Migratie)**: 1-2 uur
- **Fase 2 (Code Aanpassingen)**: 2-3 uur
- **Fase 3 (Testen)**: 2-3 uur
- **Fase 4 (Database Cleanup)**: 15 minuten
- **Fase 5 (Code Review en Merge)**: 1 uur
- **Fase 6 (Cleanup)**: 30 minuten

**Totaal**: ~7-10 uur

---

## Conclusie

Dit stappenplan zorgt voor een veilige en gestructureerde verwijdering van de `status` kolom uit de `guides` tabel. Door deze stappen te volgen, wordt de data consistentie behouden en wordt de applicatie vereenvoudigd zonder functionaliteit te verliezen.

De belangrijkste verschillen met pilgrims zijn:

1. Admin metrics moet worden aangepast
2. Fallback weergave moet worden verwijderd
3. State initialisatie moet worden aangepast
4. Create functie moet `status` verwijderen uit `guides` insert (maar behouden in `users` insert)
