# Analyse: Verwijderen en Toevoegen van Pelgrims aan Kamers

## Overzicht

Dit document analyseert wat er gebeurt wanneer een gebruiker op de **prullenbak** (verwijderen) of **plus** (toevoegen) knop klikt op de pagina `/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/bewerken`.

**Probleem:** De acties duren erg lang voordat er visuele feedback is.

---

## 1. Verwijderen van Pelgrim uit Kamer

### 1.1 Entry Point

**Bestand:** `app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/bewerken/page.tsx`

**Handler:** `handleRemovePilgrim` (regel 337-376)

**Trigger:** Klik op prullenbak icoon bij een pelgrim in de geselecteerde kamer (regel 644-651)

```tsx
<button
  onClick={() => handleRemovePilgrim(assignment.id, assignment.pilgrim_id)}
  disabled={saving}
  className="rounded p-1 text-red-500 transition-colors hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
  title="Pelgrim uit kamer verwijderen"
>
  <img src="/Trash_icon.png" alt="Verwijderen" className="h-5 w-5" />
</button>
```

### 1.2 Flow: handleRemovePilgrim

**Stap 1: Validatie** (regel 338-341)

- Check of trip gearchiveerd is
- Early return als trip gearchiveerd is

**Stap 2: State Update** (regel 344)

```typescript
setSaving(true); // Disabled state voor buttons
```

**Stap 3: Verwijder Pelgrim** (regel 351)

```typescript
await roomAssignmentService.removePilgrimWithReason(assignmentId, reason);
```

**Stap 4: Herlaad Data** (regel 354)

```typescript
await loadRoomData();
```

**Stap 5: Event Dispatch** (regel 357-359)

```typescript
window.dispatchEvent(new CustomEvent('roomDataChanged'));
```

**Stap 6: Update Selected Room** (regel 362-368)

```typescript
const updatedRooms = await roomAvailabilityService.getByAccommodationId(accommodationId);
const updatedSelectedRoom = updatedRooms.find((room) => room.id === selectedRoom.id);
if (updatedSelectedRoom) {
  setSelectedRoom(updatedSelectedRoom);
}
```

**Stap 7: State Reset** (regel 374)

```typescript
setSaving(false);
```

### 1.3 Flow: removePilgrimWithReason

**Bestand:** `lib/database.ts` (regel 7171-7229)

**Stap 1: Haal Assignment Op** (regel 7175-7184)

```typescript
const { data: assignment, error: fetchError } = await supabase
  .from('room_assignments')
  .select(
    `
    pilgrim_id,
    room_availability:room_availability_id (
      accommodation_id
    )
  `,
  )
  .eq('id', assignmentId)
  .single();
```

**Database Query:** SELECT met JOIN naar `room_availability` tabel

**Stap 2: Check Trip Archived** (regel 7190-7194)

```typescript
const accommodationId = (assignment.room_availability as any)?.accommodation_id;
if (accommodationId) {
  await checkTripArchivedViaAccommodation(accommodationId);
}
```

**Stap 3: checkTripArchivedViaAccommodation** (regel 6801-6818)

```typescript
// Query 1: Haal accommodation op
const { data: accommodation } = await supabase
  .from('trip_accommodations')
  .select('trip_id')
  .eq('id', accommodationId)
  .single();

// Query 2: Check trip status
const isArchived = await tripService.isArchived(accommodation.trip_id);
```

**Stap 4: tripService.isArchived** (regel 4547-4561)

```typescript
const { data, error } = await supabase.from('trips').select('status').eq('id', tripId).single();
```

**Database Query:** SELECT status van trip

**Stap 5: Verwijder Assignment** (regel 7196-7204)

```typescript
const { error } = await supabase.from('room_assignments').delete().eq('id', assignmentId);
```

**Database Query:** DELETE assignment

**Stap 6: Sla Reden Op** (regel 7208-7216)

```typescript
await unassignedPilgrimReasonsService.create({
  pilgrim_id: assignment.pilgrim_id,
  accommodation_id: roomAvailability.accommodation_id,
  reason,
});
```

**Stap 7: unassignedPilgrimReasonsService.create** (regel 6958-6972)

```typescript
const { data: result, error } = await supabase
  .from('unassigned_pilgrim_reasons')
  .insert([data])
  .select()
  .single();
```

**Database Query:** INSERT reden

**Stap 8: SessionStorage Update** (regel 7218-7228)

```typescript
const removalLog = JSON.parse(sessionStorage.getItem('roomRemovalLog') || '[]')
removalLog.push({...})
sessionStorage.setItem('roomRemovalLog', JSON.stringify(removalLog))
```

**Client-side:** SessionStorage update (synchron)

### 1.4 Flow: loadRoomData

**Bestand:** `app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/bewerken/page.tsx` (regel 94-128)

**Stap 1: Haal Kamers Op** (regel 100)

```typescript
const rooms = await roomAvailabilityService.getByAccommodationId(accommodationId);
```

**Stap 2: roomAvailabilityService.getByAccommodationId** (regel 6839-6871)

```typescript
const { data, error } = await supabase
  .from('room_availability')
  .select(
    `
    *,
    assignments:room_assignments(
      id,
      pilgrim_id,
      assigned_at,
      assigned_by,
      pilgrim:pilgrims(
        id,
        voornaam,
        achternaam,
        email,
        mobiel,
        profielfoto_url
      )
    )
  `,
  )
  .eq('accommodation_id', accommodationId)
  .order('room_number', { ascending: true });
```

**Database Query:** SELECT met nested JOINs:

- `room_availability` → `room_assignments` → `pilgrims`

**Stap 3: Bereken Unassigned Pilgrims** (regel 105-115)

```typescript
const allPilgrims = trip?.pilgrims || []; // Al in memory
const assignedPilgrimIds = new Set();
rooms.forEach((room) => {
  room.assignments?.forEach((assignment: any) => {
    assignedPilgrimIds.add(assignment.pilgrim_id);
  });
});
const unassigned = allPilgrims.filter((pilgrim) => !assignedPilgrimIds.has(pilgrim.id));
```

**Client-side:** In-memory berekening (snel)

**Stap 4: Update Selected Room** (regel 118-120)

```typescript
if (rooms.length > 0 && !selectedRoom) {
  setSelectedRoom(rooms[0]);
}
```

### 1.5 Flow: Update Selected Room (Extra Query)

Na `loadRoomData()` wordt er **nog een extra query** uitgevoerd (regel 363):

```typescript
const updatedRooms = await roomAvailabilityService.getByAccommodationId(accommodationId);
```

**Database Query:** Zelfde query als in `loadRoomData()` - **DUBBEL!**

---

## 2. Toevoegen van Pelgrim aan Kamer

### 2.1 Entry Point

**Bestand:** `app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/bewerken/page.tsx`

**Handler:** `handleAddPilgrim` (regel 378-420)

**Trigger:** Klik op plus icoon bij een unassigned pelgrim (regel 693-700)

```tsx
<button
  onClick={() => handleAddPilgrim(pilgrim.id)}
  disabled={
    saving || !selectedRoom || (selectedRoom.assignments?.length || 0) >= selectedRoom.max_occupancy
  }
  className="rounded p-1 text-green-500 transition-colors hover:bg-green-50 hover:text-green-700 disabled:cursor-not-allowed disabled:opacity-50"
  title="Pelgrim toevoegen aan kamer"
>
  <img src="/Plus_icon.png" alt="Toevoegen" className="h-5 w-5" />
</button>
```

### 2.2 Flow: handleAddPilgrim

**Stap 1: Validatie** (regel 379-391)

- Check of `selectedRoom` bestaat
- Check of trip gearchiveerd is
- Check of kamer vol is

**Stap 2: State Update** (regel 394)

```typescript
setSaving(true);
```

**Stap 3: Voeg Pelgrim Toe** (regel 397-400)

```typescript
await roomAssignmentService.assignPilgrim({
  room_availability_id: selectedRoom.id,
  pilgrim_id: pilgrimId,
});
```

**Stap 4: Herlaad Data** (regel 403)

```typescript
await loadRoomData();
```

**Stap 5: Update Selected Room** (regel 406-412)

```typescript
const updatedRooms = await roomAvailabilityService.getByAccommodationId(accommodationId);
const updatedSelectedRoom = updatedRooms.find((room) => room.id === selectedRoom.id);
if (updatedSelectedRoom) {
  setSelectedRoom(updatedSelectedRoom);
}
```

**Stap 6: State Reset** (regel 418)

```typescript
setSaving(false);
```

### 2.3 Flow: assignPilgrim

**Bestand:** `lib/database.ts` (regel 7105-7138)

**Stap 1: Check Trip Archived** (regel 7113)

```typescript
await checkTripArchivedViaRoomAvailability(assignmentData.room_availability_id);
```

**Stap 2: checkTripArchivedViaRoomAvailability** (regel 6821-6835)

```typescript
// Query 1: Haal room op
const { data: room } = await supabase
  .from('room_availability')
  .select('accommodation_id')
  .eq('id', roomAvailabilityId)
  .single();

// Query 2: Check via accommodation
await checkTripArchivedViaAccommodation(room.accommodation_id);
```

**Stap 3: checkTripArchivedViaAccommodation** (regel 6801-6818)

```typescript
// Query 3: Haal accommodation op
const { data: accommodation } = await supabase
  .from('trip_accommodations')
  .select('trip_id')
  .eq('id', accommodationId)
  .single();

// Query 4: Check trip status
const isArchived = await tripService.isArchived(accommodation.trip_id);
```

**Stap 4: tripService.isArchived** (regel 4547-4561)

```typescript
const { data, error } = await supabase.from('trips').select('status').eq('id', tripId).single();
```

**Database Query:** SELECT status van trip

**Stap 5: Voeg Assignment Toe** (regel 7115-7129)

```typescript
const { data, error } = await supabase
  .from('room_assignments')
  .insert(assignmentData)
  .select(
    `
    *,
    pilgrim:pilgrims(
      id,
      voornaam,
      achternaam,
      email,
      mobiel,
      profielfoto_url
    )
  `,
  )
  .single();
```

**Database Query:** INSERT met JOIN naar `pilgrims` tabel

### 2.4 Flow: loadRoomData (Zelfde als bij Verwijderen)

Zie sectie 1.4 voor details.

---

## 3. Database Queries Overzicht

### 3.1 Verwijderen van Pelgrim

| Stap | Query  | Tabel(s)                                      | Type  | Doel                             |
| ---- | ------ | --------------------------------------------- | ----- | -------------------------------- |
| 1    | SELECT | `room_assignments` + JOIN `room_availability` | Read  | Haal assignment op               |
| 2    | SELECT | `trip_accommodations`                         | Read  | Haal trip_id op                  |
| 3    | SELECT | `trips`                                       | Read  | Check trip status                |
| 4    | DELETE | `room_assignments`                            | Write | Verwijder assignment             |
| 5    | INSERT | `unassigned_pilgrim_reasons`                  | Write | Sla reden op                     |
| 6    | SELECT | `room_availability` + nested JOINs            | Read  | Haal alle kamers op              |
| 7    | SELECT | `room_availability` + nested JOINs            | Read  | **DUBBEL!** Update selected room |

**Totaal: 7 database queries (waarvan 1 dubbel)**

### 3.2 Toevoegen van Pelgrim

| Stap | Query  | Tabel(s)                             | Type  | Doel                             |
| ---- | ------ | ------------------------------------ | ----- | -------------------------------- |
| 1    | SELECT | `room_availability`                  | Read  | Haal accommodation_id op         |
| 2    | SELECT | `trip_accommodations`                | Read  | Haal trip_id op                  |
| 3    | SELECT | `trips`                              | Read  | Check trip status                |
| 4    | INSERT | `room_assignments` + JOIN `pilgrims` | Write | Voeg assignment toe              |
| 5    | SELECT | `room_availability` + nested JOINs   | Read  | Haal alle kamers op              |
| 6    | SELECT | `room_availability` + nested JOINs   | Read  | **DUBBEL!** Update selected room |

**Totaal: 6 database queries (waarvan 1 dubbel)**

---

## 4. Performance Bottlenecks

### 4.1 Redundant Database Queries

**Probleem 1: Dubbele `getByAccommodationId` Call**

- `loadRoomData()` haalt alle kamers op (regel 100)
- Direct daarna wordt dezelfde query opnieuw uitgevoerd (regel 363/407)
- **Impact:** 2x dezelfde zware query met nested JOINs

**Probleem 2: Meerdere Archived Checks**

- `checkTripArchivedViaRoomAvailability` → `checkTripArchivedViaAccommodation` → `tripService.isArchived`
- Dit resulteert in 3 sequentiële queries per actie
- **Impact:** 3 extra queries per actie

### 4.2 Zware Nested JOINs

**Query in `getByAccommodationId`:**

```sql
SELECT
  *,
  assignments:room_assignments(
    id,
    pilgrim_id,
    assigned_at,
    assigned_by,
    pilgrim:pilgrims(
      id,
      voornaam,
      achternaam,
      email,
      mobiel,
      profielfoto_url
    )
  )
FROM room_availability
WHERE accommodation_id = ?
ORDER BY room_number ASC
```

**Probleem:**

- Haalt ALLE kamers op voor een accommodatie
- Voor elke kamer: haalt ALLE assignments op
- Voor elke assignment: haalt pelgrim data op
- **Impact:** Bij 30 kamers met 2 pelgrims per kamer = 60+ pelgrim records in één query

### 4.3 Sequentieel vs Parallel

**Huidige Flow:**

```
1. removePilgrimWithReason (3 queries sequentieel)
2. loadRoomData (1 zware query)
3. getByAccommodationId (1 zware query - DUBBEL)
```

**Totaal:** 5-6 queries, allemaal sequentieel

**Optimalisatie Mogelijkheid:**

- Archived check kan gecached worden (trip status verandert niet tijdens sessie)
- Dubbele query kan voorkomen worden door resultaat van `loadRoomData()` te gebruiken

### 4.4 Client-Side Processing

**Positief:**

- Unassigned pilgrims berekening gebeurt in-memory (regel 105-115)
- Geen extra database query nodig

**Negatief:**

- `trip?.pilgrims` moet al geladen zijn (kan null zijn als trip niet volledig geladen is)

---

## 5. Code Locaties

### 5.1 Frontend (React Component)

| Functie               | Bestand                                                                                   | Regel   |
| --------------------- | ----------------------------------------------------------------------------------------- | ------- |
| `handleRemovePilgrim` | `app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/bewerken/page.tsx` | 337-376 |
| `handleAddPilgrim`    | `app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/bewerken/page.tsx` | 378-420 |
| `loadRoomData`        | `app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/bewerken/page.tsx` | 94-128  |

### 5.2 Backend Services

| Service                           | Functie                                | Bestand           | Regel     |
| --------------------------------- | -------------------------------------- | ----------------- | --------- |
| `roomAssignmentService`           | `removePilgrimWithReason`              | `lib/database.ts` | 7171-7229 |
| `roomAssignmentService`           | `assignPilgrim`                        | `lib/database.ts` | 7105-7138 |
| `roomAvailabilityService`         | `getByAccommodationId`                 | `lib/database.ts` | 6839-6871 |
| `unassignedPilgrimReasonsService` | `create`                               | `lib/database.ts` | 6958-6972 |
| Helper                            | `checkTripArchivedViaAccommodation`    | `lib/database.ts` | 6801-6818 |
| Helper                            | `checkTripArchivedViaRoomAvailability` | `lib/database.ts` | 6821-6835 |
| `tripService`                     | `isArchived`                           | `lib/database.ts` | 4547-4561 |

---

## 6. Aanbevelingen voor Optimalisatie

### 6.1 Elimineer Dubbele Query

**Huidige Code:**

```typescript
await loadRoomData(); // Query 1

const updatedRooms = await roomAvailabilityService.getByAccommodationId(accommodationId); // Query 2 (DUBBEL!)
const updatedSelectedRoom = updatedRooms.find((room) => room.id === selectedRoom.id);
```

**Aanbevolen Fix:**

```typescript
await loadRoomData(); // Query 1

// Gebruik de data die al in state zit
const updatedRooms = roomAvailability; // Al beschikbaar na loadRoomData()
const updatedSelectedRoom = updatedRooms.find((room) => room.id === selectedRoom.id);
```

**Impact:** -1 database query per actie

### 6.2 Cache Trip Archived Status

**Huidige Code:**

```typescript
await checkTripArchivedViaAccommodation(accommodationId); // 3 queries elke keer
```

**Aanbevolen Fix:**

```typescript
// Cache trip status in component state
const [tripArchived, setTripArchived] = useState(false);

// Check eenmalig bij mount
useEffect(() => {
  if (trip) {
    setTripArchived(trip.status === 'gearchiveerd');
  }
}, [trip]);

// Gebruik cached status
if (tripArchived) {
  throw new Error('Cannot modify: trip is archived');
}
```

**Impact:** -3 database queries per actie

### 6.3 Optimaliseer getByAccommodationId Query

**Huidige Query:** Haalt alle data op in één keer

**Aanbevolen Fix:**

- Gebruik paginering als er veel kamers zijn
- Of: haal alleen basis data op, en laad pelgrim details lazy

**Impact:** Snellere response tijd bij veel kamers

### 6.4 Parallelle Queries Waar Mogelijk

**Huidige Code:**

```typescript
await removePilgrimWithReason(...)  // 5 queries sequentieel
await loadRoomData()  // 1 query
```

**Aanbevolen Fix:**

- Als `removePilgrimWithReason` de assignment data al teruggeeft, gebruik die om state te updaten
- Herlaad alleen als nodig (bijv. als andere kamers ook beïnvloed worden)

**Impact:** Minder queries, snellere UI update

### 6.5 Optimistic UI Updates

**Huidige Code:**

```typescript
setSaving(true)
await removePilgrimWithReason(...)  // Wacht op response
await loadRoomData()  // Wacht op response
setSaving(false)
```

**Aanbevolen Fix:**

```typescript
setSaving(true)

// Optimistic update
const updatedAssignments = selectedRoom.assignments.filter(a => a.id !== assignmentId)
setSelectedRoom({ ...selectedRoom, assignments: updatedAssignments })

// Background sync
removePilgrimWithReason(...).then(() => {
  loadRoomData()  // Sync in background
}).catch(() => {
  // Rollback optimistic update
  loadRoomData()
}).finally(() => {
  setSaving(false)
})
```

**Impact:** Directe visuele feedback, betere UX

---

## 7. Geschatte Performance Impact

### 7.1 Huidige Situatie

**Verwijderen:**

- 7 database queries
- ~500-1000ms totale tijd (afhankelijk van netwerk/database)

**Toevoegen:**

- 6 database queries
- ~400-800ms totale tijd

### 7.2 Na Optimalisaties

**Verwijderen:**

- 4 database queries (-3 queries)
- ~200-400ms totale tijd (-60% tijd)

**Toevoegen:**

- 3 database queries (-3 queries)
- ~150-300ms totale tijd (-62% tijd)

**Met Optimistic Updates:**

- Visuele feedback: **0ms** (direct)
- Background sync: ~200-400ms (niet zichtbaar voor gebruiker)

---

## 8. Conclusie

**Hoofdproblemen:**

1. **Dubbele database query** na elke actie
2. **3 extra queries** voor archived check (kan gecached worden)
3. **Zware nested JOINs** die alle data ophalen
4. **Geen optimistic updates**, gebruiker moet wachten op alle queries

**Quick Wins:**

1. Elimineer dubbele `getByAccommodationId` call (gebruik state)
2. Cache trip archived status in component
3. Implementeer optimistic UI updates

**Impact:** 60-70% snellere response tijd + directe visuele feedback
