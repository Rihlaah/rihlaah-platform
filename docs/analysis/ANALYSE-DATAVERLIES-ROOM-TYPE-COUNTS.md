# Analyse: Dataverlies in Room Type Counts bij Verwijderen

**Datum:** 2025-01-13  
**Probleem:** UI toont niet de nieuwe aantallen na bevestigde verwijdering van kamers  
**Locatie:** `lib/database.ts` en `app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/page.tsx`

---

## Executive Summary

**Root Cause:** De originele `roomTypeCounts` input array wordt niet doorgegeven in de confirmation flow, waardoor `applyRoomChanges` niet weet wat de target state moet zijn. De functie verwijdert alle `room_type_counts` records, maar kan ze niet correct opnieuw vullen omdat de "target state" ontbreekt.

**Impact:** Na bevestigde verwijdering van kamers verdwijnen ongewijzigde kamertypes uit de `room_type_counts` tabel, waardoor de UI leeg of incompleet wordt.

---

## 1. Data Flow Analyse

### Stap 1: `roomTypeCountsService.upsert` (Regel 6315-6368)

**Input:**

```typescript
async upsert(accommodationId: string, roomTypeCounts: Array<{
  room_type: string
  count: number
  remarks?: string
}>)
```

**Logica:**

1. Haalt bestaande counts en rooms op
2. Berekent `changes` via `calculateRoomChanges`
3. Checkt of er kamers verwijderd moeten worden met pelgrims

**Return bij `needsConfirmation: true` (Regel 6346-6356):**

```typescript
return {
  needsConfirmation: true,
  changes: changes, // ✅ Alleen de deltas (additions, removals, updates)
  affectedRooms: roomsToRemoveWithPilgrims,
  totalAffectedPilgrims: roomsToRemoveWithPilgrims.reduce(...)
}
```

**❌ PROBLEEM:** De originele `roomTypeCounts` input array wordt **NIET** meegenomen in het return object!

**Return bij directe toepassing (Regel 6362):**

```typescript
await this.applyRoomChanges(accommodationId, changes, roomTypeCounts); // ✅ Geeft roomTypeCounts door
```

**Conclusie:** In de confirmation flow ontbreekt de `roomTypeCounts` data in het return object.

---

### Stap 2: `handleSaveAvailability` (Regel 333-383)

**Code:**

```typescript
const result = await roomTypeCountsService.upsert(accommodationId, roomTypeCountsData);
console.log('Upsert result:', result);

if (
  result &&
  typeof result === 'object' &&
  'needsConfirmation' in result &&
  result.needsConfirmation
) {
  console.log('Confirmation needed for room changes');
  setIsSavingAvailability(false);
  setPendingRoomChanges(result); // ⚠️ Slaat alleen { needsConfirmation, changes, affectedRooms, totalAffectedPilgrims } op
  setShowRoomRemovalModal(true);
  return;
}
```

**Wat wordt opgeslagen:**

```typescript
pendingRoomChanges = {
  needsConfirmation: true,
  changes: { additions: [], removals: [...], updates: [] },
  affectedRooms: [...],
  totalAffectedPilgrims: 3
}
```

**❌ PROBLEEM:** De originele `roomTypeCountsData` wordt **NIET** opgeslagen in `pendingRoomChanges`!

**Wat ontbreekt:**

```typescript
// Dit zou moeten worden opgeslagen:
pendingRoomChanges = {
  needsConfirmation: true,
  changes: { ... },
  affectedRooms: [...],
  totalAffectedPilgrims: 3,
  roomTypeCounts: roomTypeCountsData // ❌ ONTBREEKT!
}
```

---

### Stap 3: `handleConfirmRoomRemoval` (Regel 498-520)

**Code:**

```typescript
const handleConfirmRoomRemoval = async () => {
  setIsConfirmingRemoval(true)

  try {
    await roomTypeCountsService.confirmRoomChanges(accommodationId, pendingRoomChanges)
    // ...
  }
}
```

**Wat wordt doorgegeven:**

- `pendingRoomChanges` bevat alleen `changes`, geen `roomTypeCounts`

---

### Stap 4: `roomTypeCountsService.confirmRoomChanges` (Regel 6698-6718)

**Code:**

```typescript
async confirmRoomChanges(accommodationId: string, confirmationData: any) {
  console.log('Confirming room changes:', confirmationData)

  // Extract the actual changes from the confirmation data
  const changes = confirmationData.changes || {
    additions: [],
    removals: [],
    updates: []
  }

  console.log('Extracted changes for application:', changes)

  await this.applyRoomChanges(accommodationId, changes) // ❌ GEEN roomTypeCounts parameter!
  return await this.getByAccommodationId(accommodationId)
}
```

**❌ PROBLEEM:**

- Extraheert alleen `changes` uit `confirmationData`
- Roept `applyRoomChanges` aan **zonder** `roomTypeCounts` als 3e argument
- `confirmationData.roomTypeCounts` wordt niet gebruikt (als het al zou bestaan)

---

### Stap 5: `roomTypeCountsService.applyRoomChanges` (Regel 6438-6695)

**Functie Signature:**

```typescript
async applyRoomChanges(
  accommodationId: string,
  changes: any,
  roomTypeCounts?: Array<{...}> // ⚠️ OPTIONEEL
)
```

**Logica voor Room Type Counts (Regel 6607-6694):**

**A. Verwijder alle bestaande counts (Regel 6616-6624):**

```typescript
const { error: deleteError } = await supabase
  .from('room_type_counts')
  .delete()
  .eq('accommodation_id', accommodationId);
```

✅ Dit werkt correct - alle records worden verwijderd.

**B. Build final counts (Regel 6608-6662):**

**Stap B1: Maak map van nieuwe counts (Regel 6611-6619):**

```typescript
const newCountsWithRemarks = new Map<string, { count: number; remarks: string | null }>();
if (roomTypeCounts) {
  // ⚠️ Als roomTypeCounts undefined is, blijft deze map LEEG!
  for (const newCount of roomTypeCounts) {
    newCountsWithRemarks.set(newCount.room_type, {
      count: newCount.count,
      remarks: newCount.remarks || null,
    });
  }
}
```

**❌ PROBLEEM:** Als `roomTypeCounts` undefined is (zoals in confirmation flow), blijft `newCountsWithRemarks` **leeg**!

**Stap B2: Vul finalCounts vanuit newCountsWithRemarks (Regel 6625-6631):**

```typescript
// First, add all room types from the new input data (this is the source of truth)
for (const [roomType, newData] of newCountsWithRemarks) {
  finalCounts.set(roomType, {
    count: newData.count,
    remarks: newData.remarks,
  });
}
```

**❌ PROBLEEM:** Als `newCountsWithRemarks` leeg is, blijft `finalCounts` ook **leeg**!

**Stap B3: Apply updates (Regel 6640-6645):**

```typescript
for (const update of changes.updates || []) {
  const remarks = newCountsWithRemarks.get(update.room_type)?.remarks ?? null;
  finalCounts.set(update.room_type, { count: update.count, remarks });
}
```

**⚠️ PARTIEEL WERKEND:** Als er `updates` zijn, worden deze toegevoegd. Maar `changes.updates` is meestal **leeg** bij verwijderingen!

**Stap B4: Apply removals (Regel 6648-6661):**

```typescript
for (const removal of changes.removals || []) {
  const current = finalCounts.get(removal.room_type) || { count: 0, remarks: null };
  const newCount = Math.max(0, current.count - 1);
  if (newCount > 0) {
    const remarks = newCountsWithRemarks.get(removal.room_type)?.remarks ?? current.remarks;
    finalCounts.set(removal.room_type, { count: newCount, remarks });
  } else {
    finalCounts.delete(removal.room_type);
  }
}
```

**❌ PROBLEEM:**

- Als `finalCounts` leeg is (omdat `newCountsWithRemarks` leeg is), dan is `current.count` altijd 0
- `newCount` wordt dan `Math.max(0, 0 - 1) = 0`
- De room type wordt verwijderd uit `finalCounts`
- **Resultaat:** Alle verwijderde room types verdwijnen, maar de **blijvende** room types worden niet toegevoegd!

**C. Insert final counts (Regel 6679-6694):**

```typescript
if (countsToInsert.length > 0) {
  await supabase.from('room_type_counts').insert(countsToInsert);
}
```

**❌ PROBLEEM:** Als `finalCounts` leeg is (of alleen removals bevat), dan is `countsToInsert` ook leeg of incompleet!

---

## 2. Scenario Analyse

### Scenario: Verwijder 1 kamer van type "3-persoons"

**Bestaande situatie:**

- `room_type_counts`:
  - `2-persoons`: 10 kamers
  - `3-persoons`: 5 kamers
- `room_availability`:
  - 10 kamers van type "2-persoons"
  - 5 kamers van type "3-persoons" (waarvan 1 met pelgrims)

**Gebruiker actie:**

- Past kamerbeschikbaarheid aan naar:
  - `2-persoons`: 10 kamers (ongewijzigd)
  - `3-persoons`: 4 kamers (was 5, nu 4)

**Data Flow:**

**1. `upsert` wordt aangeroepen met:**

```typescript
roomTypeCounts = [
  { room_type: '2-persoons', count: 10 },
  { room_type: '3-persoons', count: 4 },
];
```

**2. `calculateRoomChanges` berekent:**

```typescript
changes = {
  additions: [],
  removals: [room_005], // 1 kamer van type "3-persoons" met pelgrims
  updates: [],
};
```

**3. `upsert` retourneert (omdat er pelgrims zijn):**

```typescript
{
  needsConfirmation: true,
  changes: { additions: [], removals: [room_005], updates: [] },
  affectedRooms: [room_005],
  totalAffectedPilgrims: 3
  // ❌ roomTypeCounts ontbreekt!
}
```

**4. `handleSaveAvailability` slaat op:**

```typescript
pendingRoomChanges = {
  needsConfirmation: true,
  changes: { additions: [], removals: [room_005], updates: [] },
  affectedRooms: [room_005],
  totalAffectedPilgrims: 3,
  // ❌ roomTypeCounts ontbreekt!
};
```

**5. Gebruiker klikt "Verwijderen" → `handleConfirmRoomRemoval` roept aan:**

```typescript
confirmRoomChanges(accommodationId, pendingRoomChanges);
```

**6. `confirmRoomChanges` roept aan:**

```typescript
applyRoomChanges(accommodationId, changes); // ❌ roomTypeCounts = undefined
```

**7. `applyRoomChanges` voert uit:**

**A. Verwijderd alle `room_type_counts`:**

```sql
DELETE FROM room_type_counts WHERE accommodation_id = '...'
```

✅ Alle records verwijderd.

**B. Build final counts:**

- `newCountsWithRemarks` = `Map()` (leeg, omdat `roomTypeCounts` undefined is)
- `finalCounts` = `Map()` (leeg, omdat `newCountsWithRemarks` leeg is)
- `changes.updates` = `[]` (leeg)
- `changes.removals` = `[room_005]` (type "3-persoons")

**C. Apply removals:**

```typescript
// Voor room_005 (type "3-persoons"):
current = finalCounts.get('3-persoons') || { count: 0, remarks: null }; // = { count: 0 }
newCount = Math.max(0, 0 - 1) = 0;
finalCounts.delete('3-persoons'); // Verwijderd
```

**D. Insert final counts:**

```typescript
countsToInsert = []; // ❌ LEEG!
// Geen INSERT wordt uitgevoerd, of alleen lege array
```

**Resultaat:**

- ✅ Kamer 005 is verwijderd uit `room_availability`
- ✅ Assignments zijn verwijderd uit `room_assignments`
- ❌ **`room_type_counts` tabel is LEEG!**
- ❌ UI toont geen kamerbeschikbaarheid meer

**Verwachte resultaat:**

```typescript
room_type_counts = [
  { room_type: '2-persoons', count: 10 },
  { room_type: '3-persoons', count: 4 }, // ✅ Moet blijven!
];
```

---

## 3. Root Cause

**Primaire oorzaak:** De originele `roomTypeCounts` input array wordt niet doorgegeven in de confirmation flow.

**Waarom dit gebeurt:**

1. **`upsert` retourneert niet de originele input:**
   - Bij `needsConfirmation: true` wordt alleen `changes` (deltas) geretourneerd
   - De originele `roomTypeCounts` input wordt niet meegenomen

2. **`handleSaveAvailability` slaat niet de originele input op:**
   - Slaat alleen `result` op in `pendingRoomChanges`
   - De originele `roomTypeCountsData` wordt niet bewaard

3. **`confirmRoomChanges` gebruikt niet de originele input:**
   - Extraheert alleen `changes` uit `confirmationData`
   - Roept `applyRoomChanges` aan zonder `roomTypeCounts`

4. **`applyRoomChanges` kan niet werken zonder target state:**
   - Als `roomTypeCounts` undefined is, kan het alleen deltas toepassen
   - Bij verwijderingen zonder `updates` blijft `finalCounts` leeg
   - De tabel wordt leeggemaakt maar niet correct opnieuw gevuld

---

## 4. Impact Analyse

### Welke data gaat verloren?

**Scenario 1: Verwijder 1 kamer, andere types blijven**

- ❌ Alle ongewijzigde room types verdwijnen
- ❌ Alleen de verwijderde room type wordt verwerkt (en ook verwijderd)

**Scenario 2: Verwijder 1 kamer, andere types blijven + remarks**

- ❌ Alle remarks gaan verloren
- ❌ Alle ongewijzigde room types verdwijnen

**Scenario 3: Verwijder laatste kamer van een type**

- ✅ Dit werkt correct (type wordt verwijderd, zoals bedoeld)

**Scenario 4: Voeg kamers toe + verwijder andere kamers**

- ❌ Toegevoegde kamers worden correct toegevoegd (via `changes.additions`)
- ❌ Blijvende room types verdwijnen als ze niet in `changes.additions` staan

---

## 5. Oplossing

### Optie 1: Voeg `roomTypeCounts` toe aan return object van `upsert`

**Wijziging in `upsert` (Regel 6346-6356):**

```typescript
if (roomsToRemoveWithPilgrims.length > 0) {
  return {
    needsConfirmation: true,
    changes: changes,
    roomTypeCounts: roomTypeCounts, // ✅ TOEVOEGEN
    affectedRooms: roomsToRemoveWithPilgrims,
    totalAffectedPilgrims: roomsToRemoveWithPilgrims.reduce(...)
  }
}
```

**Wijziging in `confirmRoomChanges` (Regel 6716):**

```typescript
const changes = confirmationData.changes || { ... }
const roomTypeCounts = confirmationData.roomTypeCounts // ✅ TOEVOEGEN

await this.applyRoomChanges(accommodationId, changes, roomTypeCounts) // ✅ DOORGEVEN
```

**Voordelen:**

- ✅ Minimale wijzigingen
- ✅ Behoudt alle originele data
- ✅ Backwards compatible (als `roomTypeCounts` ontbreekt, werkt het zoals nu)

**Nadelen:**

- ⚠️ Iets meer data in `pendingRoomChanges` state

### Optie 2: Rebuild `roomTypeCounts` vanuit bestaande data + changes

**Wijziging in `confirmRoomChanges`:**

```typescript
// Haal bestaande counts op VOOR verwijdering
const existingCounts = await this.getByAccommodationId(accommodationId);

// Rebuild target state
const roomTypeCounts = existingCounts.map((rc) => ({
  room_type: rc.room_type,
  count: rc.count,
  remarks: rc.remarks || undefined,
}));

// Pas changes toe op target state
for (const removal of changes.removals || []) {
  const index = roomTypeCounts.findIndex((rtc) => rtc.room_type === removal.room_type);
  if (index >= 0) {
    roomTypeCounts[index].count = Math.max(0, roomTypeCounts[index].count - 1);
    if (roomTypeCounts[index].count === 0) {
      roomTypeCounts.splice(index, 1);
    }
  }
}

await this.applyRoomChanges(accommodationId, changes, roomTypeCounts);
```

**Voordelen:**

- ✅ Geen wijzigingen aan `upsert` nodig
- ✅ Werkt met bestaande data

**Nadelen:**

- ❌ Complexere logica
- ❌ Kan remarks verliezen als die niet in bestaande data staan
- ❌ Timing issue: moet data ophalen VOOR verwijdering

### Optie 3: Wijzig `applyRoomChanges` om bestaande data te behouden

**Wijziging in `applyRoomChanges` (Regel 6607-6662):**

```typescript
// Haal bestaande counts op VOOR verwijdering
const existingCounts = await this.getByAccommodationId(accommodationId);

// Build final counts from existing data if roomTypeCounts is not provided
if (!roomTypeCounts || roomTypeCounts.length === 0) {
  // Use existing counts as base
  for (const existing of existingCounts) {
    finalCounts.set(existing.room_type, {
      count: existing.count,
      remarks: existing.remarks,
    });
  }

  // Apply removals
  for (const removal of changes.removals || []) {
    const current = finalCounts.get(removal.room_type) || { count: 0, remarks: null };
    const newCount = Math.max(0, current.count - 1);
    if (newCount > 0) {
      finalCounts.set(removal.room_type, { count: newCount, remarks: current.remarks });
    } else {
      finalCounts.delete(removal.room_type);
    }
  }

  // Apply additions
  for (const addition of changes.additions || []) {
    const current = finalCounts.get(addition.room_type) || { count: 0, remarks: null };
    finalCounts.set(addition.room_type, {
      count: current.count + addition.count,
      remarks: addition.remarks || current.remarks,
    });
  }
} else {
  // Existing logic when roomTypeCounts is provided
  // ...
}
```

**Voordelen:**

- ✅ Werkt zonder wijzigingen aan andere functies
- ✅ Behoudt bestaande data als fallback

**Nadelen:**

- ❌ Complexere logica in `applyRoomChanges`
- ❌ Timing issue: moet data ophalen VOOR verwijdering
- ❌ Kan remarks verliezen als die niet in bestaande data staan

---

## 6. Aanbevolen Oplossing

**Optie 1 is de beste oplossing** omdat:

1. ✅ Minimale wijzigingen
2. ✅ Behoudt alle originele data (inclusief remarks)
3. ✅ Geen timing issues
4. ✅ Backwards compatible
5. ✅ Duidelijke data flow

**Implementatie:**

1. Voeg `roomTypeCounts` toe aan return object van `upsert` (regel 6350)
2. Voeg `roomTypeCounts` extractie toe in `confirmRoomChanges` (regel 6710)
3. Geef `roomTypeCounts` door aan `applyRoomChanges` (regel 6716)

---

## 7. Test Scenario's

Na implementatie van de oplossing, test de volgende scenario's:

1. **Verwijder 1 kamer, andere types blijven**
   - ✅ Alle ongewijzigde room types moeten blijven
   - ✅ Verwijderde room type moet count -1 hebben

2. **Verwijder laatste kamer van een type**
   - ✅ Type moet volledig verdwijnen

3. **Verwijder kamers + remarks behouden**
   - ✅ Remarks moeten behouden blijven

4. **Verwijder kamers + voeg kamers toe**
   - ✅ Beide operaties moeten correct werken

5. **Verwijder alle kamers van een type, voeg andere toe**
   - ✅ Type moet verdwijnen, nieuwe types moeten verschijnen

---

## 8. Bestandslocaties

| Functie                                    | Bestand                                                                          | Regel     |
| ------------------------------------------ | -------------------------------------------------------------------------------- | --------- |
| `roomTypeCountsService.upsert`             | `lib/database.ts`                                                                | 6315-6368 |
| `handleSaveAvailability`                   | `app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/page.tsx` | 333-383   |
| `handleConfirmRoomRemoval`                 | `app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/page.tsx` | 498-520   |
| `roomTypeCountsService.confirmRoomChanges` | `lib/database.ts`                                                                | 6698-6718 |
| `roomTypeCountsService.applyRoomChanges`   | `lib/database.ts`                                                                | 6438-6695 |

---

## 9. Samenvatting

**Probleem:** Dataverlies in `room_type_counts` tabel na bevestigde verwijdering van kamers.

**Root Cause:** Originele `roomTypeCounts` input array wordt niet doorgegeven in confirmation flow.

**Waar data valt:**

1. ❌ `upsert` retourneert niet `roomTypeCounts` bij `needsConfirmation: true`
2. ❌ `handleSaveAvailability` slaat niet `roomTypeCounts` op in `pendingRoomChanges`
3. ❌ `confirmRoomChanges` gebruikt niet `roomTypeCounts` uit `confirmationData`
4. ❌ `applyRoomChanges` krijgt `roomTypeCounts = undefined`, waardoor `finalCounts` leeg blijft

**Oplossing:** Voeg `roomTypeCounts` toe aan return object van `upsert` en geef het door in de confirmation flow.

**Impact:** Na fix worden alle room types correct behouden, inclusief remarks en ongewijzigde types.

---

**Einde Analyse**
