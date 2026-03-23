# Analyse: Gebruik van `accountstatus` in de `pilgrims` tabel

## Overzicht

De kolom `accountstatus` in de `pilgrims` tabel wordt gebruikt om de accountstatus van een pelgrim bij te houden. Er is echter een belangrijke opmerking: **de applicatie gebruikt primair de `status` kolom uit de `users` tabel voor toegangscontrole**, niet `accountstatus` uit de `pilgrims` tabel.

---

## 1. Type definitie

**Bestand**: `lib/types.ts` (regel 494)

```typescript
accountstatus: 'Actief' | 'Inactief';
```

**Gebruik**: TypeScript interface definitie voor het `Pilgrim` type. Definieert dat `accountstatus` alleen de waarden 'Actief' of 'Inactief' kan hebben.

---

## 2. Database schema

**Bestand**: `create-pilgrims-table.sql` (regel 44)

```sql
accountstatus TEXT NOT NULL DEFAULT 'Actief' CHECK (accountstatus IN ('Actief', 'Inactief'))
```

**Gebruik**: Database constraint die ervoor zorgt dat `accountstatus` alleen 'Actief' of 'Inactief' kan zijn, met 'Actief' als standaardwaarde.

---

## 3. Data ophalen (overzichtspagina)

**Bestand**: `app/dashboard/organisator/pelgrims/page.tsx` (regel 63)

```typescript
accountstatus,
```

**Gebruik**: De kolom wordt opgehaald bij het fetchen van pelgrims voor de overzichtspagina, maar wordt **niet gebruikt voor filtering of weergave** in de UI. Het wordt alleen opgehaald als onderdeel van de pelgrim data.

---

## 4. Data importeren (Excel import)

**Bestand**: `app/api/import/pilgrims/route.ts` (regels 103, 130, 157, 184, 211, 711-717, 244)
**Gebruik**:

- **Template definitie** (regel 103): `accountstatus: 'Accountstatus'` - kolomnaam in Excel template
- **Voorbeelddata** (regels 130, 157, 184, 211): Standaardwaarde 'active' in voorbeeldrijen
- **Normalisatie logica** (regels 711-717): Converteert Nederlandse waarden ('Actief'/'Inactief') naar Engelse lowercase waarden ('active'/'inactive') voor opslag in database
- **Excel kolom breedte** (regel 244): `{ wch: 12 }` - breedte van de kolom in het Excel bestand

**Toelichting**: Bij het importeren van pelgrims via Excel wordt `accountstatus` genormaliseerd:

- 'Actief' → 'active'
- 'Inactief' → 'inactive'
- 'active' of 'inactive' → blijft zoals het is
- Anders → standaard 'active'

---

## 5. Pelgrim aanmaken

**Bestand**: `app/dashboard/organisator/pelgrims/nieuw/page.tsx` (regels 55, 192, 400-406)
**Gebruik**:

- **Initialisatie** (regel 55): Standaardwaarde 'Actief' bij het aanmaken van een nieuwe pelgrim
- **Formulier submit** (regel 192): `accountstatus` wordt meegestuurd bij het aanmaken
- **Formulier UI** (regels 400-406): Dropdown met opties 'Actief' en 'Inactief' voor het selecteren van de accountstatus

**Toelichting**: Bij het handmatig aanmaken van een pelgrim kan de organisator de accountstatus instellen via een dropdown.

---

## 6. Database insert/update

**Bestand**: `lib/database.ts` (regels 3429, 3560-3573)
**Gebruik**:

- **Update functie** (regel 3429): `pilgrimService.updateStatus()` update `accountstatus` in de `pilgrims` tabel
- **Create functie** (regels 3560-3573): Normaliseert `accountstatus` waarden (Nederlands → Engels lowercase) voordat het wordt opgeslagen

**Toelichting**:

- Bij het aanmaken wordt `accountstatus` genormaliseerd naar lowercase Engelse waarden ('active'/'inactive')
- Er bestaat een `pilgrimService.updateStatus()` functie die `accountstatus` kan updaten, maar deze wordt **niet gebruikt** in de UI

---

## 7. Weergave (detailpagina) - **BELANGRIJK: NIET GEBRUIKT**

**Bestand**: `app/dashboard/organisator/pelgrims/[id]/page.tsx` (regel 1624-1627)
**Gebruik**:

```typescript
<p className="text-sm font-medium text-gray-700 mb-1">Accountstatus</p>
<span className={...}>
  {getStatusDisplayText(pilgrimUser?.status)}
</span>
```

**Toelichting**:

- De label zegt "Accountstatus", maar de **werkelijke waarde komt uit `pilgrimUser.status`** (uit de `users` tabel), **NIET uit `pilgrim.accountstatus`**
- Dit is een **inconsistentie**: de label suggereert dat het `accountstatus` uit `pilgrims` toont, maar het toont eigenlijk `status` uit `users`

---

## 8. Status update (detailpagina) - **BELANGRIJK: NIET GEBRUIKT**

**Bestand**: `app/dashboard/organisator/pelgrims/[id]/page.tsx` (regels 272-292)
**Gebruik**:

```typescript
const handleStatusToggle = async () => {
  // Update status in public.users table (not in pilgrims table)
  const updatedUser = await userService.updateStatus(pilgrimUser.id, newStatus);
};
```

**Toelichting**:

- De functie update **`status` in de `users` tabel**, niet `accountstatus` in de `pilgrims` tabel
- De comment in de code bevestigt dit: "Update status in public.users table (not in pilgrims table)"

---

## 9. Toegangscontrole - **BELANGRIJK: NIET GEBRUIKT**

**Bestanden**:

- `app/(auth)/login/page.tsx` (regels 67-73)
- `app/dashboard/page.tsx` (regels 51-57)

**Gebruik**:

- Bij login wordt gecheckt op `dbUser.status` (uit `users` tabel), **NIET** op `pilgrim.accountstatus`
- Bij dashboard routing wordt gecheckt op `dbUser.status !== 'actief'`, **NIET** op `pilgrim.accountstatus`

**Toelichting**:

- De toegangscontrole gebruikt de `status` kolom uit de `users` tabel
- `accountstatus` uit de `pilgrims` tabel wordt **niet gebruikt** voor toegangscontrole

---

## Conclusie

### Waar wordt `accountstatus` WEL gebruikt:

1. ✅ **Type definitie** - TypeScript interface
2. ✅ **Database schema** - Constraint en standaardwaarde
3. ✅ **Data ophalen** - Wordt opgehaald bij pelgrim queries (maar niet gebruikt)
4. ✅ **Excel import** - Normalisatie en opslag bij import
5. ✅ **Pelgrim aanmaken** - Formulierveld voor het instellen van accountstatus
6. ✅ **Database functies** - `pilgrimService.updateStatus()` kan het updaten

### Waar wordt `accountstatus` NIET gebruikt (maar wel verwacht):

1. ❌ **Toegangscontrole** - Gebruikt `users.status` in plaats van `pilgrims.accountstatus`
2. ❌ **Status weergave** - Toont `users.status` in plaats van `pilgrims.accountstatus`
3. ❌ **Status update UI** - Update `users.status` in plaats van `pilgrims.accountstatus`

### Belangrijke bevinding:

Er is een **data inconsistentie** tussen:

- `pilgrims.accountstatus` (waarden: 'active'/'inactive' in DB, 'Actief'/'Inactief' in UI)
- `users.status` (waarden: 'actief'/'inactief'/'pending')

De applicatie gebruikt primair `users.status` voor toegangscontrole en weergave, terwijl `pilgrims.accountstatus` voornamelijk wordt gebruikt voor data opslag en import. Dit kan leiden tot inconsistenties als deze twee waarden niet gesynchroniseerd worden.
