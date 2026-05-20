# Analyse: "Opslaan" knop in Kamerbeschikbaarheid sectie

**Datum:** 2025-01-13  
**Pagina:** `/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]`  
**Component:** `app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/page.tsx`

---

## Overzicht

Wanneer je op de "Opslaan" knop klikt in de sectie "Kamerbeschikbaarheid", wordt een reeks functies aangeroepen die de kamerbeschikbaarheid opslaat, bestaande kamers aanpast (toevoegt/verwijdert), en eventueel een bevestigingsmodal toont voor automatische kamerindeling.

---

## 1. Event Handler: `handleSaveAvailability`

**Locatie:** `app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/page.tsx`  
**Regel:** 330-374

### Functie Flow:

**Stap 1: Validatie**

```typescript
if (trip?.status === 'gearchiveerd') {
  setError('Kamerbeschikbaarheid van gearchiveerde reizen kan niet worden bewerkt');
  setEditingAvailability(false);
  return;
}
```

- Controleert of de reis niet gearchiveerd is
- Als gearchiveerd: toont error en stopt

**Stap 2: Data Transformatie**

```typescript
const roomTypeCountsData = roomTypes
  .filter((rt) => rt.type && rt.quantity && parseInt(rt.quantity) > 0)
  .map((rt) => ({
    room_type: rt.type,
    count: parseInt(rt.quantity),
    remarks: rt.remarks || undefined,
  }));
```

- Filtert lege entries (geen type of quantity = 0)
- Transformeert naar database formaat:
  - `type` → `room_type`
  - `quantity` → `count` (geparsed als integer)
  - `remarks` → `remarks` (optioneel)

**Stap 3: Service Call**

```typescript
const result = await roomTypeCountsService.upsert(accommodationId, roomTypeCountsData);
```

- Roept de service functie aan met:
  - `accommodationId`: ID van de accommodatie
  - `roomTypeCountsData`: Getransformeerde data

**Stap 4: Resultaat Verwerking**

**Scenario A: Bevestiging Nodig**

```typescript
if (
  result &&
  typeof result === 'object' &&
  'needsConfirmation' in result &&
  result.needsConfirmation
) {
  setPendingRoomChanges(result);
  setShowRoomRemovalModal(true);
  return;
}
```

- Als er kamers verwijderd worden die pelgrims bevatten
- Slaat wijzigingen op in state
- Toont bevestigingsmodal

**Scenario B: Geen Bevestiging Nodig**

```typescript
setEditingAvailability(false);
await loadRoomTypeCounts();
setShowConfirmationModal(true);
```

- Sluit edit mode
- Herlaadt kamerbeschikbaarheid data
- Toont modal voor automatische kamerindeling

---

## 2. Service Functie: `roomTypeCountsService.upsert`

**Locatie:** `lib/database.ts`  
**Regel:** 6315-6368

### Functie Flow:

**Stap 1: Data Ophalen**

```typescript
const existingCounts = await this.getByAccommodationId(accommodationId);
const existingRooms = await roomAvailabilityService.getByAccommodationId(accommodationId);
```

- Haalt bestaande `room_type_counts` op voor deze accommodatie
- Haalt bestaande `room_availability` records op (kamers met toewijzingen)

**Stap 2: Wijzigingen Berekennen**

```typescript
const changes = this.calculateRoomChanges(existingCounts, roomTypeCounts, existingRooms);
```

- Berekent wat er moet veranderen (zie sectie 3)

**Stap 3: Bevestiging Check**

```typescript
const roomsToRemoveWithPilgrims = changes.removals.filter(
  (room) => room.assignments && room.assignments.length > 0,
);

if (roomsToRemoveWithPilgrims.length > 0) {
  return {
    needsConfirmation: true,
    changes: changes,
    affectedRooms: roomsToRemoveWithPilgrims,
    totalAffectedPilgrims: roomsToRemoveWithPilgrims.reduce(
      (sum, room) => sum + (room.assignments?.length || 0),
      0,
    ),
  };
}
```

- Controleert of er kamers verwijderd worden die pelgrims bevatten
- Als ja: retourneert bevestigingsdata (geen database wijzigingen)
- Als nee: gaat door naar stap 4

**Stap 4: Wijzigingen Toepassen**

```typescript
await this.applyRoomChanges(accommodationId, changes, roomTypeCounts);
const result = await this.getByAccommodationId(accommodationId);
return result;
```

- Past wijzigingen toe (zie sectie 4)
- Haalt bijgewerkte data op
- Retourneert resultaat

---

## 3. Helper Functie: `calculateRoomChanges`

**Locatie:** `lib/database.ts`  
**Regel:** 6371-6435

### Functie Doel:

Berekent welke kamers toegevoegd, verwijderd of geüpdatet moeten worden.

### Logica:

**Stap 1: Maps Aanmaken**

```typescript
const existingMap = new Map(existingCounts.map((rc) => [rc.room_type, rc]));
const newMap = new Map(
  newCounts.filter((rtc) => rtc.room_type && rtc.count > 0).map((rtc) => [rtc.room_type, rtc]),
);
const existingRoomCounts = new Map(); // Telt bestaande kamers per type
```

**Stap 2: Additions & Updates Bepalen**

```typescript
for (const [roomType, newCount] of newMap) {
  const existingCount = existingRoomCounts.get(roomType) || 0;

  if (newCount.count > existingCount) {
    // Nieuwe kamers toevoegen
    changes.additions.push({ ...newCount, count: toAdd });
  } else if (newCount.count < existingCount) {
    // Kamers verwijderen
    const roomsToRemove = roomsOfType.slice(newCount.count);
    changes.removals.push(...roomsToRemove);
  }
}
```

**Stap 3: Removals voor Verwijderde Types**

```typescript
for (const [roomType, existingCount] of existingRoomCounts) {
  if (!newMap.has(roomType)) {
    // Alle kamers van dit type verwijderen
    const roomsOfType = existingRooms.filter((room) => room.room_type === roomType);
    changes.removals.push(...roomsOfType);
  }
}
```

**Retourneert:**

```typescript
{
  additions: [...],  // Nieuwe kamers die toegevoegd moeten worden
  removals: [...],   // Kamers die verwijderd moeten worden
  updates: [...]    // Kamers die geüpdatet moeten worden
}
```

---

## 4. Helper Functie: `applyRoomChanges`

**Locatie:** `lib/database.ts`  
**Regel:** 6438-6605

### Functie Doel:

Voert de daadwerkelijke database wijzigingen uit.

### Stap 1: Verwijderingen

**A. Room Assignments Verwijderen**

```typescript
for (const room of changes.removals || []) {
  if (room.assignments && room.assignments.length > 0) {
    for (const assignment of room.assignments) {
      await roomAssignmentService.removePilgrim(assignment.id);
    }
  }
}
```

- Verwijdert alle `room_assignments` voor kamers die verwijderd worden
- Pelgrims worden automatisch "unassigned"

**B. Room Availability Verwijderen**

```typescript
await roomAvailabilityService.delete(room.id);
```

- Verwijdert de `room_availability` record zelf

### Stap 2: Toevoegingen

**A. Nieuwe Kamers Aanmaken**

```typescript
for (const addition of changes.additions || []) {
  const roomCapacity = parseInt(addition.room_type.split('-')[0]); // "2-persoons" → 2

  for (let i = 0; i < addition.count; i++) {
    // Genereer kamernummer (001, 002, etc.)
    let nextRoomNumber = roomNumber.toString().padStart(3, '0');
    while (existingRoomNumbers.has(nextRoomNumber)) {
      roomNumber++;
      nextRoomNumber = roomNumber.toString().padStart(3, '0');
    }

    const roomData = {
      accommodation_id: accommodationId,
      room_number: nextRoomNumber,
      room_type: addition.room_type,
      max_occupancy: roomCapacity,
      is_available: true,
    };

    await roomAvailabilityService.create(roomData);
  }
}
```

- Creëert nieuwe `room_availability` records
- Genereert automatisch kamernummers (001, 002, 003, etc.)
- Berekent `max_occupancy` op basis van kamertype

### Stap 3: Room Type Counts Updaten

**A. Bestaande Records Verwijderen**

```typescript
const { error: deleteError } = await supabase
  .from('room_type_counts')
  .delete()
  .eq('accommodation_id', accommodationId);
```

- Verwijdert alle bestaande `room_type_counts` voor deze accommodatie

**B. Nieuwe Records Toevoegen**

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

## 5. Database Operaties Overzicht

### Tabel: `room_type_counts`

- **DELETE:** Alle bestaande records voor deze `accommodation_id`
- **INSERT:** Nieuwe records met de ingevoerde data

### Tabel: `room_availability`

- **DELETE:** Kamers die verwijderd worden (inclusief alle assignments)
- **INSERT:** Nieuwe kamers die toegevoegd worden

### Tabel: `room_assignments`

- **DELETE:** Toewijzingen van pelgrims aan kamers die verwijderd worden
- **Geen INSERT:** Nieuwe toewijzingen worden gemaakt via automatische kamerindeling

---

## 6. Bevestigingsmodal Flow

### Scenario: Kamers met Pelgrims Worden Verwijderd

**Stap 1: Modal Tonen**

```typescript
setShowRoomRemovalModal(true);
```

- Toont `ConfirmationModal` component
- Toont welke kamers verwijderd worden
- Toont hoeveel pelgrims geraakt worden

**Stap 2: Bevestiging Handler**
**Locatie:** `app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/page.tsx`  
**Regel:** 484-501

```typescript
const handleConfirmRoomRemoval = async () => {
  setShowRoomRemovalModal(false);
  await roomTypeCountsService.confirmRoomChanges(accommodationId, pendingRoomChanges);
  setEditingAvailability(false);
  await loadRoomTypeCounts();
  await loadRoomAvailability();
  setShowConfirmationModal(true);
};
```

**Stap 3: Service Functie**
**Locatie:** `lib/database.ts`  
**Regel:** 6607-6620

```typescript
async confirmRoomChanges(accommodationId: string, confirmationData: any) {
  const changes = confirmationData.changes
  await this.applyRoomChanges(accommodationId, changes, confirmationData.roomTypeCounts)
}
```

- Roept `applyRoomChanges` aan met de bevestigde wijzigingen
- Zelfde logica als bij normale opslag

---

## 7. Automatische Kamerindeling Modal

Na succesvolle opslag wordt een modal getoond:

**Locatie:** `app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/page.tsx`  
**Regel:** 920-929

```typescript
<ConfirmationModal
  isOpen={showConfirmationModal}
  onCancel={handleCancelRoomAssignment}
  onConfirm={handleStartRoomAssignment}
  title="Kamerindeling starten?"
  message="De pelgrims zijn reeds toegevoegd en de kamerbeschikbaarheid is ingevoerd. Wil je nu de automatische kamerverdeling starten op basis van deze gegevens?"
  confirmButtonText="Start"
  cancelButtonText="Later"
/>
```

**Bij Bevestiging:**

- Roept `handleAutomaticRoomAssignment` aan
- Start automatische kamerindeling algoritme
- Zie: `lib/automaticRoomAssignment.ts`

---

## 8. Volledige Call Stack

```
1. User klikt "Opslaan"
   ↓
2. handleSaveAvailability() [page.tsx:330]
   ↓
3. roomTypeCountsService.upsert() [database.ts:6315]
   ↓
4. calculateRoomChanges() [database.ts:6371]
   ↓
5. applyRoomChanges() [database.ts:6438]
   ├─ roomAssignmentService.removePilgrim() [voor elke assignment]
   ├─ roomAvailabilityService.delete() [voor elke te verwijderen kamer]
   ├─ roomAvailabilityService.create() [voor elke nieuwe kamer]
   └─ supabase.from('room_type_counts').delete().insert()
   ↓
6. loadRoomTypeCounts() [page.tsx:229]
   ↓
7. setShowConfirmationModal(true) [page.tsx:369]
```

---

## 9. Belangrijke Veiligheidschecks

### 1. Gearchiveerde Reizen

```typescript
if (trip?.status === 'gearchiveerd') {
  setError('Kamerbeschikbaarheid van gearchiveerde reizen kan niet worden bewerkt');
  return;
}
```

- Voorkomt wijzigingen aan gearchiveerde reizen

### 2. Pelgrims in Te Verwijderen Kamers

```typescript
const roomsToRemoveWithPilgrims = changes.removals.filter(
  (room) => room.assignments && room.assignments.length > 0,
);
```

- Vraagt bevestiging voordat pelgrims uit kamers worden gehaald
- Voorkomt onbedoeld dataverlies

### 3. Data Validatie

```typescript
.filter(rt => rt.type && rt.quantity && parseInt(rt.quantity) > 0)
```

- Filtert lege of ongeldige entries
- Voorkomt database errors

---

## 10. Bestandslocaties Overzicht

| Functie/Component                            | Bestand                                                                          | Regel     |
| -------------------------------------------- | -------------------------------------------------------------------------------- | --------- |
| `handleSaveAvailability`                     | `app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/page.tsx` | 330-374   |
| `handleConfirmRoomRemoval`                   | `app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/page.tsx` | 484-501   |
| `roomTypeCountsService.upsert`               | `lib/database.ts`                                                                | 6315-6368 |
| `roomTypeCountsService.calculateRoomChanges` | `lib/database.ts`                                                                | 6371-6435 |
| `roomTypeCountsService.applyRoomChanges`     | `lib/database.ts`                                                                | 6438-6605 |
| `roomTypeCountsService.confirmRoomChanges`   | `lib/database.ts`                                                                | 6607-6620 |
| `roomAvailabilityService.delete`             | `lib/database.ts`                                                                | ~6815     |
| `roomAvailabilityService.create`             | `lib/database.ts`                                                                | 6758-6783 |
| `roomAssignmentService.removePilgrim`        | `lib/database.ts`                                                                | ~7000     |

---

## 11. Samenvatting

Wanneer je op "Opslaan" klikt in de Kamerbeschikbaarheid sectie:

1. **Frontend:** `handleSaveAvailability` valideert en transformeert de formulierdata
2. **Service:** `roomTypeCountsService.upsert` berekent welke wijzigingen nodig zijn
3. **Logica:** `calculateRoomChanges` bepaalt welke kamers toegevoegd/verwijderd moeten worden
4. **Database:** `applyRoomChanges` voert de wijzigingen uit:
   - Verwijdert kamers (en assignments) die niet meer nodig zijn
   - Voegt nieuwe kamers toe
   - Update `room_type_counts` tabel
5. **Frontend:** Herlaadt data en toont bevestigingsmodal voor automatische kamerindeling

**Veiligheidsfeatures:**

- Voorkomt wijzigingen aan gearchiveerde reizen
- Vraagt bevestiging als pelgrims uit kamers gehaald worden
- Valideert alle input data

**Resultaat:**

- Kamerbeschikbaarheid is opgeslagen
- Nieuwe kamers zijn aangemaakt (indien nodig)
- Oude kamers zijn verwijderd (indien nodig)
- Pelgrims zijn "unassigned" van verwijderde kamers
- Systeem is klaar voor automatische kamerindeling
