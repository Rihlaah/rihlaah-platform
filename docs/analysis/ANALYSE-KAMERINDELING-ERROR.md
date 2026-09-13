# Analyse: Room Capacity Exceeded Error

## Probleem

Error: `"Room capacity exceeded: trying to assign 3 pilgrims to room with only 2 available spots"`

**Context:**

- Trip ID: `5f4790a3-1882-424c-8e15-a00527aa2c27`
- Accommodation ID: `4fa4010b-3601-4dc7-b741-a3e224c4f021`

## Code Flow Analyse

### 1. Error Locatie

**Bestand:** `lib/automaticRoomAssignment.ts`  
**Functie:** `assignPilgrimsToRoom` (regel 875-911)  
**Check:** Regel 885-888

```typescript
const currentAssignments = await this.getCurrentRoomAssignments(room.id);
const currentOccupancy = currentAssignments.length;
const availableSpots = room.max_occupancy - currentOccupancy;

if (pilgrims.length > availableSpots) {
  throw new Error(
    `Room capacity exceeded: trying to assign ${pilgrims.length} pilgrims to room with only ${availableSpots} available spots`,
  );
}
```

### 2. Waar wordt `assignPilgrimsToRoom` aangeroepen?

#### A. `fillRoomsFromList` (regel 537-628)

```typescript
// Regel 550-551: Berekent availableSpots
const currentAssignments = await this.getCurrentRoomAssignments(room.id);
const availableSpots = room.max_occupancy - currentAssignments.length;

// Regel 601: Berekent pilgrimsToAssign
const pilgrimsToAssign = pilgrims.splice(0, Math.min(availableSpots, pilgrims.length));

// Regel 617: Roept assignPilgrimsToRoom aan
await this.assignPilgrimsToRoom(room, pilgrimsToAssign);
```

**Mogelijk probleem:** Tussen regel 551 en 617 kan de room al zijn veranderd door:

- Een andere async operatie
- Een race condition
- Verouderde data in `getCurrentRoomAssignments`

#### B. `fillBetweenBookings` (regel 717-712)

```typescript
// Regel 703-704: Berekent availableSpots
const currentAssignments = await this.getCurrentRoomAssignments(room.id);
const availableSpots = room.max_occupancy - currentAssignments.length;

// Regel 707: Berekent pilgrimsToAssign
const pilgrimsToAssign = pilgrims.splice(0, Math.min(availableSpots, pilgrims.length));

// Regel 708: Roept assignPilgrimsToRoom aan
await this.assignPilgrimsToRoom(
  room,
  pilgrimsToAssign.map((p) => p.pilgrim),
);
```

**Mogelijk probleem:** Zelfde timing issue als hierboven.

#### C. `fillRemainingPilgrims` (regel 633-712)

```typescript
// Regel 818: Directe aanroep zonder capacity check
await this.assignPilgrimsToRoom(room, validPilgrims);
```

**⚠️ KRITIEK:** Deze aanroep heeft GEEN capacity check vooraf!

### 3. Mogelijke Oorzaken

#### Oorzaak 1: Race Condition / Timing Issue

**Scenario:**

1. Functie A berekent `availableSpots = 2` (room heeft max_occupancy = 2, 0 current)
2. Functie B berekent ook `availableSpots = 2` (voor dezelfde room)
3. Functie A wijst 2 pilgrims toe → room heeft nu 2 pilgrims
4. Functie B probeert nog steeds 2 pilgrims toe te wijzen → ERROR (room is al vol)

**Waarom dit kan gebeuren:**

- `getCurrentRoomAssignments` haalt data op VOORDAT assignments worden gemaakt
- Tussen de check en de insert kan een andere operatie de room al vullen
- Geen transactionele locking

#### Oorzaak 2: Verkeerde Capacity Berekening

**Scenario:**

- Room heeft `max_occupancy = 2`
- Er zijn al 1 pelgrim toegewezen
- `availableSpots = 2 - 1 = 1`
- Maar er worden 3 pilgrims doorgegeven

**Waarom dit kan gebeuren:**

- `getCurrentRoomAssignments` geeft verouderde data terug
- Er zijn oude assignments die niet worden meegenomen
- De room heeft een verkeerde `max_occupancy` waarde

#### Oorzaak 3: Geen Capacity Check in `fillRemainingPilgrims`

**Scenario:**

- Regel 818 roept `assignPilgrimsToRoom` aan zonder voorafgaande capacity check
- `validPilgrims` kan meer pilgrims bevatten dan de room capaciteit

### 4. Debugging Stappen

#### Stap 1: Check Room Data

```sql
-- Check room max_occupancy
SELECT id, room_number, room_type, max_occupancy, is_available
FROM room_availability
WHERE accommodation_id = '4fa4010b-3601-4dc7-b741-a3e224c4f021';

-- Check current assignments voor deze room
SELECT COUNT(*) as current_occupancy
FROM room_assignments
WHERE room_availability_id = '4fa4010b-3601-4dc7-b741-a3e224c4f021';
```

#### Stap 2: Check Pilgrims Data

```sql
-- Check hoeveel pilgrims er zijn voor deze accommodation
-- Let op: accommodation_id is een trip_accommodations.id, niet een room_availability.id
SELECT COUNT(*) as total_pilgrims
FROM trip_pilgrims tp
INNER JOIN trip_accommodations ta ON tp.trip_id = ta.trip_id
WHERE ta.id = '4fa4010b-3601-4dc7-b741-a3e224c4f021'
  AND tp.trip_id = '5f4790a3-1882-424c-8e15-a00527aa2c27';
```

#### Stap 3: Check Room Assignments History

```sql
-- Check alle assignments voor deze accommodation
SELECT
  ra.room_availability_id,
  ra.pilgrim_id,
  ra.assigned_at,
  ra.assigned_by,
  rv.room_number,
  rv.max_occupancy,
  rv.room_type
FROM room_assignments ra
INNER JOIN room_availability rv ON ra.room_availability_id = rv.id
WHERE rv.accommodation_id = '4fa4010b-3601-4dc7-b741-a3e224c4f021'
ORDER BY ra.assigned_at DESC;
```

#### Stap 4: Check voor Duplicate Assignments

```sql
-- Check of er duplicate assignments zijn (pilgrim in meerdere rooms)
SELECT
  pilgrim_id,
  COUNT(*) as assignment_count
FROM room_assignments ra
INNER JOIN room_availability rv ON ra.room_availability_id = rv.id
WHERE rv.accommodation_id = '4fa4010b-3601-4dc7-b741-a3e224c4f021'
GROUP BY pilgrim_id
HAVING COUNT(*) > 1;
```

### 5. Aanbevolen Fixes

#### Fix 1: Transactionele Locking

- Gebruik database locks (SELECT FOR UPDATE) om race conditions te voorkomen
- Of gebruik een queue systeem voor assignments

#### Fix 2: Double-Check in `assignPilgrimsToRoom`

- De check is al aanwezig, maar misschien moet deze eerder gebeuren
- Of de check moet worden uitgevoerd VOORDAT pilgrims worden doorgegeven

#### Fix 3: Capacity Check in `fillRemainingPilgrims`

- Voeg een capacity check toe VOORDAT `assignPilgrimsToRoom` wordt aangeroepen
- Regel 818 heeft geen check - dit moet worden toegevoegd

#### Fix 4: Betere Logging

- Log `room.max_occupancy`, `currentOccupancy`, `availableSpots`, en `pilgrims.length` VOORDAT de check
- Dit helpt bij het debuggen van toekomstige problemen

### 6. Specifieke Check voor deze Error

Voor trip `5f4790a3-1882-424c-8e15-a00527aa2c27` en accommodation `4fa4010b-3601-4dc7-b741-a3e224c4f021`:

1. **Check room max_occupancy:**
   - Is deze room echt een 2-persoons kamer?
   - Of is `max_occupancy` verkeerd ingesteld?

2. **Check current assignments:**
   - Zijn er al assignments voor deze room?
   - Zijn deze assignments correct?

3. **Check welke functie de error veroorzaakt:**
   - Komt deze van `fillRoomsFromList`?
   - Of van `fillRemainingPilgrims` (regel 818)?
   - Of van `fillBetweenBookings`?

4. **Check voor race conditions:**
   - Wordt de automatische kamerindeling meerdere keren tegelijk aangeroepen?
   - Zijn er andere processen die assignments maken?
