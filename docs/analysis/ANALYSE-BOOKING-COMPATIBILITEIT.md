# Volledige Technische Analyse: Booking Flow Compatibiliteit

**Datum:** 2025-02-24  
**Doel:** Volledige analyse van bestaande flows om te garanderen dat nieuwe online booking functionaliteit volledig compatibel is met:

- Automatische groepsindeling
- Automatische kamerindeling
- Bestaande booking_number logica
- Bestaande co_bookers_together logica
- Bestaande room_type_booked logica

---

## 📊 STAP 1: Analyseer Alle Tabellen en Kolommen

### 1.1 `trip_pilgrims` Tabel

**Schema:**

```sql
CREATE TABLE public.trip_pilgrims (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trip_id UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
    pilgrim_id UUID NOT NULL REFERENCES pilgrims(id) ON DELETE CASCADE,
    groep_naam TEXT,  -- Optional group assignment
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    booking_number VARCHAR(50),  -- Added via add-room-assignment-fields.sql
    co_bookers_together BOOLEAN DEFAULT FALSE,  -- Added via add-room-assignment-fields.sql
    room_type_booked VARCHAR(20) CHECK (room_type_booked IN ('1-persoons', '2-persoons', '3-persoons', '4-persoons')),  -- Added via add-room-assignment-fields.sql
    UNIQUE(trip_id, pilgrim_id)
);
```

**Kolommen en Gebruik:**

| Kolom                 | Type        | Verplicht | Default             | Gebruik                                                                                                                                                                                     |
| --------------------- | ----------- | --------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                  | UUID        | ✅        | `gen_random_uuid()` | Primary key                                                                                                                                                                                 |
| `trip_id`             | UUID        | ✅        | -                   | Foreign key naar `trips.id`                                                                                                                                                                 |
| `pilgrim_id`          | UUID        | ✅        | -                   | Foreign key naar `pilgrims.id`                                                                                                                                                              |
| `groep_naam`          | TEXT        | ❌        | `NULL`              | **Groepsindeling:** Wordt gebruikt door `group_pilgrims` tabel (indirect via `groups.group_name`)                                                                                           |
| `created_at`          | TIMESTAMPTZ | ✅        | `now()`             | Timestamp                                                                                                                                                                                   |
| `booking_number`      | VARCHAR(50) | ❌        | `NULL`              | **Kamerindeling + Groepsindeling:** Koppelt co-bookers samen. Wordt gebruikt door: `automaticRoomAssignment.ts` (regel 331), `groupService.autoAssignPilgrimsWithBookingLogic` (regel 5651) |
| `co_bookers_together` | BOOLEAN     | ❌        | `FALSE`             | **Kamerindeling:** Bepaalt of co-bookers samen in kamers willen. Wordt gebruikt door: `automaticRoomAssignment.ts` (regel 341, 591, 794)                                                    |
| `room_type_booked`    | VARCHAR(20) | ❌        | `NULL`              | **Kamerindeling:** Het kamertype dat de pelgrim heeft geboekt. Wordt gebruikt door: `automaticRoomAssignment.ts` (regel 470, 502, 693)                                                      |

**Indexes:**

- `idx_trip_pilgrims_trip_id` - Performance voor trip queries
- `idx_trip_pilgrims_pilgrim_id` - Performance voor pilgrim queries
- `idx_trip_pilgrims_booking_number` - Performance voor booking grouping
- `idx_trip_pilgrims_room_type_booked` - Performance voor room type filtering

**Constraints:**

- `UNIQUE(trip_id, pilgrim_id)` - Voorkomt duplicate entries
- `CHECK (room_type_booked IN ('1-persoons', '2-persoons', '3-persoons', '4-persoons'))` - Valideert room type

---

### 1.2 `pilgrims` Tabel

**Belangrijkste Kolommen voor Booking Flow:**

| Kolom                  | Type | Verplicht | Gebruik in Booking                                          |
| ---------------------- | ---- | --------- | ----------------------------------------------------------- |
| `id`                   | UUID | ✅        | Primary key, wordt gekoppeld aan `trip_pilgrims.pilgrim_id` |
| `auth_user_id`         | UUID | ❌        | Voor authenticatie (kan NULL zijn bij online booking)       |
| `organisatie_id`       | UUID | ✅        | Multi-tenant isolatie                                       |
| `voornaam`             | TEXT | ✅        | **Verplicht** voor booking                                  |
| `achternaam`           | TEXT | ✅        | **Verplicht** voor booking                                  |
| `geboortedatum`        | DATE | ✅        | **Verplicht** voor booking                                  |
| `geslacht`             | TEXT | ✅        | **Verplicht** voor kamerindeling (man/vrouw)                |
| `email`                | TEXT | ✅        | **Verplicht** voor booking (uniek per organisatie)          |
| `mobiel`               | TEXT | ✅        | **Verplicht** voor booking                                  |
| `nationaliteit`        | TEXT | ❌        | **Optioneel** (nullable gemaakt voor booking module)        |
| `paspoortnummer`       | TEXT | ❌        | **Optioneel** (nullable gemaakt voor booking module)        |
| `paspoort_vervaldatum` | DATE | ❌        | **Optioneel** (nullable gemaakt voor booking module)        |
| `visum_status`         | TEXT | ❌        | **Optioneel** (nullable gemaakt voor booking module)        |
| `noodcontact_*`        | TEXT | ❌        | **Optioneel** (nullable gemaakt voor booking module)        |

**Belangrijk:** Veel kolommen zijn nullable gemaakt specifiek voor de booking module (zie `migrations/create-booking-module-tables.sql`).

---

### 1.3 `room_availability` Tabel

**Schema:**

```sql
CREATE TABLE public.room_availability (
    id UUID PRIMARY KEY,
    accommodation_id UUID NOT NULL REFERENCES trip_accommodations(id),
    room_number VARCHAR(20) NOT NULL,
    room_type VARCHAR(50) NOT NULL,  -- e.g., '2-persoons', '3-persoons'
    max_occupancy INTEGER NOT NULL DEFAULT 1,  -- **BRON VAN WAARHEID voor occupancy**
    is_available BOOLEAN DEFAULT true,
    gender_type VARCHAR(10) CHECK (gender_type IN ('Man', 'Vrouw', 'Gemengd')),
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now(),
    UNIQUE(accommodation_id, room_number)
);
```

**Belangrijkste Kolommen:**

| Kolom           | Gebruik                                                                                         |
| --------------- | ----------------------------------------------------------------------------------------------- |
| `room_type`     | String label (bijv. "2-persoons") - gebruikt voor matching met `trip_pilgrims.room_type_booked` |
| `max_occupancy` | **BRON VAN WAARHEID** - INTEGER kolom die gebruikt wordt voor capacity checks                   |
| `gender_type`   | Bepaalt of kamer Man/Vrouw/Gemengd is - gebruikt in room assignment logica                      |

---

### 1.4 `room_type_counts` Tabel

**Schema:**

```sql
CREATE TABLE public.room_type_counts (
    id UUID PRIMARY KEY,
    accommodation_id UUID NOT NULL REFERENCES trip_accommodations(id),
    room_type VARCHAR(50) NOT NULL,  -- e.g., '2-persoons', '3-persoons'
    count INTEGER NOT NULL DEFAULT 0,  -- Aantal kamers van dit type
    remarks TEXT,
    price_per_person NUMERIC,  -- **Toegevoegd voor booking module**
    is_bookable BOOLEAN DEFAULT true,  -- **Toegevoegd voor booking module**
    price_label TEXT,  -- **Toegevoegd voor booking module**
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now(),
    UNIQUE(accommodation_id, room_type)
);
```

**Belangrijk:**

- `room_type` wordt gebruikt voor matching, maar bevat **GEEN occupancy data**
- Occupancy komt uit `room_availability.max_occupancy`
- `price_per_person` wordt gebruikt voor prijsberekening in booking flow

---

### 1.5 `room_assignments` Tabel

**Schema:**

```sql
CREATE TABLE public.room_assignments (
    id UUID PRIMARY KEY,
    room_availability_id UUID NOT NULL REFERENCES room_availability(id),
    pilgrim_id UUID NOT NULL REFERENCES pilgrims(id),
    assigned_at TIMESTAMPTZ DEFAULT now(),
    assigned_by UUID REFERENCES users(id),
    UNIQUE(pilgrim_id, room_availability_id)
);
```

**Gebruik:**

- Koppelt pelgrims aan specifieke kamers
- Wordt gebruikt om current occupancy te berekenen: `COUNT(room_assignments) WHERE room_availability_id = X`
- Capacity check: `COUNT(assignments) < room_availability.max_occupancy`

---

### 1.6 `groups` Tabel

**Schema:**

```sql
CREATE TABLE public.groups (
    id UUID PRIMARY KEY,
    trip_id UUID NOT NULL REFERENCES trips(id),
    group_name TEXT NOT NULL,  -- e.g., "Groep 1", "Groep 2"
    max_pilgrims INTEGER NOT NULL DEFAULT 15,
    guide_id UUID REFERENCES guides(id),
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);
```

**Belangrijk:**

- `max_pilgrims` komt uit `trips.max_groepsgrootte` of `trip_settings.max_groepsgrootte` (default: 15)
- Groepen worden automatisch aangemaakt door `groupService.getNextAvailableGroup()`

---

### 1.7 `group_pilgrims` Tabel

**Schema:**

```sql
CREATE TABLE public.group_pilgrims (
    id UUID PRIMARY KEY,
    group_id UUID NOT NULL REFERENCES groups(id),
    pilgrim_id UUID NOT NULL REFERENCES pilgrims(id),
    created_at TIMESTAMPTZ DEFAULT now(),
    UNIQUE(group_id, pilgrim_id)
);
```

**Gebruik:**

- Koppelt pelgrims aan groepen
- Wordt gebruikt om group size te berekenen: `COUNT(group_pilgrims) WHERE group_id = X`

---

### 1.8 `bookings` Tabel (Nieuw - Booking Module)

**Schema:**

```sql
CREATE TABLE public.bookings (
    id UUID PRIMARY KEY,
    booking_number TEXT NOT NULL UNIQUE,  -- **MOET overeenkomen met trip_pilgrims.booking_number**
    organisation_id UUID NOT NULL REFERENCES organisaties(id),
    trip_id UUID NOT NULL REFERENCES trips(id),
    main_pilgrim_id UUID REFERENCES pilgrims(id),  -- Hoofdboeker
    pilgrims_count INTEGER NOT NULL,
    total_amount NUMERIC NOT NULL,
    rooms_amount NUMERIC NOT NULL,
    extras_amount NUMERIC NOT NULL,
    room_selection JSONB NOT NULL,  -- Snapshot van gekozen kamers
    extras_selection JSONB,
    payment_method TEXT NOT NULL,
    booking_status TEXT NOT NULL,  -- pending, confirmed, cancelled
    payment_status TEXT NOT NULL,  -- unpaid, awaiting_payment, deposit_paid, paid, failed
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);
```

**Belangrijk:**

- `booking_number` moet **exact overeenkomen** met `trip_pilgrims.booking_number`
- `main_pilgrim_id` verwijst naar de hoofdboeker in `pilgrims` tabel

---

### 1.9 `booking_pilgrims` Tabel (Nieuw - Booking Module)

**Schema:**

```sql
CREATE TABLE public.booking_pilgrims (
    id UUID PRIMARY KEY,
    booking_id UUID NOT NULL REFERENCES bookings(id),
    pilgrim_id UUID REFERENCES pilgrims(id),  -- NULL totdat after-booking flow
    type TEXT NOT NULL CHECK (type IN ('main', 'additional')),
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    birthdate DATE,
    gender TEXT,
    email TEXT,
    phone TEXT,
    preferred_roomtype TEXT,  -- **MOET overeenkomen met trip_pilgrims.room_type_booked**
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);
```

**Belangrijk:**

- `preferred_roomtype` moet **exact overeenkomen** met `trip_pilgrims.room_type_booked`
- `pilgrim_id` is NULL totdat after-booking flow pelgrims aanmaakt

---

## 📋 STAP 2: Documenteer Huidige Flows

### 2.1 Handmatige Pelgrim Toevoeging

**Flow:**

1. Organisator selecteert bestaande pelgrim uit lijst
2. API call: `POST /api/trips/[tripId]/pilgrims`
3. Code: `app/api/trips/[tripId]/pilgrims/route.ts` (regel 100-108)

**Database Acties:**

```typescript
// Insert in trip_pilgrims (MINIMAAL)
await supabaseAdmin.from('trip_pilgrims').insert({
  trip_id: tripId,
  pilgrim_id: pilgrimId,
  // booking_number: NULL
  // co_bookers_together: FALSE (default)
  // room_type_booked: NULL
});
```

**Side Effects:**

- ✅ Triggers: `update_pilgrim_status_for_user()` RPC call (regel 118-137)
- ❌ **GEEN automatische groepsindeling** (moet handmatig via refresh-groups endpoint)
- ❌ **GEEN automatische kamerindeling** (moet handmatig via room assignment UI)

**Verplichte Velden:**

- `trip_id` ✅
- `pilgrim_id` ✅
- Alle andere velden zijn optioneel

---

### 2.2 Excel Import Flow

**Flow:**

1. Organisator upload Excel bestand
2. API call: `POST /api/import/pilgrims`
3. Code: `app/api/import/pilgrims/route.ts` (regel 269-1021)

**Stappen:**

#### Stap 1: Parse Excel

- Leest Excel bestand
- Valideert kolommen
- Converteert datums

#### Stap 2: Create/Update Auth Users

- Maakt auth.users aan voor nieuwe emails
- Of gebruikt bestaande auth.users

#### Stap 3: Create/Update Pilgrims

- Maakt pilgrims records aan
- Of update bestaande pilgrims

#### Stap 4: Create/Update Trip Links

**Code:** Regel 769-775

```typescript
const linksToCreate = pilgrimIdsForLinks.map(({ pilgrimId, row }) => ({
  trip_id: tripId,
  pilgrim_id: pilgrimId,
  booking_number: row.booking_number || null, // ✅ UIT EXCEL
  co_bookers_together: normalizeBoolean(row.co_bookers_together), // ✅ UIT EXCEL
  room_type_booked: row.room_type_booked || null, // ✅ UIT EXCEL
}));
```

**Belangrijk:**

- ✅ `booking_number` komt uit Excel kolom
- ✅ `co_bookers_together` komt uit Excel kolom (ja/nee → boolean)
- ✅ `room_type_booked` komt uit Excel kolom

#### Stap 5: Update Existing Links

**Code:** Regel 846-860

```typescript
// Update bestaande trip_pilgrims records
const updateData: any = {};
if (row.booking_number) updateData.booking_number = row.booking_number;
if (row.co_bookers_together !== undefined)
  updateData.co_bookers_together = normalizeBoolean(row.co_bookers_together);
if (row.room_type_booked) updateData.room_type_booked = row.room_type_booked;
```

#### Stap 6: Auto-Assign to Groups

**Code:** Regel 899-936

```typescript
// Automatisch groepsindeling
const allPilgrimIds = allTripPilgrims.map((tp) => tp.pilgrim_id);
groupAssignments = await groupService.autoAssignPilgrimsWithBookingLogic(
  tripId,
  allPilgrimIds,
  maxGroupSize,
  true,
);
```

**Side Effects:**

- ✅ Triggers: `update_pilgrim_status_for_user()` voor elke nieuwe link
- ✅ **Automatische groepsindeling** via `autoAssignPilgrimsWithBookingLogic()`
- ❌ **GEEN automatische kamerindeling** (moet handmatig)

**Verplichte Velden:**

- `trip_id` ✅
- `pilgrim_id` ✅ (via email lookup)
- `booking_number` ❌ (optioneel, maar gebruikt voor groepsindeling)
- `co_bookers_together` ❌ (optioneel, default FALSE)
- `room_type_booked` ❌ (optioneel)

---

### 2.3 Booking Number Generatie en Gebruik

**Huidige Implementatie:**

#### In Excel Import:

- Booking number komt **direct uit Excel** kolom
- Geen automatische generatie
- Format: Vrij (bijv. "BOOK001", "FAMILY_SMITH_2025")

#### In Automatic Room Assignment:

**Code:** `lib/automaticRoomAssignment.ts` (regel 331)

```typescript
const bookingNumber = pilgrim.booking_number || `individual_${pilgrim.id}`;
```

- Als `booking_number` NULL is → gebruikt `individual_{pilgrim_id}` als fallback
- Dit zorgt ervoor dat elke pelgrim zonder booking_number in een eigen "booking group" komt

#### In Group Assignment:

**Code:** `lib/database.ts` (regel 5650-5658)

```typescript
for (const tripPilgrim of tripPilgrims) {
  if (tripPilgrim.booking_number && tripPilgrim.booking_number.trim() !== '') {
    // Groepeer per booking_number
    bookingGroups.get(tripPilgrim.booking_number)!.push(tripPilgrim.pilgrim_id);
  } else {
    // Pelgrims zonder booking_number worden apart behandeld
    unassignedPilgrims.push(tripPilgrim.pilgrim_id);
  }
}
```

**Belangrijk:**

- ✅ Booking number wordt gebruikt om pelgrims te groeperen
- ✅ Pelgrims met zelfde `booking_number` worden bij elkaar gehouden in groepen
- ✅ Pelgrims zonder `booking_number` worden individueel toegewezen

**Nieuwe Booking Module:**

- Booking number wordt gegenereerd via `generateBookingNumberForOrganisation()`
- Format: `BOOKING-{trip.reiscode}-{increment}` (global per organisatie)
- **MOET** worden opgeslagen in `bookings.booking_number` EN `trip_pilgrims.booking_number`

---

### 2.4 `co_bookers_together` Gebruik

**Huidige Implementatie:**

#### In Automatic Room Assignment:

**Code:** `lib/automaticRoomAssignment.ts` (regel 341, 372-380, 391-415)

**Logica:**

```typescript
// Regel 341: Valideer consistentie binnen booking
const coBookersTogether = pilgrims[0]?.co_bookers_together || false;
const inconsistentPilgrims = pilgrims.filter((p) => p.co_bookers_together !== coBookersTogether);

if (inconsistentPilgrims.length > 0) {
  console.warn(
    `⚠️ Warning: Pilgrims in booking ${booking_number} have inconsistent co_bookers_together values. Using ${coBookersTogether} for all.`,
  );
}
```

**Regel 372-380: Process Co-Bookers Together (JA)**

```typescript
if (booking.co_bookers_together) {
  // Rule A.1: Co-bookers together = JA
  // → Groepeer per room_type, plaats samen (gemengd geslacht toegestaan)
  const result = await this.processCoBookersTogether(booking, availableRooms, createdRooms);
}
```

**Regel 418-425: Process Co-Bookers Separate (NEE)**

```typescript
else {
  // Rule A.2: Co-bookers together = NEE
  // → Splits op geslacht, plaats apart
  const result = await this.processCoBookersSeparate(booking, availableRooms, createdRooms)
}
```

**Regel 583-597: Booking Compatibility Check**

```typescript
// Check booking compatibility - only allow different bookings if co_bookers_together is false
if (currentBookings.size > 0 && !currentBookings.has(newBooking)) {
  const hasCoBookersTogether = (currentPilgrims || []).some(
    (cp: any) => cp.pilgrim?.trip_pilgrims?.[0]?.co_bookers_together === true,
  );

  const newPilgrimsCoBookersTogether = pilgrims.some((p) => p.co_bookers_together === true);

  if (hasCoBookersTogether || newPilgrimsCoBookersTogether) {
    // ❌ Kan NIET mixen - skip deze kamer
    continue;
  }
}
```

**Belangrijk:**

- ✅ `co_bookers_together = TRUE` → Co-bookers worden samen geplaatst (gemengd geslacht toegestaan binnen boeking)
- ✅ `co_bookers_together = FALSE` → Co-bookers worden gescheiden op geslacht
- ✅ `co_bookers_together = TRUE` → Voorkomt dat verschillende boekingen in dezelfde kamer komen
- ⚠️ Als inconsistent binnen booking → gebruikt waarde van eerste pelgrim

**Default:**

- `FALSE` (via database default)

---

### 2.5 `room_type_booked` Gebruik

**Huidige Implementatie:**

#### In Automatic Room Assignment:

**Code:** `lib/automaticRoomAssignment.ts` (regel 463-485, 502, 505-532)

**Regel 463-485: Group by Room Type**

```typescript
private groupByRoomType(pilgrims: PilgrimForRoomAssignment[]): RoomTypeGroup[] {
  const groups = new Map<string, PilgrimForRoomAssignment[]>()

  for (const pilgrim of pilgrims) {
    const roomType = pilgrim.room_type_booked || '2-persoons'  // ⚠️ Fallback naar 2-persoons
    if (!groups.has(roomType)) {
      groups.set(roomType, [])
    }
    groups.get(roomType)!.push(pilgrim)
  }
}
```

**Regel 502: Get Room Capacity**

```typescript
const roomCapacity = this.getRoomCapacity(group.room_type);
```

**Regel 505-532: Fill Rooms for Group**

```typescript
// First try to use rooms of the exact booked type
const exactTypeRooms = await this.getAllRoomsOfType(group.room_type);

// Fill exact type rooms first
await this.fillRoomsFromList(exactTypeRooms, pilgrims, allowMixedGender);

// IMPORTANT: Only place pilgrims in their exact room type
// If no exact room type is available, pilgrims should remain unassigned
if (pilgrims.length > 0) {
  console.log(
    `⚠️ ${pilgrims.length} pilgrims could not be placed in their exact room type (${group.room_type}) - will be marked as unassigned`,
  );
}
```

**Belangrijk:**

- ✅ `room_type_booked` bepaalt welk kamertype wordt gebruikt
- ✅ **Alleen exacte type match** - geen fallback naar andere types
- ✅ Als geen kamers beschikbaar van exact type → pelgrim blijft unassigned
- ⚠️ Fallback: Als `room_type_booked` NULL → gebruikt `'2-persoons'`

**Geldige Waarden:**

- `'1-persoons'` (toegevoegd via `add-1-persoons-room-type.sql`)
- `'2-persoons'`
- `'3-persoons'`
- `'4-persoons'`

**Matching:**

- `trip_pilgrims.room_type_booked` wordt vergeleken met `room_availability.room_type` (string matching)

---

### 2.6 Automatische Groepsindeling

**Service:** `groupService.autoAssignPilgrimsWithBookingLogic()`

**Code:** `lib/database.ts` (regel 5616-5864)

**Flow:**

#### Stap 1: Haal Pelgrims met Booking Data

```typescript
const { data: tripPilgrims } = await client
  .from('trip_pilgrims')
  .select(
    `
    pilgrim_id,
    booking_number,  // ✅ Gebruikt voor groepering
    pilgrim:pilgrims(id, voornaam, achternaam)
  `,
  )
  .eq('trip_id', tripId)
  .in('pilgrim_id', pilgrimIds);
```

#### Stap 2: Groepeer per Booking Number

```typescript
// Group pilgrims by booking_number
const bookingGroups = new Map<string, string[]>();
const unassignedPilgrims: string[] = [];

for (const tripPilgrim of tripPilgrims) {
  if (tripPilgrim.booking_number && tripPilgrim.booking_number.trim() !== '') {
    if (!bookingGroups.has(tripPilgrim.booking_number)) {
      bookingGroups.set(tripPilgrim.booking_number, []);
    }
    bookingGroups.get(tripPilgrim.booking_number)!.push(tripPilgrim.pilgrim_id);
  } else {
    unassignedPilgrims.push(tripPilgrim.pilgrim_id);
  }
}
```

#### Stap 3: Bin Packing Algoritme

- Probeert hele booking groups in één groep te plaatsen
- Als booking group te groot is → split over meerdere groepen
- Probeert booking groups te combineren als ze samen in één groep passen
- Pelgrims zonder booking_number worden individueel toegewezen

**Belangrijk:**

- ✅ **Respecteert `max_pilgrims`** per groep (default: 15)
- ✅ **Houdt booking groups bij elkaar** waar mogelijk
- ✅ Pelgrims zonder `booking_number` worden individueel toegewezen

**Triggers:**

- Wordt aangeroepen na Excel import (regel 935)
- Wordt aangeroepen via `POST /api/trips/[tripId]/refresh-groups` endpoint

---

### 2.7 Automatische Kamerindeling

**Service:** `AutomaticRoomAssignmentService.assignRooms()`

**Code:** `lib/automaticRoomAssignment.ts` (regel 63-180)

**Flow:**

#### Stap 1: Haal Pelgrims met Room Assignment Data

```typescript
const pilgrims = await this.getPilgrimsForTrip();
// Haalt op: trip_pilgrims met booking_number, co_bookers_together, room_type_booked
```

#### Stap 2: Haal Beschikbare Kamers

```typescript
const availableRooms = await this.getAvailableRooms();
// Haalt op: room_availability waar is_available = true
```

#### Stap 3: Clear Existing Assignments

```typescript
await this.clearExistingAssignments();
// Verwijdert alle bestaande room_assignments voor deze accommodation
```

#### Stap 4: Groepeer Pelgrims per Booking

```typescript
const bookingGroups = this.groupPilgrimsByBooking(pilgrims);
// Groepeert op booking_number
// Valideert co_bookers_together consistentie
```

#### Stap 5: Process Each Booking Group

```typescript
for (const booking of bookingGroups) {
  if (booking.co_bookers_together) {
    // Process samen (gemengd geslacht toegestaan)
  } else {
    // Process apart (gescheiden op geslacht)
  }
}
```

#### Stap 6: Fill Remaining Pilgrims

```typescript
// Pelgrims die niet in exact type konden → probeer restanten op te vullen
await this.fillRemainingPilgrims(remainingPilgrims, availableRooms, createdRooms);
```

**Belangrijk:**

- ✅ **Gebruikt `booking_number`** om pelgrims te groeperen
- ✅ **Gebruikt `co_bookers_together`** om samen/apart logica te bepalen
- ✅ **Gebruikt `room_type_booked`** om exact type match te vinden
- ✅ **Gebruikt `room_availability.max_occupancy`** voor capacity checks
- ✅ **Gebruikt `pilgrims.geslacht`** voor gender-based assignment

**Triggers:**

- Wordt handmatig aangeroepen via UI (kamerindeling pagina)
- Geen automatische trigger na pelgrim toevoeging

---

## 🔗 STAP 3: Documenteer Dependencies en Side-Effects

### 3.1 Dependencies voor Groepsindeling

**Service:** `groupService.autoAssignPilgrimsWithBookingLogic()`

**Vereisten:**

- ✅ `trip_pilgrims.trip_id` - Moet bestaan
- ✅ `trip_pilgrims.pilgrim_id` - Moet bestaan
- ✅ `pilgrims.id` - Moet bestaan (foreign key constraint)
- ⚠️ `trip_pilgrims.booking_number` - **Optioneel**, maar gebruikt voor groepering
- ❌ `trip_pilgrims.co_bookers_together` - **Niet gebruikt** in groepsindeling
- ❌ `trip_pilgrims.room_type_booked` - **Niet gebruikt** in groepsindeling

**Queries:**

```typescript
// Query 1: Haal pelgrims met booking data
SELECT pilgrim_id, booking_number
FROM trip_pilgrims
WHERE trip_id = ? AND pilgrim_id IN (?)

// Query 2: Haal bestaande groepen
SELECT id, group_name, max_pilgrims
FROM groups
WHERE trip_id = ?

// Query 3: Haal group sizes
SELECT group_id, COUNT(*) as size
FROM group_pilgrims
WHERE group_id IN (?)
GROUP BY group_id

// Query 4: Insert group assignments
INSERT INTO group_pilgrims (group_id, pilgrim_id)
VALUES (?, ?)
```

**Side Effects:**

- ✅ Maakt nieuwe groepen aan als nodig (`getNextAvailableGroup()`)
- ✅ Voegt pelgrims toe aan `group_pilgrims` tabel
- ❌ **Wijzigt NIET** `trip_pilgrims.groep_naam` (wordt niet meer gebruikt)

**Wat Gaat Mis Als Velden Ontbreken:**

- ❌ Als `booking_number` NULL → pelgrims worden individueel toegewezen (werkt, maar niet optimaal)
- ❌ Als `pilgrim_id` NULL → foreign key constraint error
- ❌ Als `trip_id` NULL → foreign key constraint error

---

### 3.2 Dependencies voor Kamerindeling

**Service:** `AutomaticRoomAssignmentService.assignRooms()`

**Vereisten:**

- ✅ `trip_pilgrims.trip_id` - Moet bestaan
- ✅ `trip_pilgrims.pilgrim_id` - Moet bestaan
- ✅ `pilgrims.id` - Moet bestaan
- ✅ `pilgrims.geslacht` - **Verplicht** voor gender-based assignment
- ⚠️ `trip_pilgrims.booking_number` - **Optioneel**, maar gebruikt voor groepering (fallback: `individual_{id}`)
- ⚠️ `trip_pilgrims.co_bookers_together` - **Optioneel**, default FALSE
- ⚠️ `trip_pilgrims.room_type_booked` - **Optioneel**, fallback '2-persoons'
- ✅ `room_availability.accommodation_id` - Moet bestaan
- ✅ `room_availability.room_type` - Moet bestaan (voor matching)
- ✅ `room_availability.max_occupancy` - **Verplicht** voor capacity checks

**Queries:**

```typescript
// Query 1: Haal pelgrims met room assignment data
SELECT *
FROM trip_pilgrims
JOIN pilgrims ON trip_pilgrims.pilgrim_id = pilgrims.id
WHERE trip_pilgrims.trip_id = ?

// Query 2: Haal beschikbare kamers
SELECT *
FROM room_availability
WHERE accommodation_id = ? AND is_available = true

// Query 3: Haal current assignments
SELECT *
FROM room_assignments
WHERE room_availability_id = ?

// Query 4: Insert room assignments
INSERT INTO room_assignments (room_availability_id, pilgrim_id, assigned_by)
VALUES (?, ?, ?)

// Query 5: Update room gender_type
UPDATE room_availability
SET gender_type = ?
WHERE id = ?
```

**Side Effects:**

- ✅ Verwijdert alle bestaande `room_assignments` voor deze accommodation
- ✅ Maakt nieuwe `room_assignments` aan
- ✅ Update `room_availability.gender_type` (Man/Vrouw/Gemengd)
- ✅ Maakt `unassigned_pilgrim_reasons` entries aan voor unassigned pelgrims

**Wat Gaat Mis Als Velden Ontbreken:**

- ❌ Als `pilgrims.geslacht` NULL → kan niet gender-based assignment doen (mogelijk error)
- ❌ Als `room_type_booked` NULL → gebruikt fallback '2-persoons' (mogelijk incorrect)
- ❌ Als `co_bookers_together` NULL → gebruikt default FALSE (mogelijk incorrect)
- ❌ Als `room_availability.max_occupancy` NULL → capacity check faalt (mogelijk error)

---

### 3.3 Dependencies voor Status Updates

**Function:** `update_pilgrim_status_for_user()`

**Vereisten:**

- ✅ `pilgrims.auth_user_id` - Moet bestaan
- ✅ `users.id` - Moet bestaan
- ✅ `users.organisatie_id` - Moet bestaan

**Triggers:**

- Wordt aangeroepen na `trip_pilgrims` insert (handmatig en import)
- Update `users.status` op basis van trip windows

**Side Effects:**

- ✅ Update `users.status` (actief/inactief/pending)
- ❌ Wijzigt geen andere velden

---

## 🔍 STAP 4: Gap Analyse

### 4.1 Welke Velden MOET Online Booking Minimaal Invullen?

**Voor Kamerindeling:**

- ✅ `trip_pilgrims.booking_number` - **VERPLICHT** (wordt gebruikt voor groepering)
- ✅ `trip_pilgrims.co_bookers_together` - **VERPLICHT** (wordt gebruikt voor samen/apart logica)
- ✅ `trip_pilgrims.room_type_booked` - **VERPLICHT** (wordt gebruikt voor exact type match)
- ✅ `pilgrims.geslacht` - **VERPLICHT** (wordt gebruikt voor gender-based assignment)

**Voor Groepsindeling:**

- ✅ `trip_pilgrims.booking_number` - **VERPLICHT** (wordt gebruikt voor groepering)
- ❌ `trip_pilgrims.co_bookers_together` - **NIET gebruikt** in groepsindeling
- ❌ `trip_pilgrims.room_type_booked` - **NIET gebruikt** in groepsindeling

**Voor Dashboards:**

- ✅ `pilgrims.voornaam` - **VERPLICHT** (display)
- ✅ `pilgrims.achternaam` - **VERPLICHT** (display)
- ✅ `pilgrims.email` - **VERPLICHT** (uniek per organisatie)
- ⚠️ `pilgrims.mobiel` - **Optioneel** (kan later aangevuld worden)

**Samenvatting - Minimaal Vereist:**
| Veld | Verplicht? | Reden |
|------|------------|-------|
| `trip_pilgrims.booking_number` | ✅ **JA** | Gebruikt voor groepering (kamers + groepen) |
| `trip_pilgrims.co_bookers_together` | ✅ **JA** | Gebruikt voor kamerindeling logica |
| `trip_pilgrims.room_type_booked` | ✅ **JA** | Gebruikt voor exact type match |
| `pilgrims.geslacht` | ✅ **JA** | Gebruikt voor gender-based assignment |
| `pilgrims.voornaam` | ✅ **JA** | Display + validatie |
| `pilgrims.achternaam` | ✅ **JA** | Display + validatie |
| `pilgrims.email` | ✅ **JA** | Uniek per organisatie + auth |

---

### 4.2 Welke Velden MAG Online Booking NIET Invullen?

**Velden die Alleen door Bestaande Flows Worden Beheerd:**

- ❌ `trip_pilgrims.groep_naam` - **NIET invullen** (wordt automatisch bepaald door groepsindeling)
- ❌ `group_pilgrims.*` - **NIET direct invullen** (wordt automatisch bepaald door groepsindeling)
- ❌ `room_assignments.*` - **NIET direct invullen** (wordt automatisch bepaald door kamerindeling)
- ❌ `pilgrims.accountstatus` - **NIET invullen** (wordt automatisch bepaald door status update functie)
- ❌ `users.status` - **NIET invullen** (wordt automatisch bepaald door status update functie)

**Velden die Later Worden Aangevuld (After-Booking Flow):**

- ⚠️ `pilgrims.nationaliteit` - Kan NULL zijn (nullable gemaakt voor booking)
- ⚠️ `pilgrims.paspoortnummer` - Kan NULL zijn (nullable gemaakt voor booking)
- ⚠️ `pilgrims.paspoort_vervaldatum` - Kan NULL zijn (nullable gemaakt voor booking)
- ⚠️ `pilgrims.visum_status` - Kan NULL zijn (nullable gemaakt voor booking)
- ⚠️ `pilgrims.noodcontact_*` - Kan NULL zijn (nullable gemaakt voor booking)

---

### 4.3 Welke Velden Moeten uit Booking-Flow Worden Doorgezet naar `trip_pilgrims`?

**Direct Mapping:**

| Booking Field                         | trip_pilgrims Column             | Required? | Notes                                                   |
| ------------------------------------- | -------------------------------- | --------- | ------------------------------------------------------- |
| `bookings.booking_number`             | `trip_pilgrims.booking_number`   | ✅ **JA** | **Exact overeenkomst** - gebruikt voor groepering       |
| `booking_pilgrims.preferred_roomtype` | `trip_pilgrims.room_type_booked` | ✅ **JA** | **Exact overeenkomst** - gebruikt voor exact type match |
| `bookings.room_selection` (JSON)      | N/A                              | ❌        | Blijft in `bookings` tabel (snapshot)                   |
| `bookings.extras_selection` (JSON)    | N/A                              | ❌        | Blijft in `bookings` tabel (snapshot)                   |

**Berekende Velden:**

| Booking Field                                             | trip_pilgrims Column                | Berekening                                                                     |
| --------------------------------------------------------- | ----------------------------------- | ------------------------------------------------------------------------------ |
| `booking_pilgrims` (alle type='main' + type='additional') | `trip_pilgrims.co_bookers_together` | **Hoe bepalen?**                                                               |
|                                                           |                                     | Optie A: Altijd `TRUE` (online booking = samen geboekt)                        |
|                                                           |                                     | Optie B: Vraag gebruiker tijdens booking flow                                  |
|                                                           |                                     | **Aanbeveling:** Optie A (altijd TRUE) - online booking betekent samen geboekt |

**After-Booking Flow:**

| Booking Field                 | pilgrims Column          | When                          |
| ----------------------------- | ------------------------ | ----------------------------- |
| `booking_pilgrims.first_name` | `pilgrims.voornaam`      | After-booking (bij aanvullen) |
| `booking_pilgrims.last_name`  | `pilgrims.achternaam`    | After-booking (bij aanvullen) |
| `booking_pilgrims.birthdate`  | `pilgrims.geboortedatum` | After-booking (bij aanvullen) |
| `booking_pilgrims.gender`     | `pilgrims.geslacht`      | After-booking (bij aanvullen) |
| `booking_pilgrims.email`      | `pilgrims.email`         | After-booking (bij aanvullen) |
| `booking_pilgrims.phone`      | `pilgrims.mobiel`        | After-booking (bij aanvullen) |

---

### 4.4 Welke Velden Moeten op Booking-Level Blijven?

**Velden die NIET naar `trip_pilgrims` gaan:**

- ✅ `bookings.id` - Booking primary key
- ✅ `bookings.booking_number` - Blijft in `bookings` (ook in `trip_pilgrims` voor compatibiliteit)
- ✅ `bookings.organisation_id` - Booking context
- ✅ `bookings.trip_id` - Booking context
- ✅ `bookings.main_pilgrim_id` - Booking context
- ✅ `bookings.pilgrims_count` - Booking metadata
- ✅ `bookings.total_amount` - Booking metadata
- ✅ `bookings.rooms_amount` - Booking metadata
- ✅ `bookings.extras_amount` - Booking metadata
- ✅ `bookings.room_selection` (JSONB) - **Snapshot** van gekozen kamers (blijft in bookings)
- ✅ `bookings.extras_selection` (JSONB) - **Snapshot** van gekozen extra's (blijft in bookings)
- ✅ `bookings.payment_method` - Booking metadata
- ✅ `bookings.booking_status` - Booking metadata
- ✅ `bookings.payment_status` - Booking metadata
- ✅ `booking_pilgrims.id` - Booking pilgrim primary key
- ✅ `booking_pilgrims.booking_id` - Foreign key
- ✅ `booking_pilgrims.type` (main/additional) - Booking context
- ✅ `booking_pilgrims.preferred_roomtype` - **Blijft in booking_pilgrims** (ook in `trip_pilgrims` voor compatibiliteit)

**Belangrijk:**

- `room_selection` en `extras_selection` zijn **snapshots** - blijven in `bookings` tabel
- `preferred_roomtype` wordt **gedupliceerd** naar `trip_pilgrims.room_type_booked` voor compatibiliteit

---

### 4.5 Moeten Er Extra Database Constraints Komen?

**Aanbevolen Constraints:**

#### 1. Booking Number Consistentie

```sql
-- Zorg dat booking_number in bookings en trip_pilgrims consistent zijn
-- Dit kan niet via database constraint (twee verschillende tabellen)
-- Moet via application logic worden gehandhaafd
```

#### 2. Room Type Consistentie

```sql
-- Zorg dat preferred_roomtype in booking_pilgrims en trip_pilgrims.room_type_booked consistent zijn
-- Dit kan niet via database constraint (twee verschillende tabellen)
-- Moet via application logic worden gehandhaafd
```

#### 3. Pilgrim Count Validatie

```sql
-- Zorg dat bookings.pilgrims_count overeenkomt met COUNT(booking_pilgrims)
-- Dit kan via database trigger of application logic
```

**Aanbeveling:**

- ❌ **Geen nieuwe database constraints** (te complex voor cross-table validatie)
- ✅ **Application-level validatie** in booking-create en booking-complete flows
- ✅ **Database triggers** voor automatische sync (optioneel, maar aanbevolen)

---

## 📋 STAP 5: Voorstel - Mapping van Nieuwe Booking → Bestaande `trip_pilgrims`

### 5.1 Mapping Tabel

| Booking Field                                 | trip_pilgrims Column                | Required? | Mapping Logic      | Notes                                                   |
| --------------------------------------------- | ----------------------------------- | --------- | ------------------ | ------------------------------------------------------- |
| `bookings.booking_number`                     | `trip_pilgrims.booking_number`      | ✅ **JA** | Direct copy        | **Exact overeenkomst** - gebruikt voor groepering       |
| `booking_pilgrims.preferred_roomtype`         | `trip_pilgrims.room_type_booked`    | ✅ **JA** | Direct copy        | **Exact overeenkomst** - gebruikt voor exact type match |
| N/A (calculated)                              | `trip_pilgrims.co_bookers_together` | ✅ **JA** | Always `TRUE`      | Online booking = samen geboekt                          |
| `bookings.trip_id`                            | `trip_pilgrims.trip_id`             | ✅ **JA** | Direct copy        | Foreign key                                             |
| `booking_pilgrims.pilgrim_id` (after-booking) | `trip_pilgrims.pilgrim_id`          | ✅ **JA** | After-booking flow | Wordt NULL totdat after-booking                         |
| N/A                                           | `trip_pilgrims.groep_naam`          | ❌        | **NIET invullen**  | Wordt automatisch bepaald door groepsindeling           |
| N/A                                           | `trip_pilgrims.created_at`          | ✅        | Auto               | Database default                                        |

### 5.2 Mapping Flow

#### Fase 1: Booking Create (Initial)

```
1. Create booking record
   - Generate booking_number
   - Store in bookings.booking_number

2. Create booking_pilgrims records
   - Store preferred_roomtype (uit room_selection)
   - pilgrim_id = NULL (nog niet aangemaakt)

3. Create MINIMAL trip_pilgrims entries
   - trip_id = bookings.trip_id
   - pilgrim_id = NULL (tijdelijk, wordt later gevuld)
   - booking_number = bookings.booking_number
   - room_type_booked = booking_pilgrims.preferred_roomtype
   - co_bookers_together = TRUE
   - ⚠️ PROBLEEM: pilgrim_id kan niet NULL zijn (foreign key constraint!)
```

**⚠️ KRITIEK PROBLEEM:**

- `trip_pilgrims.pilgrim_id` is **NOT NULL** (foreign key constraint)
- Maar pelgrims worden pas aangemaakt in after-booking flow
- **Oplossing nodig:** Tijdelijke pelgrims aanmaken OF constraint aanpassen

#### Fase 2: After-Booking (Complete)

```
1. Create/Update pilgrims records
   - Voor elke booking_pilgrim (main + additional)
   - Gebruik data uit booking_pilgrims

2. Update booking_pilgrims.pilgrim_id
   - Link naar aangemaakte pilgrims

3. Update trip_pilgrims.pilgrim_id
   - Link naar aangemaakte pilgrims
   - Nu zijn alle foreign keys geldig
```

### 5.3 Aanbevolen Oplossing voor `pilgrim_id` Probleem

**Optie A: Tijdelijke Pelgrims Aanmaken (Aanbevolen)**

```typescript
// In booking-create flow:
// 1. Maak minimale pilgrim aan (alleen verplichte velden)
const minimalPilgrim = {
  voornaam: booking_pilgrim.first_name,
  achternaam: booking_pilgrim.last_name,
  email: booking_pilgrim.email,
  geboortedatum: booking_pilgrim.birthdate || '1900-01-01', // Tijdelijk
  geslacht: booking_pilgrim.gender || 'man', // Tijdelijk
  mobiel: booking_pilgrim.phone || '', // Tijdelijk
  organisatie_id: booking.organisation_id,
  // Alle andere velden NULL (nullable gemaakt)
};

// 2. Maak trip_pilgrims entry met deze pilgrim_id
const tripPilgrim = {
  trip_id: booking.trip_id,
  pilgrim_id: minimalPilgrim.id, // ✅ Nu geldig
  booking_number: booking.booking_number,
  room_type_booked: booking_pilgrim.preferred_roomtype,
  co_bookers_together: true,
};

// 3. In after-booking flow: Update pilgrim met volledige data
```

**Optie B: Constraint Aanpassen (Niet Aanbevolen)**

```sql
-- Maak pilgrim_id nullable
ALTER TABLE trip_pilgrims
ALTER COLUMN pilgrim_id DROP NOT NULL;
```

**Probleem:** Breekt bestaande logica die assumeert dat `pilgrim_id` altijd bestaat.

**Aanbeveling:** **Optie A** - Maak minimale pelgrims aan tijdens booking-create.

---

### 5.4 Volledige Data Flow

#### Booking Create Flow:

```
1. User vult booking form
   - Selecteert kamers (room_selection)
   - Selecteert extra's (extras_selection)
   - Vult hoofdboeker data in
   - Vult aantal medepelgrims in

2. API: POST /api/booking/create
   - Generate booking_number
   - Create booking record
   - Create booking_pilgrims records (main + additional)
   - Calculate prices
   - Create MINIMAL pilgrims (alleen verplichte velden)
   - Create trip_pilgrims entries:
     * trip_id = booking.trip_id
     * pilgrim_id = minimal_pilgrim.id
     * booking_number = booking.booking_number
     * room_type_booked = preferred_roomtype (uit room_selection)
     * co_bookers_together = TRUE
   - Return booking_id + completion_token

3. Stripe Checkout
   - User betaalt
   - Webhook update payment_status

4. After-Booking Email
   - Stuur completion_token link
```

#### Booking Complete Flow:

```
1. User klikt op completion_token link
   - POST /api/booking/[booking_id]/complete

2. User vult volledige pelgrim data in
   - Voor hoofdboeker
   - Voor alle medepelgrims

3. API: Update pilgrims
   - Update bestaande minimal pilgrims met volledige data
   - Create auth.users voor nieuwe emails
   - Update booking_pilgrims.pilgrim_id

4. Trigger Automatische Indeling
   - Auto-assign to groups (via groupService.autoAssignPilgrimsWithBookingLogic)
   - User kan handmatig kamerindeling triggeren (via UI)
```

---

## ✅ CONCLUSIE STAP 1-5

### Belangrijkste Bevindingen:

1. **`trip_pilgrims.booking_number` is KRITIEK**
   - Wordt gebruikt voor groepering in zowel groepsindeling als kamerindeling
   - Moet exact overeenkomen met `bookings.booking_number`

2. **`trip_pilgrims.room_type_booked` is KRITIEK**
   - Wordt gebruikt voor exact type match in kamerindeling
   - Moet exact overeenkomen met `booking_pilgrims.preferred_roomtype`

3. **`trip_pilgrims.co_bookers_together` is KRITIEK**
   - Wordt gebruikt voor samen/apart logica in kamerindeling
   - Aanbeveling: Altijd `TRUE` voor online bookings

4. **`pilgrims.geslacht` is KRITIEK**
   - Wordt gebruikt voor gender-based assignment
   - Moet worden gevraagd tijdens booking (of after-booking)

5. **Minimale Pelgrims Aanmaken is Noodzakelijk**
   - `trip_pilgrims.pilgrim_id` is NOT NULL
   - Moet pelgrims aanmaken tijdens booking-create (minimaal)

6. **Geen Automatische Triggers**
   - Groepsindeling wordt NIET automatisch getriggerd na `trip_pilgrims` insert
   - Kamerindeling wordt NIET automatisch getriggerd na `trip_pilgrims` insert
   - Moet handmatig worden aangeroepen (of via after-booking flow)

---

**Document gegenereerd:** 2025-02-24  
**Status:** Stap 1-5 Compleet - Klaar voor Technisch Ontwerp (Stap 6)
