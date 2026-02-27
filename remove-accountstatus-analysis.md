# Analyse: Verwijderen van `accountstatus` uit `pilgrims` tabel

## Huidige situatie

### Waar wordt `accountstatus` WEL gebruikt:

1. ✅ **Excel import** - Kolom in import template, normalisatie logica
2. ✅ **Pelgrim aanmaken** - Formulierveld voor het instellen van accountstatus
3. ✅ **Database opslag** - Wordt opgeslagen maar niet gebruikt voor toegangscontrole
4. ✅ **Data ophalen** - Wordt opgehaald in queries maar niet gebruikt in UI

### Waar wordt `accountstatus` NIET gebruikt (maar wel verwacht):

1. ❌ **Toegangscontrole** - Gebruikt `users.status`
2. ❌ **Status weergave** - Toont `users.status`
3. ❌ **Status update UI** - Update `users.status`

---

## Argumenten VOOR verwijderen

### 1. **Single Source of Truth**

- **Voordeel**: Elimineert data inconsistentie tussen `pilgrims.accountstatus` en `users.status`
- **Impact**: Geen risico meer dat deze twee waarden uit sync raken
- **Belang**: Hoog - voorkomt bugs en verwarring

### 2. **Eenvoudiger data model**

- **Voordeel**: Minder kolommen = minder complexiteit
- **Impact**: Makkelijker te begrijpen voor developers
- **Belang**: Medium - verbetert onderhoudbaarheid

### 3. **Minder onderhoud**

- **Voordeel**: Geen synchronisatie logica nodig tussen twee kolommen
- **Impact**: Minder code om te onderhouden
- **Belang**: Medium - vermindert technische schuld

### 4. **Consistente architectuur**

- **Voordeel**: Alle gebruikers (admin, organisator, guide, pilgrim) gebruiken `users.status`
- **Impact**: Uniforme aanpak voor alle rollen
- **Belang**: Hoog - betere architectuur

### 5. **Geen verlies van functionaliteit**

- **Voordeel**: `accountstatus` wordt niet gebruikt voor kritieke functionaliteit
- **Impact**: Geen impact op toegangscontrole of weergave
- **Belang**: Hoog - veilig om te verwijderen

---

## Argumenten TEGEN verwijderen

### 1. **Excel import functionaliteit**

- **Nadeel**: Excel import moet worden aangepast
- **Impact**:
  - Kolom 'Accountstatus' verwijderen uit Excel template
  - Normalisatie logica verwijderen
  - Bij import: `users.status` moet worden gezet op basis van andere logica of standaardwaarde
- **Belang**: Medium - vereist aanpassing maar is haalbaar

### 2. **Pelgrim aanmaken formulier**

- **Nadeel**: Formulierveld moet worden verwijderen of aangepast
- **Impact**:
  - Dropdown 'Status' verwijderen uit formulier
  - Bij aanmaken: `users.status` moet worden gezet (standaard 'actief' of via andere logica)
- **Belang**: Medium - vereist aanpassing maar is haalbaar

### 3. **Data migratie**

- **Nadeel**: Bestaande data in `accountstatus` moet worden gemigreerd
- **Impact**:
  - Check of er verschillen zijn tussen `pilgrims.accountstatus` en `users.status`
  - Als er verschillen zijn: welke waarde is de juiste?
  - Migratie script nodig om `users.status` te updaten op basis van `pilgrims.accountstatus` (als nodig)
- **Belang**: Hoog - moet zorgvuldig gebeuren

### 4. **Mogelijke toekomstige use cases**

- **Nadeel**: Misschien is `accountstatus` bedoeld voor toekomstige functionaliteit
- **Impact**: Onbekend - maar lijkt onwaarschijnlijk gezien huidige implementatie
- **Belang**: Laag - speculatief

### 5. **Backwards compatibility**

- **Nadeel**: Bestaande code die `accountstatus` verwacht kan breken
- **Impact**:
  - TypeScript types moeten worden aangepast
  - Database queries moeten worden aangepast
  - API responses kunnen veranderen
- **Belang**: Medium - vereist grondige testen

---

## Wat moet er gebeuren bij verwijderen?

### 1. **Database wijzigingen**

```sql
-- Stap 1: Check data inconsistenties
SELECT
    p.id,
    p.accountstatus as pilgrim_accountstatus,
    u.status as user_status,
    u.id as user_id
FROM pilgrims p
JOIN users u ON p.auth_user_id = u.auth_user_id
WHERE
    (p.accountstatus = 'active' AND u.status != 'actief') OR
    (p.accountstatus = 'inactive' AND u.status != 'inactief');

-- Stap 2: Migreer data (als nodig)
-- Update users.status op basis van pilgrims.accountstatus voor inconsistenties

-- Stap 3: Verwijder kolom
ALTER TABLE pilgrims DROP COLUMN accountstatus;
```

### 2. **Code wijzigingen**

#### TypeScript types (`lib/types.ts`)

- Verwijder `accountstatus: 'Actief' | 'Inactief'` uit `Pilgrim` interface

#### Excel import (`app/api/import/pilgrims/route.ts`)

- Verwijder `accountstatus: 'Accountstatus'` uit template definitie
- Verwijder `accountstatus` uit voorbeelddata
- Verwijder normalisatie logica (regels 711-717)
- Bij import: zet `users.status` op 'actief' (standaard) of bepaal via andere logica

#### Pelgrim aanmaken (`app/dashboard/organisator/pelgrims/nieuw/page.tsx`)

- Verwijder `accountstatus` uit formulier state (regel 55)
- Verwijder `accountstatus` uit formulier submit (regel 192)
- Verwijder dropdown voor status (regels 400-406)
- Bij aanmaken: zet `users.status` op 'actief' (standaard) of via andere logica

#### Database service (`lib/database.ts`)

- Verwijder `accountstatus` normalisatie logica uit `pilgrimService.create()` (regels 3560-3573)
- Verwijder of deprecate `pilgrimService.updateStatus()` (regels 3423-3442) - wordt toch niet gebruikt
- Verwijder `accountstatus` uit insert statements

#### Data ophalen (`app/dashboard/organisator/pelgrims/page.tsx`)

- Verwijder `accountstatus` uit select query (regel 63)

#### SQL queries (`find-missing-pilgrims.sql`)

- Verwijder `p.accountstatus as pilgrim_status` uit query

### 3. **Nieuwe logica nodig**

#### Bij pelgrim aanmaken:

- **Optie A**: Standaard `users.status = 'actief'` (eenvoudigst)
- **Optie B**: Organisator kan status instellen via `users.status` (vereist aanpassing UI)

#### Bij Excel import:

- **Optie A**: Standaard `users.status = 'actief'` voor alle geïmporteerde pelgrims
- **Optie B**: Kolom in Excel voor `users.status` (vereist aanpassing template)

---

## Aanbeveling

### ✅ **JA, verwijder `accountstatus` uit `pilgrims` tabel**

**Redenen:**

1. **Geen functionele waarde**: `accountstatus` wordt niet gebruikt voor toegangscontrole of weergave
2. **Data inconsistentie risico**: Twee bronnen van waarheid kunnen uit sync raken
3. **Consistente architectuur**: Alle gebruikers gebruiken `users.status`
4. **Eenvoudiger onderhoud**: Minder code en complexiteit

**Implementatie strategie:**

1. **Fase 1: Data migratie**
   - Check op inconsistenties tussen `pilgrims.accountstatus` en `users.status`
   - Migreer `users.status` op basis van `pilgrims.accountstatus` (als nodig)
   - Verifieer dat alle pelgrims een correcte `users.status` hebben

2. **Fase 2: Code aanpassingen**
   - Verwijder `accountstatus` uit TypeScript types
   - Verwijder `accountstatus` uit Excel import
   - Verwijder `accountstatus` uit pelgrim aanmaken formulier
   - Verwijder `accountstatus` uit database queries
   - Update logica: bij aanmaken/import altijd `users.status = 'actief'` (of via andere logica)

3. **Fase 3: Database cleanup**
   - Verwijder kolom `accountstatus` uit `pilgrims` tabel
   - Verwijder constraint (automatisch bij DROP COLUMN)

4. **Fase 4: Testen**
   - Test pelgrim aanmaken
   - Test Excel import
   - Test toegangscontrole (moet werken met `users.status`)
   - Test status update (moet werken met `users.status`)

---

## Alternatief: Synchronisatie behouden

Als je `accountstatus` wilt behouden (bijvoorbeeld voor historische data of toekomstige use cases), dan moet je:

1. **Synchronisatie logica toevoegen**
   - Bij update van `users.status`: update ook `pilgrims.accountstatus`
   - Bij update van `pilgrims.accountstatus`: update ook `users.status`
   - Database trigger of applicatie logica

2. **Risico's**
   - Complexiteit neemt toe
   - Meer code om te onderhouden
   - Risico op race conditions
   - Risico op inconsistenties bij errors

**Aanbeveling**: Dit is **niet aan te raden** omdat het de complexiteit verhoogt zonder functionele waarde toe te voegen.

---

## Conclusie

**Verwijder `accountstatus` uit `pilgrims` tabel** omdat:

- Het wordt niet gebruikt voor kritieke functionaliteit
- Het veroorzaakt data inconsistentie risico's
- Het verhoogt de complexiteit zonder toegevoegde waarde
- De applicatie al volledig werkt met `users.status`

De implementatie is **haalbaar** en vereist:

- Data migratie (eenmalig)
- Code aanpassingen (beperkt aantal bestanden)
- Database cleanup (eenvoudig)
- Grondige testen (belangrijk)
