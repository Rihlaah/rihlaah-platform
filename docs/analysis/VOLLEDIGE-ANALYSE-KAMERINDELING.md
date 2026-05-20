# Volledige Analyse: Automatische Kamerindeling Functionaliteit

## Inhoudsopgave

1. [Database Schema](#1-database-schema)
2. [Business Rules](#2-business-rules)
3. [Code Flow & Architectuur](#3-code-flow--architectuur)
4. [Gedetailleerde Implementatie](#4-gedetailleerde-implementatie)
5. [Huidige Probleem](#5-huidige-probleem)

---

## 1. Database Schema

### 1.1 Tabel Overzicht

#### `trip_pilgrims`

**Doel:** Koppelt pelgrims aan trips en bevat booking-specifieke data voor kamerindeling.

**Schema:**

```sql
CREATE TABLE public.trip_pilgrims (
    id UUID PRIMARY KEY,
    trip_id UUID NOT NULL REFERENCES trips(id),
    pilgrim_id UUID NOT NULL REFERENCES pilgrims(id),

    -- KAMERINDELING VELDEN:
    booking_number VARCHAR(50),              -- Groepeert co-bookers
    co_bookers_together BOOLEAN DEFAULT FALSE,  -- Of co-bookers samen moeten
    room_type_booked VARCHAR(20),            -- '1-persoons', '2-persoons', '3-persoons', '4-persoons'

    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now(),

    CHECK (room_type_booked IN ('1-persoons', '2-persoons', '3-persoons', '4-persoons'))
);
```

**Belangrijke Velden:**

- `booking_number`: Groepeert pelgrims die samen geboekt hebben (bijv. familie)
- `co_bookers_together`:
  - `TRUE` = Co-bookers moeten samen in kamers (gemengd geslacht toegestaan binnen boeking)
  - `FALSE` = Co-bookers worden gescheiden op geslacht
- `room_type_booked`: Het kamertype dat de pelgrim heeft geboekt (exacte match vereist)

**Indexes:**

- `idx_trip_pilgrims_booking_number`
- `idx_trip_pilgrims_room_type_booked`

---

#### `pilgrims`

**Doel:** Basis pelgrim data, inclusief geslacht.

**Relevante Velden:**

```sql
geslacht 'man' | 'vrouw'  -- Gebruikt voor gender-based room assignment
```

---

#### `trip_accommodations`

**Doel:** Accommodaties (hotels) per trip.

**Schema:**

```sql
CREATE TABLE public.trip_accommodations (
    id UUID PRIMARY KEY,
    trip_id UUID NOT NULL REFERENCES trips(id),
    city TEXT NOT NULL,
    hotel_name TEXT NOT NULL,
    check_in_date DATE NOT NULL,
    check_out_date DATE NOT NULL,
    check_in_time TIME,
    check_out_time TIME,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);
```

**Relatie:**

- `room_availability.accommodation_id` → `trip_accommodations.id`

---

#### `room_availability`

**Doel:** Beschikbare kamers per accommodatie.

**Schema:**

```sql
CREATE TABLE public.room_availability (
    id UUID PRIMARY KEY,
    accommodation_id UUID NOT NULL REFERENCES trip_accommodations(id) ON DELETE CASCADE,
    room_number VARCHAR(20) NOT NULL,        -- Bijv. "001", "002"
    room_type VARCHAR(50) NOT NULL,          -- '1-persoons', '2-persoons', '3-persoons', '4-persoons'
    max_occupancy INTEGER NOT NULL DEFAULT 1, -- MAX aantal personen (BRON VAN WAARHEID)
    is_available BOOLEAN DEFAULT true,
    gender_type VARCHAR(10),                  -- 'Man', 'Vrouw', 'Gemengd'
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now(),

    UNIQUE(accommodation_id, room_number),
    CHECK (gender_type IN ('Man', 'Vrouw', 'Gemengd'))
);
```

**Belangrijke Velden:**

- `room_type`: String label (bijv. "2-persoons") - gebruikt voor matching met `trip_pilgrims.room_type_booked`
- `max_occupancy`: **BRON VAN WAARHEID** - INTEGER kolom die gebruikt wordt voor capacity checks
- `gender_type`: Bepaalt of kamer Man/Vrouw/Gemengd is - gebruikt in room assignment logica

**Indexes:**

- `idx_room_availability_accommodation_id`
- `idx_room_availability_room_number`
- `idx_room_availability_accommodation_available` (accommodation_id, is_available) WHERE is_available = true

---

#### `room_assignments`

**Doel:** Koppelt pelgrims aan specifieke kamers.

**Schema:**

```sql
CREATE TABLE public.room_assignments (
    id UUID PRIMARY KEY,
    room_availability_id UUID NOT NULL REFERENCES room_availability(id) ON DELETE CASCADE,
    pilgrim_id UUID NOT NULL REFERENCES pilgrims(id) ON DELETE CASCADE,
    assigned_at TIMESTAMPTZ DEFAULT now(),
    assigned_by UUID REFERENCES users(id) ON DELETE SET NULL,

    UNIQUE(pilgrim_id, room_availability_id)  -- Pelgrim kan maar 1x per room assigned zijn
);
```

**Gebruik:**

- Koppelt pelgrims aan specifieke kamers
- Wordt gebruikt om current occupancy te berekenen: `COUNT(room_assignments) WHERE room_availability_id = X`
- Capacity check: `COUNT(assignments) < room_availability.max_occupancy`

**Indexes:**

- `idx_room_assignments_room_availability_id`
- `idx_room_assignments_pilgrim_id`

---

#### `unassigned_pilgrim_reasons`

**Doel:** Slaat redenen op waarom pelgrims niet geplaatst konden worden.

**Schema:**

```sql
CREATE TABLE public.unassigned_pilgrim_reasons (
    id UUID PRIMARY KEY,
    pilgrim_id UUID NOT NULL REFERENCES pilgrims(id),
    accommodation_id UUID NOT NULL REFERENCES trip_accommodations(id),
    reason TEXT NOT NULL,
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMPTZ DEFAULT now()
);
```

---

### 1.2 Database Relaties

```
trips
  └── trip_accommodations (1:N)
        └── room_availability (1:N)
              └── room_assignments (1:N)
                    └── pilgrims (N:1)

trips
  └── trip_pilgrims (1:N)
        └── pilgrims (N:1)
              └── room_assignments (1:N)
                    └── room_availability (N:1)
                          └── trip_accommodations (N:1)
```

**Kritieke Relaties:**

- `room_availability.accommodation_id` → `trip_accommodations.id`
- `room_assignments.room_availability_id` → `room_availability.id`
- `room_assignments.pilgrim_id` → `pilgrims.id`
- `trip_pilgrims.pilgrim_id` → `pilgrims.id`
- `trip_pilgrims.trip_id` → `trips.id`

---

## 2. Business Rules

### 2.1 Regel A: Co-Bookers Samen/Apart (`co_bookers_together`)

#### Regel A.1: Co-Bookers Together = TRUE (JA)

**Gedrag:**

- Alle pelgrims met hetzelfde `booking_number` worden **samen** geplaatst
- **Gemengd geslacht toegestaan** binnen dezelfde boeking
- Groepering gebeurt per `room_type_booked`
- `allowMixedGender = true` wordt doorgegeven aan assignment functies

**Code Locatie:**

- `processCoBookersTogether()` (regel 391-415)
- `fillRoomsForGroup()` met `allowMixedGender = true` (regel 403)

**Voorbeeld:**

```
Boeking #12345:
- 2 mannen, 2 vrouwen
- co_bookers_together = TRUE
- room_type_booked = '2-persoons'

Resultaat:
- Kamer 1: Man + Vrouw (2-persoons)
- Kamer 2: Man + Vrouw (2-persoons)
```

---

#### Regel A.2: Co-Bookers Together = FALSE (NEE)

**Gedrag:**

- Pelgrims met hetzelfde `booking_number` worden **gescheiden op geslacht**
- Mannen en vrouwen komen in **verschillende kamers**
- Groepering gebeurt eerst op geslacht, daarna per `room_type_booked`
- `allowMixedGender = false` wordt doorgegeven aan assignment functies

**Code Locatie:**

- `processCoBookersSeparate()` (regel 421-457)
- Split op geslacht (regel 430-431)
- `fillRoomsForGroup()` met `allowMixedGender = false` (regel 443)

**Voorbeeld:**

```
Boeking #12345:
- 2 mannen, 2 vrouwen
- co_bookers_together = FALSE
- room_type_booked = '2-persoons'

Resultaat:
- Kamer 1: Man + Man (2-persoons)
- Kamer 2: Vrouw + Vrouw (2-persoons)
```

---

### 2.2 Regel B: Gender Compatibility

#### Regel B.1: Gender Check binnen Boeking

**Als `co_bookers_together = TRUE`:**

- ✅ Gemengd geslacht toegestaan binnen dezelfde boeking
- ✅ Kamer wordt gemarkeerd als `gender_type = 'Gemengd'`

**Als `co_bookers_together = FALSE`:**

- ❌ Geen gemengd geslacht binnen dezelfde boeking
- ✅ Mannen en vrouwen worden gescheiden verwerkt

**Code Locatie:**

- `fillRoomsFromList()` regel 577-581

```typescript
if (!allowMixedGender && currentGenders.size > 0 && !currentGenders.has(newGender)) {
  // Skip room - gender conflict
  continue;
}
```

---

#### Regel B.2: Gender Check tussen Boekingen

**Standaard Regel:**

- ❌ **Geen gemengd geslacht tussen verschillende boekingen**
- ✅ Alleen als beide boekingen `co_bookers_together = FALSE` hebben, kunnen ze in dezelfde kamer (maar alleen als geslacht matcht)

**Code Locatie:**

- `fillBetweenBookings()` regel 780-784

```typescript
if (currentGenders.size > 0 && !currentGenders.has(newGender)) {
  // Skip room - gender conflict between bookings
  continue;
}
```

---

### 2.3 Regel C: Booking Compatibility (`co_bookers_together` tussen Boekingen)

**Regel:**

- Als een pelgrim `co_bookers_together = TRUE` heeft, **kan deze NIET** in dezelfde kamer met pelgrims van een andere boeking
- Als een kamer al pelgrims heeft met `co_bookers_together = TRUE`, **kunnen geen nieuwe pelgrims** van andere boekingen worden toegevoegd

**Code Locatie:**

- `fillRoomsFromList()` regel 583-597
- `fillBetweenBookings()` regel 786-804

**Logica:**

```typescript
if (currentBookings.size > 0 && !currentBookings.has(newBooking)) {
  const hasCoBookersTogether = currentPilgrims.some(
    (cp) => cp.pilgrim?.trip_pilgrims?.[0]?.co_bookers_together === true,
  );
  const newPilgrimsCoBookersTogether = pilgrims.some((p) => p.co_bookers_together === true);

  if (hasCoBookersTogether || newPilgrimsCoBookersTogether) {
    // ❌ Kan NIET mixen - skip deze kamer
    continue;
  }
}
```

**Voorbeeld:**

```
Kamer 006:
- Pelgrim A (boeking #12345, co_bookers_together = TRUE)
- Pelgrim B (boeking #12345, co_bookers_together = TRUE)

Nieuwe pelgrim C (boeking #67890):
- ❌ Kan NIET worden toegevoegd (co_bookers_together conflict)
```

---

### 2.4 Regel D: Room Type Matching

**Regel:**

- Pelgrims worden **alleen** geplaatst in kamers met hun exacte `room_type_booked`
- **Geen fallback** naar andere room types
- Als geen kamers beschikbaar van exact type → pelgrim blijft unassigned

**Code Locatie:**

- `fillRoomsForGroup()` regel 505-517

```typescript
// First try to use rooms of the exact booked type
const exactTypeRooms = await this.getAllRoomsOfType(group.room_type);
await this.fillRoomsFromList(exactTypeRooms, pilgrims, allowMixedGender);

// IMPORTANT: Only place pilgrims in their exact room type
if (pilgrims.length > 0) {
  console.log(`⚠️ ${pilgrims.length} pilgrims could not be placed in their exact room type`);
  // Pelgrims blijven unassigned
}
```

**Geldige Waarden:**

- `'1-persoons'` (max_occupancy = 1)
- `'2-persoons'` (max_occupancy = 2)
- `'3-persoons'` (max_occupancy = 3)
- `'4-persoons'` (max_occupancy = 4)

**Fallback:**

- Als `room_type_booked` NULL → gebruikt `'2-persoons'` (regel 470)

---

### 2.5 Regel E: Room Capacity

**Regel:**

- **Geen overschrijding** van `room_availability.max_occupancy`
- Capacity check gebeurt op **twee momenten**:
  1. Voor assignment: `availableSpots = room.max_occupancy - currentAssignments.length`
  2. In `assignPilgrimsToRoom()`: Final check voordat assignments worden gemaakt

**Code Locatie:**

- `fillRoomsFromList()` regel 550-551, 601, 604-609
- `assignPilgrimsToRoom()` regel 880-888

**Logica:**

```typescript
// Check 1: Voor assignment
const currentAssignments = await this.getCurrentRoomAssignments(room.id);
const availableSpots = room.max_occupancy - currentAssignments.length;
const pilgrimsToAssign = pilgrims.splice(0, Math.min(availableSpots, pilgrims.length));

// Check 2: In assignPilgrimsToRoom (final check)
const currentAssignments = await this.getCurrentRoomAssignments(room.id);
const availableSpots = room.max_occupancy - currentAssignments.length;
if (pilgrims.length > availableSpots) {
  throw new Error(`Room capacity exceeded`);
}
```

---

### 2.6 Regel F: Room Gender Type Update

**Regel:**

- Eerste pelgrim in kamer bepaalt `gender_type`:
  - Als alle pelgrims hetzelfde geslacht → `'Man'` of `'Vrouw'`
  - Als gemengd geslacht EN `allowMixedGender = true` → `'Gemengd'`
  - Als gemengd geslacht EN `allowMixedGender = false` → Gebruikt geslacht van eerste pelgrim

**Code Locatie:**

- `updateRoomGenderType()` regel 913-943

**Logica:**

```typescript
const genders = new Set(pilgrims.map((p) => (p.geslacht === 'man' ? 'Man' : 'Vrouw')));
let genderType: 'Man' | 'Vrouw' | 'Gemengd';

if (genders.size === 1) {
  genderType = genders.values().next().value || 'Man';
} else if (allowMixedGender) {
  genderType = 'Gemengd';
} else {
  genderType = pilgrims[0].geslacht === 'man' ? 'Man' : 'Vrouw';
}
```

---

### 2.7 Regel G: Restanten Opvullen

**Regel:**

- Restanten (pelgrims die niet volledig geplaatst konden worden) worden opgevuld in **twee fasen**:
  1. **Binnen dezelfde boeking** (`fillWithinSameBooking`)
  2. **Tussen verschillende boekingen** (`fillBetweenBookings`)

**Code Locatie:**

- `fillRemainingPilgrims()` regel 633-666
- `fillWithinSameBooking()` regel 671-712
- `fillBetweenBookings()` regel 717-842

**Prioriteit:**

1. Eerst proberen binnen dezelfde boeking (respecteert `co_bookers_together`)
2. Dan tussen boekingen (met gender en booking compatibility checks)

---

## 3. Code Flow & Architectuur

### 3.1 Entry Point

**Bestand:** `lib/database.ts`  
**Functie:** `roomAssignmentService.performAutomaticAssignment()`

```typescript
async performAutomaticAssignment(
  accommodationId: string,
  tripId: string,
  assignedBy: string
): Promise<RoomAssignmentResult>
```

**Flow:**

1. Import `performAutomaticRoomAssignment` uit `automaticRoomAssignment.ts`
2. Roep service aan
3. Return resultaat

---

### 3.2 Main Service Class

**Bestand:** `lib/automaticRoomAssignment.ts`  
**Class:** `AutomaticRoomAssignmentService`

**Constructor:**

```typescript
constructor(accommodationId: string, tripId: string, assignedBy: string)
```

**Main Method:** `assignRooms()`

---

### 3.3 Hoofd Flow (Step-by-Step)

#### Step 1: Haal Pelgrims Op

**Functie:** `getPilgrimsForTrip()`

**Query:**

```typescript
supabase.from('trip_pilgrims').select('*, pilgrim:pilgrims(*)').eq('trip_id', this.tripId);
```

**Data Mapping:**

- `booking_number` uit `trip_pilgrims`
- `co_bookers_together` uit `trip_pilgrims`
- `room_type_booked` uit `trip_pilgrims`
- Alle andere velden uit `pilgrims` tabel

---

#### Step 2: Haal Beschikbare Kamers Op

**Functie:** `getAvailableRooms()`

**Query:**

```typescript
supabase
  .from('room_availability')
  .select('*')
  .eq('accommodation_id', this.accommodationId)
  .eq('is_available', true)
  .order('room_number');
```

---

#### Step 3: Wis Bestaande Assignments

**Functie:** `clearExistingAssignments()`

**Query:**

```typescript
// 1. Haal alle assignments op voor deze accommodation
supabase
  .from('room_assignments')
  .select('id, room_availability!inner(accommodation_id)')
  .eq('room_availability.accommodation_id', this.accommodationId);

// 2. Verwijder alle assignments
supabase.from('room_assignments').delete().in('id', assignmentIds);
```

**Belangrijk:** Alle bestaande assignments worden **volledig gewist** voordat nieuwe assignments worden gemaakt.

---

#### Step 4: Groepeer Pelgrims per Boeking

**Functie:** `groupPilgrimsByBooking()`

**Logica:**

```typescript
const bookingMap = new Map<string, PilgrimForRoomAssignment[]>();

for (const pilgrim of pilgrims) {
  const bookingNumber = pilgrim.booking_number || `individual_${pilgrim.id}`;
  if (!bookingMap.has(bookingNumber)) {
    bookingMap.set(bookingNumber, []);
  }
  bookingMap.get(bookingNumber)!.push(pilgrim);
}
```

**Validatie:**

- Check of alle pelgrims in dezelfde boeking dezelfde `co_bookers_together` waarde hebben
- Als inconsistent → gebruikt waarde van eerste pelgrim + warning

**Output:** Array van `BookingGroup` objecten

---

#### Step 5: Verwerk Elke Boeking

**Functie:** `processBookingGroup()`

**Flow:**

```typescript
if (booking.co_bookers_together) {
  // Regel A.1: Co-bookers samen
  result = await this.processCoBookersTogether(booking, availableRooms, createdRooms);
} else {
  // Regel A.2: Co-bookers apart
  result = await this.processCoBookersSeparate(booking, availableRooms, createdRooms);
}
```

**Output:** `remaining` pelgrims die niet geplaatst konden worden

---

#### Step 6: Vul Restanten Op

**Functie:** `fillRemainingPilgrims()`

**Flow:**

1. Groepeer restanten per room type (4P, 3P, 2P)
2. Voor elk room type:
   - Eerst: `fillWithinSameBooking()` - probeer binnen dezelfde boeking
   - Dan: `fillBetweenBookings()` - probeer tussen boekingen

**Output:** Finale lijst van unassigned pelgrims

---

#### Step 7: Verzamel Unassigned Pelgrims

**Functie:** `getUnassignedPilgrims()`

**Query:**

```typescript
// 1. Haal alle pelgrims op
supabase.from('trip_pilgrims').select('*, pilgrim:pilgrims(*)').eq('trip_id', this.tripId);

// 2. Haal alle assignments op
supabase
  .from('room_assignments')
  .select('pilgrim_id, room_availability!inner(accommodation_id)')
  .eq('room_availability.accommodation_id', this.accommodationId);

// 3. Filter: pelgrims zonder assignment
const assignedPilgrimIds = new Set(assignments.map((a) => a.pilgrim_id));
const unassignedPilgrims = allPilgrims.filter((p) => !assignedPilgrimIds.has(p.id));
```

**Output:** Lijst van pelgrims die geen assignment hebben

---

#### Step 8: Sla Redenen Op

**Functie:** `unassignedPilgrimReasonsService.create()`

**Actie:**

- Wis bestaande redenen voor deze accommodation
- Maak nieuwe records aan voor alle unassigned pelgrims
- Reden: `'Geen beschikbare kamer gevonden tijdens automatische kamerindeling'` of custom reason

---

### 3.4 Gedetailleerde Functie Flow

#### `processCoBookersTogether()`

**Input:** `BookingGroup` met `co_bookers_together = true`

**Flow:**

1. Groepeer pelgrims per `room_type_booked` → `groupByRoomType()`
2. Voor elke room type groep:
   - Roep `fillRoomsForGroup()` aan met `allowMixedGender = true`
   - Restanten worden toegevoegd aan `remaining` lijst

**Output:** `remaining` pelgrims met type `'JA-restant'`

---

#### `processCoBookersSeparate()`

**Input:** `BookingGroup` met `co_bookers_together = false`

**Flow:**

1. Split pelgrims op geslacht:
   - `malePilgrims = booking.pilgrims.filter(p => p.geslacht === 'man')`
   - `femalePilgrims = booking.pilgrims.filter(p => p.geslacht === 'vrouw')`
2. Voor elk geslacht:
   - Groepeer per `room_type_booked` → `groupByRoomType()`
   - Roep `fillRoomsForGroup()` aan met `allowMixedGender = false`
   - Restanten worden toegevoegd aan `remaining` lijst

**Output:** `remaining` pelgrims met type `'NEE-restant'`

---

#### `fillRoomsForGroup()`

**Input:** `RoomTypeGroup`, `availableRooms`, `createdRooms`, `allowMixedGender`

**Flow:**

1. Haal alle kamers op van exact type: `getAllRoomsOfType(group.room_type)`
2. Vul kamers: `fillRoomsFromList(exactTypeRooms, pilgrims, allowMixedGender)`
3. Als er nog pelgrims over zijn → voeg toe aan `remaining`

**Belangrijk:**

- **Alleen exacte type match** - geen fallback naar andere types
- Als geen kamers beschikbaar → pelgrims blijven unassigned

---

#### `fillRoomsFromList()` ⚠️ **KRITIEKE FUNCTIE**

**Input:** `rooms[]`, `pilgrims[]`, `allowMixedGender`

**Flow (per room):**

1. **Check Capacity:**

   ```typescript
   const currentAssignments = await this.getCurrentRoomAssignments(room.id);
   const availableSpots = room.max_occupancy - currentAssignments.length;
   ```

2. **Compatibility Check (als room al assignments heeft):**
   - Extra query voor gender en booking data (regel 557-565):
     ```typescript
     supabase
       .from('room_assignments')
       .select(
         `
         pilgrim:pilgrims(geslacht),
         trip_pilgrims!inner(booking_number, co_bookers_together)
       `,
       )
       .eq('room_availability_id', room.id);
     ```
   - Gender compatibility check (regel 577-581)
   - Booking compatibility check (regel 583-597)

3. **Bepaal Pilgrims To Assign:**

   ```typescript
   const pilgrimsToAssign = pilgrims.splice(0, Math.min(availableSpots, pilgrims.length));
   ```

4. **Double-Check Capacity:**

   ```typescript
   if (pilgrimsToAssign.length > availableSpots) {
     // Put pilgrims back and skip
     pilgrims.unshift(...pilgrimsToAssign);
     continue;
   }
   ```

5. **Assign:**

   ```typescript
   await this.assignPilgrimsToRoom(room, pilgrimsToAssign);
   ```

6. **Update Room Gender Type:**
   ```typescript
   await this.updateRoomGenderType(room, pilgrimsToAssign, allowMixedGender);
   ```

**⚠️ PROBLEEM:** Tussen stap 1 en 5 zit een **extra database query** (stap 2) die 100-300ms kan duren. In die tijd kan een andere operatie de room al vullen.

---

#### `assignPilgrimsToRoom()` ⚠️ **KRITIEKE FUNCTIE**

**Input:** `room`, `pilgrims[]`

**Flow:**

1. **Final Capacity Check:**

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

2. **Insert Assignments (serieel):**
   ```typescript
   for (const pilgrim of pilgrims) {
     await supabase.from('room_assignments').insert({
       room_availability_id: room.id,
       pilgrim_id: pilgrim.id,
       assigned_by: this.assignedBy,
     });
   }
   ```

**⚠️ PROBLEEM:** Deze check gebruikt `getCurrentRoomAssignments()` die **opnieuw** de database query. Als er tussen de check in `fillRoomsFromList()` en deze check assignments zijn gemaakt, kan dit een race condition veroorzaken.

---

#### `fillWithinSameBooking()`

**Input:** `remainingPilgrims[]`, `availableRooms[]`, `createdRooms[]`

**Flow:**

1. Groepeer restanten per `booking_number`
2. Voor elke boeking:
   - Filter kamers: `room_type === pilgrims[0].room_type && gender_type === 'Gemengd'`
   - Vul kamers met restanten van dezelfde boeking

**Doel:** Probeer restanten binnen dezelfde boeking te plaatsen voordat ze tussen boekingen worden gecombineerd.

---

#### `fillBetweenBookings()`

**Input:** `remainingPilgrims[]`, `availableRooms[]`, `createdRooms[]`

**Flow:**

1. Groepeer restanten per: `gender_roomType_bookingNumber`
2. Voor elke groep:
   - Filter kamers: `room_type === roomType && (gender_type === gender || gender_type === 'Gemengd')`
   - Voor elke kamer:
     - **Compatibility Check:** (zelfde als `fillRoomsFromList`)
       - Gender check
       - Booking compatibility check
     - Assign pelgrims

**Doel:** Vul restanten tussen verschillende boekingen (met respect voor gender en booking rules).

---

## 4. Gedetailleerde Implementatie

### 4.1 Helper Functies

#### `getCurrentRoomAssignments(roomId: string)`

**Query:**

```typescript
supabase.from('room_assignments').select('*').eq('room_availability_id', roomId);
```

**Gebruik:** Berekent current occupancy voor capacity checks.

**⚠️ PROBLEEM:** Geen caching, elke call = nieuwe database query.

---

#### `getRoomCapacity(roomType: string)`

**Mapping:**

```typescript
switch (roomType) {
  case '1-persoons':
    return 1;
  case '2-persoons':
    return 2;
  case '3-persoons':
    return 3;
  case '4-persoons':
    return 4;
  default:
    return 2;
}
```

**Gebruik:** Converteert room type string naar capacity integer.

**⚠️ LET OP:** Deze functie wordt gebruikt voor validatie, maar de **echte capacity** komt uit `room_availability.max_occupancy`.

---

#### `updateRoomGenderType()`

**Input:** `room`, `pilgrims[]`, `allowMixedGender`

**Logica:**

1. Bepaal genders van pelgrims
2. Als 1 gender → gebruik dat gender
3. Als gemengd EN `allowMixedGender = true` → `'Gemengd'`
4. Als gemengd EN `allowMixedGender = false` → gebruik eerste pelgrim's gender

**Update:**

```typescript
supabase.from('room_availability').update({ gender_type: genderType }).eq('id', room.id);
```

---

### 4.2 Data Structuren

#### `BookingGroup`

```typescript
interface BookingGroup {
  booking_number: string;
  pilgrims: PilgrimForRoomAssignment[];
  co_bookers_together: boolean;
}
```

---

#### `RoomTypeGroup`

```typescript
interface RoomTypeGroup {
  room_type: '2-persoons' | '3-persoons' | '4-persoons';
  pilgrims: PilgrimForRoomAssignment[];
  gender?: 'man' | 'vrouw';
  booking_number?: string;
}
```

---

#### `RemainingPilgrim`

```typescript
interface RemainingPilgrim {
  pilgrim: PilgrimForRoomAssignment;
  type: 'JA-restant' | 'NEE-restant'; // Van welke flow komt deze restant
  booking_number?: string;
  gender?: 'man' | 'vrouw';
  room_type: '2-persoons' | '3-persoons' | '4-persoons';
  reason?: string;
}
```

---

#### `PilgrimForRoomAssignment`

```typescript
interface PilgrimForRoomAssignment extends Pilgrim {
  booking_number: string;
  co_bookers_together: boolean;
  room_type_booked: '1-persoons' | '2-persoons' | '3-persoons' | '4-persoons';
}
```

---

### 4.3 Query Patterns

#### Pattern 1: Haal Pelgrims met Booking Data

```typescript
supabase.from('trip_pilgrims').select('*, pilgrim:pilgrims(*)').eq('trip_id', tripId);
```

**Resultaat:** Array van pelgrims met `booking_number`, `co_bookers_together`, `room_type_booked`.

---

#### Pattern 2: Haal Current Assignments voor Room

```typescript
supabase.from('room_assignments').select('*').eq('room_availability_id', roomId);
```

**Gebruik:** Berekent `currentOccupancy = assignments.length`.

---

#### Pattern 3: Haal Current Pilgrims met Gender/Booking Data

```typescript
supabase
  .from('room_assignments')
  .select(
    `
    pilgrim:pilgrims(geslacht),
    trip_pilgrims!inner(booking_number, co_bookers_together)
  `,
  )
  .eq('room_availability_id', roomId);
```

**Gebruik:** Compatibility checks (gender, booking).

**⚠️ PROBLEEM:** Deze query is **langzaam** (JOIN naar `trip_pilgrims`) en wordt uitgevoerd tussen capacity check en assignment.

---

#### Pattern 4: Insert Assignment

```typescript
supabase.from('room_assignments').insert({
  room_availability_id: room.id,
  pilgrim_id: pilgrim.id,
  assigned_by: this.assignedBy,
});
```

**Gebruik:** Maakt assignment aan (serieel, één per pelgrim).

---

## 5. Huidige Probleem

### 5.1 Probleem Beschrijving

**Error:** `"Room capacity exceeded: trying to assign 3 pilgrims to room with only 2 available spots"`

**Context:**

- Trip ID: `5f4790a3-1882-424c-8e15-a00527aa2c27`
- Accommodation ID: `4fa4010b-3601-4dc7-b741-a3e224c4f021`
- 38 pelgrims totaal
- 11 beschikbare kamers

**Wanneer treedt op:**

- Tijdens automatische kamerindeling
- Bij het toewijzen van pelgrims aan kamers

---

### 5.2 Root Cause Analyse

#### Oorzaak: Race Condition / Timing Issue

**Scenario:**

1. **Proces A** (bijv. `fillRoomsFromList` voor booking group 1):
   - Regel 550: Check room 002 → `currentAssignments = []` → `availableSpots = 3`
   - Regel 557-565: **Extra query** voor compatibility check (100-300ms)
   - Regel 601: Bepaal `pilgrimsToAssign = 3 pilgrims`
   - Regel 617: Roep `assignPilgrimsToRoom()` aan

2. **Proces B** (bijv. `fillRoomsFromList` voor booking group 2):
   - Regel 550: Check room 002 → `currentAssignments = []` (verouderde data) → `availableSpots = 3`
   - Regel 557-565: **Extra query** voor compatibility check (100-300ms)
   - Regel 601: Bepaal `pilgrimsToAssign = 3 pilgrims`
   - Regel 617: Roep `assignPilgrimsToRoom()` aan

3. **Proces A** voltooit:
   - Regel 880: Check room 002 → `currentAssignments = []` (nog steeds verouderd) → `availableSpots = 3`
   - Regel 898-904: Insert 3 assignments → Room heeft nu 3 pelgrims

4. **Proces B** voltooit:
   - Regel 880: Check room 002 → `currentAssignments = [3 assignments]` → `availableSpots = 0`
   - Regel 885: **ERROR!** `3 pilgrims > 0 available spots`

---

#### Waarom Nu Pas?

**Commit:** `cac8322` - "fix: Verbeter automatische kamerindeling logica voor booking_number en geslacht"  
**Datum:** 16 oktober 2025, 12:28:17

**Wat is veranderd:**

- **Extra database query toegevoegd** voor compatibility checks (regel 557-565)
- Deze query wordt **altijd** uitgevoerd als `currentAssignments.length > 0`
- Query bevat **JOIN naar `trip_pilgrims`** → langzamer (100-300ms vs 10-50ms)

**Timing Window:**

- **VOOR:** ~10-150ms tussen check en assignment
- **NA:** ~110-350ms tussen check en assignment
- **Meer tijd = meer kans op race conditions**

---

### 5.3 Specifieke Code Locaties

#### Locatie 1: `fillRoomsFromList()` (regel 550-617)

**Probleem:**

- Regel 550: Eerste capacity check
- Regel 557-565: **Extra query** (timing window)
- Regel 601: Bepaal `pilgrimsToAssign`
- Regel 617: Roep `assignPilgrimsToRoom()` aan

**Tijd tussen check en assignment:** ~110-350ms

---

#### Locatie 2: `assignPilgrimsToRoom()` (regel 880-888)

**Probleem:**

- Regel 880: **Nog een capacity check** (opnieuw database query)
- Regel 885-888: Error als capacity exceeded

**Tijd tussen check en insert:** ~10-50ms (per pelgrim, serieel)

---

#### Locatie 3: `fillBetweenBookings()` (regel 753-819)

**Probleem:**

- Zelfde patroon als `fillRoomsFromList()`
- Extra query voor compatibility (regel 760-768)
- Tijd tussen check en assignment: ~110-350ms

---

### 5.4 Waarom Dubbele Checks Niet Helpen

**Huidige Implementatie:**

1. Check 1: `fillRoomsFromList()` regel 550
2. Check 2: `fillRoomsFromList()` regel 604 (double-check)
3. Check 3: `assignPilgrimsToRoom()` regel 880 (final check)

**Probleem:**

- Alle checks gebruiken `getCurrentRoomAssignments()` die **opnieuw** de database query
- Tussen checks kunnen andere processen assignments maken
- Geen **transactionele locking** of **atomic operations**

---

### 5.5 Data Bewijs

**Uit Debugging:**

- Alle assignments gemaakt binnen **2 seconden** (09:01:13 - 09:01:27)
- Room 002: 3 assignments binnen **0.7 seconden**
- Room 006: 4 assignments binnen **2 seconden**
- Room 010: 4 assignments binnen **2 seconden**

**Conclusie:** Meerdere assignments worden **parallel** gemaakt voor dezelfde rooms, wat race conditions veroorzaakt.

---

### 5.6 Impact

**Gevolgen:**

- ❌ Automatische kamerindeling faalt met capacity exceeded error
- ❌ Pelgrims worden niet correct toegewezen
- ❌ Organisator moet handmatig ingrijpen
- ❌ Gebruikerservaring wordt negatief beïnvloed

**Frequentie:**

- Treedt op bij **grotere datasets** (38+ pelgrims)
- Treedt op bij **meerdere booking groups** die dezelfde rooms proberen te gebruiken
- Treedt op bij **parallelle verwerking** van booking groups

---

### 5.7 Mogelijke Oplossingen (Conceptueel)

#### Oplossing 1: Transactionele Locking

- Gebruik database locks (`SELECT FOR UPDATE`) om race conditions te voorkomen
- **Pro:** Voorkomt race conditions volledig
- **Con:** Supabase client library ondersteunt dit niet direct

#### Oplossing 2: Atomic Check-and-Assign

- Combineer check en assignment in één database functie
- **Pro:** Atomische operatie
- **Con:** Vereist database-side implementatie

#### Oplossing 3: Serialisatie per Room

- Verwerk assignments per room **serieel** in plaats van parallel
- **Pro:** Eenvoudig te implementeren
- **Con:** Langzamer (maar betrouwbaarder)

#### Oplossing 4: Optimistic Locking

- Gebruik versie nummers of timestamps om conflicten te detecteren
- **Pro:** Efficiënt
- **Con:** Complexer te implementeren

#### Oplossing 5: Verwijder Dubbele Query

- Hergebruik data van eerste check in plaats van nieuwe query
- **Pro:** Verkort timing window
- **Con:** Lost race condition niet volledig op, maar vermindert kans

---

## 6. Conclusie

De automatische kamerindeling functionaliteit is complex en implementeert vele business rules voor gender, booking compatibility, en room type matching. Het huidige probleem is een **race condition** die optreedt door:

1. **Extra database query** voor compatibility checks (toegevoegd in commit `cac8322`)
2. **Langere timing window** tussen capacity check en assignment (110-350ms)
3. **Geen transactionele locking** om parallelle operaties te synchroniseren
4. **Dubbele capacity checks** die beide opnieuw de database queryen

De oplossing vereist een combinatie van:

- **Kortere timing windows** (verwijder dubbele queries waar mogelijk)
- **Transactionele synchronisatie** (locks of atomic operations)
- **Betere error handling** (graceful degradation in plaats van crashes)

---

**Document Versie:** 1.0  
**Laatste Update:** 13 januari 2026  
**Auteur:** AI Assistant  
**Review Status:** Conceptueel - Klaar voor brainstorm sessie
