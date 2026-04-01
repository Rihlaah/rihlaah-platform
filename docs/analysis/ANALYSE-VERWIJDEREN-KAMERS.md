# Analyse: "Verwijderen" knop in "Kamers verwijderen?" Modal

**Datum:** 2025-01-13  
**Modal:** "Kamers verwijderen?" in `/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]`  
**Component:** `app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/page.tsx`

---

## Overzicht

Wanneer je op de "Verwijderen" knop klikt in de "Kamers verwijderen?" modal, wordt een reeks functies aangeroepen die kamers en hun toewijzingen verwijdert, de kamerbeschikbaarheid bijwerkt, en vervolgens de data herlaadt en een volgende modal toont voor automatische kamerindeling.

---

## 1. Event Handler: `handleConfirmRoomRemoval`

**Locatie:** `app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/page.tsx`  
**Regel:** 498-520

### Functie Flow:

**Stap 1: Loading State Activeren**

```typescript
setIsConfirmingRemoval(true);
```

- Activeert loading state voor visuele feedback
- De modal blijft open tijdens het proces

**Stap 2: Service Call**

```typescript
await roomTypeCountsService.confirmRoomChanges(accommodationId, pendingRoomChanges);
```

- Roept de service functie aan met:
  - `accommodationId`: ID van de accommodatie
  - `pendingRoomChanges`: Object met wijzigingen die bevestigd moeten worden
    - Dit object bevat: `changes`, `affectedRooms`, `totalAffectedPilgrims`

**Stap 3: UI Updates**

```typescript
setEditingAvailability(false);
await loadRoomTypeCounts();
await loadRoomAvailability();
```

- Sluit edit mode
- Herlaadt kamerbeschikbaarheid data
- Herlaadt kamerindeling data

**Stap 4: Modal Management**

```typescript
setShowRoomRemovalModal(false);
setShowConfirmationModal(true);
```

- Sluit de verwijder-modal na succes
- Toont modal voor automatische kamerindeling

**Stap 5: Error Handling**

```typescript
catch (error: any) {
  console.error('Error confirming room removal:', error)
  setError(error.message || 'Er is een fout opgetreden bij het verwijderen van de kamers')
  // Modal blijft open bij error
} finally {
  setIsConfirmingRemoval(false)
}
```

- Bij error: toont foutmelding, modal blijft open
- In finally: reset loading state altijd

---

## 2. Service Functie: `roomTypeCountsService.confirmRoomChanges`

**Locatie:** `lib/database.ts`  
**Regel:** 6718-6738

### Functie Flow:

**Stap 1: Data Extractie**

```typescript
const changes = confirmationData.changes || {
  additions: [],
  removals: [],
  updates: [],
};
```

- Extraheert het `changes` object uit `confirmationData`
- Dit object bevat:
  - `additions`: Nieuwe kamers die toegevoegd moeten worden
  - `removals`: Kamers die verwijderd moeten worden (met assignments)
  - `updates`: Kamers die geüpdatet moeten worden

**Stap 2: Wijzigingen Toepassen**

```typescript
await this.applyRoomChanges(accommodationId, changes);
```

- Roept `applyRoomChanges` aan met de changes
- **Belangrijk:** Geen `roomTypeCounts` parameter, dus gebruikt alleen de changes

**Stap 3: Resultaat Retourneren**

```typescript
return await this.getByAccommodationId(accommodationId);
```

- Haalt bijgewerkte room type counts op
- Retourneert deze aan de frontend

---

## 3. Core Functie: `applyRoomChanges`

**Locatie:** `lib/database.ts`  
**Regel:** 6438-6607

### Functie Doel:

Voert de daadwerkelijke database wijzigingen uit (bulk operations).

### Stap 1: Verwijderingen (Bulk Delete)

**A. Data Verzamelen**

```typescript
const assignmentIdsToDelete: string[] = [];
const roomIdsToDelete: string[] = [];

for (const room of removals) {
  // Collect assignment IDs
  if (room.assignments && room.assignments.length > 0) {
    for (const assignment of room.assignments) {
      assignmentIdsToDelete.push(assignment.id);
    }
  }
  // Collect room IDs
  roomIdsToDelete.push(room.id);
}
```

- Verzamelt alle assignment IDs die verwijderd moeten worden
- Verzamelt alle room IDs die verwijderd moeten worden

**B. Archived Status Check (Assignments)**

```typescript
// Get all room_availability_ids from assignments to check archived status
const { data: assignmentsData } = await supabase
  .from('room_assignments')
  .select('room_availability_id')
  .in('id', assignmentIdsToDelete);

if (assignmentsData) {
  const uniqueRoomAvailabilityIds = [
    ...new Set(assignmentsData.map((a) => a.room_availability_id)),
  ];

  // Check archived status for each unique room
  for (const roomAvailabilityId of uniqueRoomAvailabilityIds) {
    await checkTripArchivedViaRoomAvailability(roomAvailabilityId);
  }
}
```

- Haalt alle `room_availability_id`s op voor de assignments
- Checkt archived status voor elke unieke room
- **Veiligheid:** Voorkomt wijzigingen aan gearchiveerde reizen

**C. Bulk Delete Assignments**

```typescript
const { error: assignmentsDeleteError } = await supabase
  .from('room_assignments')
  .delete()
  .in('id', assignmentIdsToDelete);
```

- **Performance:** Eén query voor alle assignments
- Verwijdert alle toewijzingen van pelgrims aan kamers die verwijderd worden
- Pelgrims worden automatisch "unassigned"

**D. Archived Status Check (Rooms)**

```typescript
for (const roomId of roomIdsToDelete) {
  await checkTripArchivedViaRoomAvailability(roomId);
}
```

- Checkt archived status voor elke room voordat deze verwijderd wordt

**E. Bulk Delete Rooms**

```typescript
const { error: roomsDeleteError } = await supabase
  .from('room_availability')
  .delete()
  .in('id', roomIdsToDelete);
```

- **Performance:** Eén query voor alle rooms
- Verwijdert de `room_availability` records zelf

### Stap 2: Toevoegingen (Bulk Insert)

**A. Bestaande Data Ophalen**

```typescript
const existingRooms = await roomAvailabilityService.getByAccommodationId(accommodationId);
const existingRoomNumberInts = new Set<number>();
for (const room of existingRooms) {
  const roomNum = parseInt(room.room_number);
  if (!isNaN(roomNum)) {
    existingRoomNumberInts.add(roomNum);
  }
}
```

- Haalt alle bestaande rooms op
- Maakt een Set van bestaande kamernummers (integers) voor gap filling

**B. Nieuwe Kamers Genereren (In Memory)**

```typescript
let currentRoomNumber = 1
const newRooms: Array<{...}> = []

for (const addition of additions) {
  const roomCapacity = parseInt(addition.room_type.split('-')[0])

  for (let i = 0; i < addition.count; i++) {
    // Find first available room number (gap filling)
    while (existingRoomNumberInts.has(currentRoomNumber)) {
      currentRoomNumber++
    }

    const nextRoomNumber = currentRoomNumber.toString().padStart(3, '0')

    newRooms.push({
      accommodation_id: accommodationId,
      room_number: nextRoomNumber,
      room_type: addition.room_type,
      max_occupancy: roomCapacity,
      is_available: true
    })

    existingRoomNumberInts.add(currentRoomNumber)
    currentRoomNumber++
  }
}
```

- **Gap Filling:** Begint bij 1 en vult gaten op
- Genereert alle nieuwe kamers in memory
- Behoudt nummer-formatting: `padStart(3, '0')` → '001', '002', etc.

**C. Bulk Insert Rooms**

```typescript
const { data: createdRooms, error: insertError } = await supabase
  .from('room_availability')
  .insert(newRooms)
  .select();
```

- **Performance:** Eén query voor alle nieuwe rooms
- Creëert alle nieuwe `room_availability` records in één keer

### Stap 3: Room Type Counts Updaten

**A. Bestaande Records Verwijderen**

```typescript
const { error: deleteError } = await supabase
  .from('room_type_counts')
  .delete()
  .eq('accommodation_id', accommodationId);
```

- Verwijdert alle bestaande `room_type_counts` voor deze accommodatie

**B. Final Counts Berekennen**

```typescript
const finalCounts = new Map<string, { count: number; remarks: string | null }>();
// ... complexe logica om final counts te berekenen ...
```

- Berekent de finale counts op basis van:
  - Nieuwe data (als `roomTypeCounts` parameter aanwezig is)
  - Additions en removals
  - Updates

**C. Nieuwe Records Toevoegen**

```typescript
const countsToInsert = Array.from(finalCounts.entries()).map(([roomType, data]) => ({
  accommodation_id: accommodationId,
  room_type: roomType,
  count: data.count,
  remarks: data.remarks,
}));

await supabase.from('room_type_counts').insert(countsToInsert);
```

- Voegt nieuwe `room_type_counts` toe met:
  - `accommodation_id`
  - `room_type` (bijv. "2-persoons")
  - `count` (aantal kamers)
  - `remarks` (opmerkingen, optioneel)

---

## 4. Helper Functie: `checkTripArchivedViaRoomAvailability`

**Locatie:** `lib/database.ts`  
**Regel:** 6705-6719

### Functie Doel:

Controleert of de reis gearchiveerd is via een `room_availability_id`.

### Flow:

```typescript
async function checkTripArchivedViaRoomAvailability(roomAvailabilityId: string): Promise<void> {
  // Get room availability to find accommodation_id
  const { data: room } = await supabase
    .from('room_availability')
    .select('accommodation_id')
    .eq('id', roomAvailabilityId)
    .single();

  // Get accommodation to find trip_id
  const { data: accommodation } = await supabase
    .from('trip_accommodations')
    .select('trip_id')
    .eq('id', room.accommodation_id)
    .single();

  // Check if trip is archived
  const { data: trip } = await supabase
    .from('trips')
    .select('status')
    .eq('id', accommodation.trip_id)
    .single();

  if (trip.status === 'gearchiveerd') {
    throw new Error('Cannot modify rooms: trip is archived');
  }
}
```

**Veiligheid:**

- Voorkomt wijzigingen aan gearchiveerde reizen
- Wordt aangeroepen voor elke room en assignment voordat deze verwijderd wordt

---

## 5. Database Operaties Overzicht

### Tabel: `room_assignments`

- **DELETE (Bulk):** Alle assignments voor kamers die verwijderd worden
  ```sql
  DELETE FROM room_assignments
  WHERE id IN (assignment_id_1, assignment_id_2, ...)
  ```
- **Resultaat:** Pelgrims worden "unassigned" (komen in de "Niet geplaatst" lijst)

### Tabel: `room_availability`

- **DELETE (Bulk):** Kamers die verwijderd worden
  ```sql
  DELETE FROM room_availability
  WHERE id IN (room_id_1, room_id_2, ...)
  ```
- **INSERT (Bulk):** Nieuwe kamers die toegevoegd worden
  ```sql
  INSERT INTO room_availability (accommodation_id, room_number, room_type, max_occupancy, is_available)
  VALUES
    (accommodation_id, '001', '2-persoons', 2, true),
    (accommodation_id, '002', '2-persoons', 2, true),
    ...
  ```

### Tabel: `room_type_counts`

- **DELETE:** Alle bestaande records voor deze accommodatie
  ```sql
  DELETE FROM room_type_counts
  WHERE accommodation_id = '...'
  ```
- **INSERT:** Nieuwe records met bijgewerkte counts
  ```sql
  INSERT INTO room_type_counts (accommodation_id, room_type, count, remarks)
  VALUES
    (accommodation_id, '2-persoons', 10, '...'),
    (accommodation_id, '3-persoons', 5, '...'),
    ...
  ```

---

## 6. Volledige Call Stack

```
1. User klikt "Verwijderen" in modal
   ↓
2. handleConfirmRoomRemoval() [page.tsx:498]
   ├─ setIsConfirmingRemoval(true)
   ↓
3. roomTypeCountsService.confirmRoomChanges() [database.ts:6718]
   ├─ Extract changes from confirmationData
   ↓
4. applyRoomChanges() [database.ts:6438]
   ├─ STAP 1: Verwijderingen
   │  ├─ Verzamel assignment IDs en room IDs
   │  ├─ checkTripArchivedViaRoomAvailability() [voor elke room]
   │  ├─ Bulk DELETE room_assignments
   │  └─ Bulk DELETE room_availability
   │
   ├─ STAP 2: Toevoegingen (indien nodig)
   │  ├─ Haal bestaande rooms op
   │  ├─ Genereer nieuwe rooms in memory (gap filling)
   │  └─ Bulk INSERT room_availability
   │
   └─ STAP 3: Room Type Counts
      ├─ DELETE room_type_counts
      ├─ Bereken final counts
      └─ INSERT room_type_counts
   ↓
5. loadRoomTypeCounts() [page.tsx:229]
   ↓
6. loadRoomAvailability() [page.tsx:259]
   ↓
7. setShowRoomRemovalModal(false) [page.tsx:510]
   ↓
8. setShowConfirmationModal(true) [page.tsx:513]
   ↓
9. setIsConfirmingRemoval(false) [page.tsx:519 - finally]
```

---

## 7. Data Flow: `pendingRoomChanges` Object

Het `pendingRoomChanges` object dat wordt doorgegeven bevat:

```typescript
{
  needsConfirmation: true,
  changes: {
    additions: [
      { room_type: '2-persoons', count: 5, remarks: '...' }
    ],
    removals: [
      {
        id: 'room-uuid-1',
        room_number: '005',
        room_type: '3-persoons',
        max_occupancy: 3,
        assignments: [
          { id: 'assignment-uuid-1', pilgrim_id: '...', pilgrim: {...} },
          { id: 'assignment-uuid-2', pilgrim_id: '...', pilgrim: {...} },
          { id: 'assignment-uuid-3', pilgrim_id: '...', pilgrim: {...} }
        ]
      }
    ],
    updates: []
  },
  affectedRooms: [
    {
      id: 'room-uuid-1',
      room_number: '005',
      room_type: '3-persoons',
      assignments: [...]
    }
  ],
  totalAffectedPilgrims: 3
}
```

**Herkomst:**

- Dit object wordt gegenereerd in `roomTypeCountsService.upsert()` wanneer er kamers verwijderd moeten worden die pelgrims bevatten
- Wordt opgeslagen in `pendingRoomChanges` state
- Wordt gebruikt in `handleConfirmRoomRemoval` om de wijzigingen door te voeren

---

## 8. Performance Optimalisaties

### Bulk Operations

**Voorheen (Oud):**

```typescript
// Traag: N queries
for (const room of removals) {
  for (const assignment of room.assignments) {
    await roomAssignmentService.removePilgrim(assignment.id); // 1 query per assignment
  }
  await roomAvailabilityService.delete(room.id); // 1 query per room
}
```

**Nu (Nieuw):**

```typescript
// Snel: 2 queries totaal
await supabase.from('room_assignments').delete().in('id', assignmentIds); // 1 query
await supabase.from('room_availability').delete().in('id', roomIds); // 1 query
```

**Performance Verbetering:**

- **Assignments:** Van N queries naar 1 query
- **Rooms:** Van N queries naar 1 query
- **Totale verbetering:** Bij 10 kamers met 30 assignments: van 40 queries naar 2 queries

### Gap Filling

**Voorheen:**

- Begon bij `highestRoomNumber + 1`
- Sloeg gaten over → 001, 002, 003, 004, 007, 008, 009, 010...

**Nu:**

- Begint bij 1
- Vult gaten op → 001, 002, 003, 004, 005, 006, 007, 008...

---

## 9. Veiligheidschecks

### 1. Gearchiveerde Reizen

```typescript
await checkTripArchivedViaRoomAvailability(roomAvailabilityId);
```

- Checkt voor elke room en assignment of de reis gearchiveerd is
- Voorkomt wijzigingen aan gearchiveerde reizen
- Gooit error als reis gearchiveerd is

### 2. Data Validatie

- `confirmationData.changes` wordt gevalideerd
- Fallback naar lege arrays als data ontbreekt

### 3. Error Handling

- Try/catch in `handleConfirmRoomRemoval`
- Modal blijft open bij error zodat gebruiker foutmelding ziet
- Loading state wordt altijd gereset in `finally`

---

## 10. Gebruikerservaring Flow

### Scenario: 3 Kamers Verwijderen met Pelgrims

**Stap 1: Opslaan Kamerbeschikbaarheid**

- Gebruiker past kamerbeschikbaarheid aan
- Klikt "Opslaan"
- Systeem detecteert dat er kamers verwijderd moeten worden met pelgrims
- Modal "Kamers verwijderen?" verschijnt

**Stap 2: Bevestiging**

- Modal toont: "De volgende kamers worden verwijderd: Kamer 005 (3-persoons). 3 pelgrims worden uit hun kamer gehaald."
- Gebruiker klikt "Verwijderen"

**Stap 3: Verwerking (Loading State)**

- Spinner verschijnt op "Verwijderen" knop
- Modal blijft open tijdens proces
- Systeem voert bulk operations uit:
  - Verwijdert 3 assignments
  - Verwijdert 1 room
  - Update room_type_counts

**Stap 4: Succes**

- Modal sluit
- Data wordt herladen
- Nieuwe modal verschijnt: "Kamerindeling starten?"
- 3 pelgrims staan nu in "Niet geplaatst in kamer" lijst

**Stap 5: Error Scenario**

- Als er een error optreedt:
  - Modal blijft open
  - Foutmelding wordt getoond
  - Loading state wordt gereset
  - Gebruiker kan opnieuw proberen of annuleren

---

## 11. Bestandslocaties Overzicht

| Functie/Component                              | Bestand                                                                          | Regel     |
| ---------------------------------------------- | -------------------------------------------------------------------------------- | --------- |
| `handleConfirmRoomRemoval`                     | `app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/page.tsx` | 498-520   |
| `roomTypeCountsService.confirmRoomChanges`     | `lib/database.ts`                                                                | 6718-6738 |
| `roomTypeCountsService.applyRoomChanges`       | `lib/database.ts`                                                                | 6438-6607 |
| `checkTripArchivedViaRoomAvailability`         | `lib/database.ts`                                                                | 6705-6719 |
| `roomAvailabilityService.getByAccommodationId` | `lib/database.ts`                                                                | 6723-6755 |
| `loadRoomTypeCounts`                           | `app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/page.tsx` | 229-257   |
| `loadRoomAvailability`                         | `app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/page.tsx` | 259-298   |

---

## 12. Belangrijke Details

### Waarom Modal Blijft Open Tijdens Proces?

**Reden:**

- Gebruiker ziet visuele feedback (spinner)
- Bij error kan gebruiker de foutmelding zien
- Gebruiker kan opnieuw proberen zonder modal opnieuw te openen

### Waarom Bulk Operations?

**Performance:**

- Bij 10 kamers met 30 assignments: van 40 queries naar 2 queries
- Aanzienlijk sneller, vooral bij grote aantallen

### Waarom Gap Filling?

**Gebruikerservaring:**

- Nummering blijft compact (001, 002, 003...)
- Geen gaten in de nummering
- Makkelijker te lezen en te begrijpen

### Waarom Pelgrims "Unassigned" Worden?

**Business Logic:**

- Pelgrims worden niet verwijderd, alleen uit kamers gehaald
- Komen in "Niet geplaatst in kamer" lijst
- Kunnen opnieuw toegewezen worden via automatische kamerindeling

---

## 13. Samenvatting

Wanneer je op "Verwijderen" klikt in de "Kamers verwijderen?" modal:

1. **Frontend:** `handleConfirmRoomRemoval` activeert loading state en roept service aan
2. **Service:** `confirmRoomChanges` extraheert changes en roept `applyRoomChanges` aan
3. **Core Logic:** `applyRoomChanges` voert bulk operations uit:
   - Bulk delete assignments (pelgrims worden unassigned)
   - Bulk delete rooms
   - Bulk insert nieuwe rooms (indien nodig, met gap filling)
   - Update room_type_counts
4. **Frontend:** Herlaadt data, sluit modal, toont volgende modal

**Veiligheidsfeatures:**

- Voorkomt wijzigingen aan gearchiveerde reizen
- Error handling met modal die open blijft
- Loading state voor visuele feedback

**Performance:**

- Bulk operations in plaats van loops
- Gap filling voor compacte nummering
- In-memory processing voor nieuwe kamers

**Resultaat:**

- Kamers zijn verwijderd
- Pelgrims zijn "unassigned" (komen in "Niet geplaatst" lijst)
- Kamerbeschikbaarheid is bijgewerkt
- Systeem is klaar voor automatische kamerindeling

---

**Einde Analyse**
