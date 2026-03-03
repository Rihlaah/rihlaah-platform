# Analyse: Gebruik van `status` kolom in de `guides` tabel

## Overzicht

De kolom `status` in de `guides` tabel wordt gebruikt om de status van een begeleider bij te houden. Echter, **de applicatie gebruikt primair de `status` kolom uit de `users` tabel voor toegangscontrole**, net zoals bij pilgrims. Er is een vergelijkbare situatie als bij `pilgrims.accountstatus`.

---

## 1. Type definitie

**Bestand**: `lib/types.ts` (regel 58)

```typescript
status: 'actief' | 'inactief' | 'pending';
```

**Gebruik**: TypeScript interface definitie voor het `Guide` type. Definieert dat `status` alleen de waarden 'actief', 'inactief' of 'pending' kan hebben.

---

## 2. Database schema

**Bestand**: `guides-schema.sql` (regel 12)

```sql
status VARCHAR(20) DEFAULT 'actief' CHECK (status IN ('actief', 'inactief', 'pending'))
```

**Gebruik**: Database constraint die ervoor zorgt dat `status` alleen 'actief', 'inactief' of 'pending' kan zijn, met 'actief' als standaardwaarde.

---

## 3. Database Service - Create Functie

**Bestand**: `lib/database.ts` (regels 2632-2690, 2696-2771)

### `guideService.create()` (regel 2641)

```typescript
status: formData.status as 'actief' | 'inactief' | 'pending',
```

**Gebruik**: Bij het aanmaken van een guide wordt `status` opgeslagen in de `guides` tabel.

### `guideService.createWithUser()` (regels 2708, 2737)

```typescript
// In users tabel:
status: formData.status as 'actief' | 'inactief' | 'pending',

// In guides tabel:
status: formData.status as 'actief' | 'inactief' | 'pending',
```

**Gebruik**: Bij het aanmaken van een guide met user account wordt `status` opgeslagen in **beide** tabellen (`users` en `guides`).

**Toelichting**: Dit is anders dan bij pilgrims - bij guides wordt status in beide tabellen opgeslagen.

---

## 4. Database Service - Update Functie

**Bestand**: `lib/database.ts` (regels 2887-2938)

### `guideService.updateStatus()` (regel 2888)

```typescript
// Update status ONLY in public.users (we ignore guides.status completely)
const { data: userData, error: userUpdateError } = await supabase
  .from('users')
  .update({
    status: status,
    updated_at: new Date().toISOString(),
  })
  .eq('auth_user_id', guideData.auth_user_id);
```

**Gebruik**:

- Update **alleen** `users.status`, **NIET** `guides.status`
- Comment bevestigt dit: "Update status ONLY in public.users (we ignore guides.status completely)"
- Comment: "Get the updated guide to return (but status in guides table is ignored)"

**Toelichting**: De functie update alleen `users.status`, niet `guides.status`. Dit is een **inconsistentie** - bij create wordt status in beide tabellen gezet, bij update alleen in `users`.

---

## 5. Database Service - Update Functie (algemeen)

**Bestand**: `lib/database.ts` (regels 2793-2885)

### `guideService.update()` (regel 2816)

```typescript
status: formData.status as 'actief' | 'inactief' | 'pending',
```

**Gebruik**: Als `formData.status` wordt meegegeven, wordt `guides.status` geupdate.

**Toelichting**: Deze functie kan `guides.status` updaten, maar wordt mogelijk niet gebruikt voor status updates (daarvoor wordt `updateStatus()` gebruikt).

---

## 6. Begeleiders Overzicht Pagina

**Bestand**: `app/dashboard/organisator/begeleiders/page.tsx` (regels 64-131)

**Gebruik**:

- Query selecteert **GEEN** `status` kolom (regels 69-77)
- Alleen basis informatie wordt opgehaald: `id, voornaam, achternaam, email, mobiel, profielfoto_url, groep_id`

**Toelichting**: `status` wordt niet opgehaald of gebruikt in de overzichtspagina.

---

## 7. Begeleider Detail Pagina

**Bestand**: `app/dashboard/organisator/begeleiders/[guideId]/page.tsx` (regels 131, 1381-1383, 298-301)

**Gebruik**:

- **State initialisatie** (regel 131): `status: guideData.status` - wordt opgehaald uit database
- **Weergave** (regels 1381-1383): Toont `guideUser?.status` (uit `users` tabel), **NIET** `guide.status`
- **Status toggle** (regels 298-301): Update alleen `users.status` via `userService.updateStatus()`

**Toelichting**:

- De state bevat `guide.status`, maar de UI toont `guideUser.status` (uit `users` tabel)
- Status toggle update alleen `users.status`, niet `guides.status`
- Dit is een **inconsistentie**: state bevat `guides.status`, maar UI en updates gebruiken `users.status`

---

## 8. Guide Dashboard (voor begeleiders zelf)

**Bestand**: `app/dashboard/guide/page.tsx` (regels 200-204)

**Gebruik**:

```typescript
{
  userStatus || guide.status || '-';
}
```

**Toelichting**:

- Toont eerst `userStatus` (uit `users` tabel)
- Als fallback toont `guide.status` (uit `guides` tabel)
- Dit suggereert dat `users.status` de primaire bron is, maar `guide.status` wordt nog gebruikt als fallback

---

## 9. Admin Metrics

**Bestand**: `app/api/admin/metrics/route.ts` (regels 102-105)

**Gebruik**:

```typescript
supabaseAdmin.from('guides').select('*', { count: 'exact', head: true }).eq('status', 'actief');
```

**Toelichting**:

- Telt actieve guides op basis van `guides.status = 'actief'`
- Dit is **inconsistent** met de rest van de applicatie die `users.status` gebruikt
- Dit kan leiden tot onjuiste tellingen als `guides.status` en `users.status` niet gesynchroniseerd zijn

---

## 10. Data Ophalen Queries

**Bestand**: `app/dashboard/organisator/begeleiders/page.tsx` (regels 69-77)

**Gebruik**:

- Query selecteert **GEEN** `status` kolom
- Alleen basis informatie wordt opgehaald

**Toelichting**: `status` wordt niet opgehaald in de overzichtspagina.

---

## Conclusie

### Waar wordt `guides.status` WEL gebruikt:

1. ✅ **Type definitie** - TypeScript interface
2. ✅ **Database schema** - Constraint en standaardwaarde
3. ✅ **Database create** - Wordt opgeslagen bij aanmaken (`create()` en `createWithUser()`)
4. ✅ **Database update** - Kan worden geupdate via `update()` functie
5. ✅ **State initialisatie** - Wordt opgehaald en in state gezet (detail pagina)
6. ✅ **Admin metrics** - Telt actieve guides op basis van `guides.status = 'actief'`
7. ✅ **Fallback weergave** - Wordt gebruikt als fallback in guide dashboard

### Waar wordt `guides.status` NIET gebruikt (maar wel verwacht):

1. ❌ **Status update UI** - Update alleen `users.status`, niet `guides.status`
2. ❌ **Status weergave** - Toont `users.status`, niet `guides.status` (behalve fallback)
3. ❌ **Toegangscontrole** - Gebruikt `users.status` (correct)

### Belangrijke bevindingen:

#### 1. **Data Inconsistentie Risico**

- Bij create: `status` wordt in **beide** tabellen opgeslagen (`users` en `guides`)
- Bij update: `status` wordt **alleen** in `users` geupdate, niet in `guides`
- Dit kan leiden tot inconsistenties als `guides.status` en `users.status` niet gesynchroniseerd zijn

#### 2. **Admin Metrics Probleem**

- Admin metrics telt actieve guides op basis van `guides.status = 'actief'`
- Maar de rest van de applicatie gebruikt `users.status`
- Dit kan leiden tot onjuiste tellingen

#### 3. **Fallback Gebruik**

- Guide dashboard gebruikt `guide.status` als fallback
- Dit suggereert dat `guides.status` nog wordt gebruikt, maar niet als primaire bron

#### 4. **Vergelijking met Pilgrims**

- Bij pilgrims: `accountstatus` werd alleen in `pilgrims` tabel opgeslagen, maar niet gebruikt voor toegangscontrole
- Bij guides: `status` wordt in **beide** tabellen opgeslagen, maar alleen `users.status` wordt gebruikt voor toegangscontrole en updates
- Beide hebben hetzelfde probleem: dubbele bron van waarheid

---

## Aanbeveling

**Verwijder `status` uit `guides` tabel** omdat:

1. **Toegangscontrole gebruikt `users.status`** - Dit is de primaire bron
2. **Status updates gebruiken `users.status`** - `updateStatus()` update alleen `users.status`
3. **Data inconsistentie risico** - Twee bronnen van waarheid kunnen uit sync raken
4. **Consistente architectuur** - Alle gebruikers (admin, organisator, guide, pilgrim) gebruiken `users.status`
5. **Eenvoudiger onderhoud** - Minder code en complexiteit

**Impact:**

- Admin metrics moet worden aangepast om `users.status` te gebruiken in plaats van `guides.status`
- Guide dashboard fallback moet worden verwijderd (gebruik alleen `users.status`)
- State initialisatie moet worden aangepast (gebruik `users.status` in plaats van `guides.status`)
- Create functies moeten worden aangepast (verwijder `status` uit `guides` insert)
