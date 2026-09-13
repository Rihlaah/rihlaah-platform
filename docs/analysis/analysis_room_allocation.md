# Analyse: Kamerindeling Functionaliteit

## Inhoudsopgave

1. [Database Schema & Relaties](#1-database-schema--relaties)
2. [Logica & Validatie](#2-logica--validatie)
3. [Benodigde Queries](#3-benodigde-queries)
4. [UI Flow & Regels](#4-ui-flow--regels)

---

## 1. Database Schema & Relaties

### 1.1 Tabel: `room_availability`

**Doel:** Bevat alle kamers voor een accommodatie.

**Schema:**

```sql
CREATE TABLE public.room_availability (
    id UUID PRIMARY KEY,
    accommodation_id UUID NOT NULL REFERENCES trip_accommodations(id) ON DELETE CASCADE,
    room_number VARCHAR(20) NOT NULL,           -- Bijv. "001", "002", "101"
    room_type VARCHAR(50) NOT NULL,             -- '1-persoons', '2-persoons', '3-persoons', '4-persoons'
    max_occupancy INTEGER NOT NULL DEFAULT 1,   -- Maximum aantal bedgebruikers (niet inclusief babies)
    is_available BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),

    UNIQUE(accommodation_id, room_number)       -- Elke kamer heeft uniek nummer per accommodatie
);
```

**Belangrijke Velden:**

- `accommodation_id`: Koppeling naar `trip_accommodations`
- `room_number`: Uniek kamernummer binnen de accommodatie
- `room_type`: Type kamer (moet overeenkomen met `room_type_counts.room_type`)
- `max_occupancy`: **Maximum aantal bedgebruikers** (babies tellen niet mee)

**Indexes:**

- `idx_room_availability_accommodation_id` op `accommodation_id`
- `idx_room_availability_room_number` op `room_number`

---

### 1.2 Tabel: `room_assignments`

**Doel:** Koppelt pelgrims aan kamers.

**Schema:**

```sql
CREATE TABLE public.room_assignments (
    id UUID PRIMARY KEY,
    room_availability_id UUID NOT NULL REFERENCES room_availability(id) ON DELETE CASCADE,
    pilgrim_id UUID NOT NULL REFERENCES pilgrims(id) ON DELETE CASCADE,
    assigned_at TIMESTAMPTZ DEFAULT NOW(),
    assigned_by UUID REFERENCES users(id) ON DELETE SET NULL,

    UNIQUE(pilgrim_id, room_availability_id)     -- Een pelgrim kan maar 1x per kamer toegewezen zijn
);
```

**Belangrijke Velden:**

- `room_availability_id`: Koppeling naar `room_availability`
- `pilgrim_id`: Koppeling naar `pilgrims`
- `assigned_by`: Gebruiker die de toewijzing heeft gemaakt (optioneel)

**Indexes:**

- `idx_room_assignments_room_availability_id` op `room_availability_id`
- `idx_room_assignments_pilgrim_id` op `pilgrim_id`

---

### 1.3 Tabel: `room_type_counts`

**Doel:** Bevat de kamerbeschikbaarheid per kamertype (niet de individuele kamers).

**Schema:**

```sql
CREATE TABLE public.room_type_counts (
    id UUID PRIMARY KEY,
    accommodation_id UUID NOT NULL REFERENCES trip_accommodations(id) ON DELETE CASCADE,
    room_type VARCHAR(50) NOT NULL,            -- '1-persoons', '2-persoons', '3-persoons', '4-persoons'
    count INTEGER NOT NULL,                    -- Aantal kamers van dit type
    remarks TEXT,                              -- Opmerkingen
    price_per_person DECIMAL(10,2),           -- Prijs per persoon (optioneel)
    is_bookable BOOLEAN DEFAULT true,
    description_1 TEXT,
    description_2 TEXT,
    description_3 TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),

    UNIQUE(accommodation_id, room_type)        -- Eén record per kamertype per accommodatie
);
```

**Belangrijke Velden:**

- `accommodation_id`: Koppeling naar `trip_accommodations`
- `room_type`: Type kamer (moet overeenkomen met `room_availability.room_type`)
- `count`: Aantal kamers van dit type

---

### 1.4 Tabel: `trip_pilgrims`

**Doel:** Koppelt pelgrims aan trips en bevat booking-specifieke data.

**Relevante Velden voor Kamerindeling:**

```sql
CREATE TABLE public.trip_pilgrims (
    id UUID PRIMARY KEY,
    trip_id UUID NOT NULL REFERENCES trips(id),
    pilgrim_id UUID NOT NULL REFERENCES pilgrims(id),

    -- KAMERINDELING VELDEN:
    booking_number VARCHAR(50),              -- Groepeert co-bookers
    co_bookers_together BOOLEAN DEFAULT FALSE,
    room_type_booked VARCHAR(20),            -- '1-persoons', '2-persoons', '3-persoons', '4-persoons', NULL (voor babies)

    -- ... andere velden
);
```

**Belangrijke Velden:**

- `room_type_booked`:
  - **Niet NULL**: Pelgrim heeft een bed geboekt (telt mee voor bezetting)
  - **NULL**: Pelgrim is een baby (telt NIET mee voor bezetting, maar kan wel in kamer)
- `booking_number`: Groepeert pelgrims die samen geboekt hebben
- `co_bookers_together`: Of co-bookers samen moeten (gemengd geslacht toegestaan)

---

### 1.5 Relaties Overzicht

```
trip_accommodations (1) ──< (N) room_availability
trip_accommodations (1) ──< (N) room_type_counts
room_availability (1) ──< (N) room_assignments
pilgrims (1) ──< (N) room_assignments
pilgrims (1) ──< (N) trip_pilgrims
trips (1) ──< (N) trip_pilgrims
```

**Query Flow:**

1. Haal `room_availability` op voor een `accommodation_id`
2. Haal `room_assignments` op met `pilgrim` data (via join)
3. Haal `trip_pilgrims` data op om `room_type_booked` te krijgen
4. Filter pelgrims die niet in `room_assignments` zitten = "Niet geplaatst in kamer"

---

## 2. Logica & Validatie

### 2.1 Bezetting Berekening

**Belangrijk:** Bezetting wordt berekend op basis van **bedgebruikers**, niet alle pelgrims.

**Logica:**

```typescript
// Bepaal of pelgrim een bedgebruiker is
const isBedUser = pilgrim.room_type_booked !== null && pilgrim.room_type_booked !== undefined;

// Tel alleen bedgebruikers
const bedUsers = assignments.filter(
  (a) => a.pilgrim?.room_type_booked !== null && a.pilgrim?.room_type_booked !== undefined,
).length;

// Tel babies apart (voor display)
const babies = assignments.filter(
  (a) => a.pilgrim?.room_type_booked === null || a.pilgrim?.room_type_booked === undefined,
).length;

// Bezetting display: "bedUsers/max_occupancy + X babies"
// Bijv: "3/4 + 1 baby"
```

**Code Locatie:**

- `app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/page.tsx` (regel 909-916)
- `app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/bewerken/page.tsx` (regel 679-687, 777-785)

---

### 2.2 Validatie: Kamer Vol Check

**Regel:** Een kamer is vol wanneer `bedUsers >= max_occupancy`.

**Validatie bij Toevoegen Pelgrim:**

```typescript
// Check of pelgrim een baby is
const isBaby = !pilgrim?.room_type_booked || pilgrim.room_type_booked === null;

if (!isBaby) {
  // Voor niet-babies: check of er ruimte is
  const bedUsers = (selectedRoom.assignments || []).filter(
    (a) => a.pilgrim?.room_type_booked !== null && a.pilgrim?.room_type_booked !== undefined,
  ).length;

  if (bedUsers >= selectedRoom.max_occupancy) {
    // KAMER IS VOL - Toevoegen niet toegestaan
    setError('Deze kamer is vol');
    return;
  }
}
// Babies kunnen altijd worden toegevoegd (tellen niet mee voor bezetting)
```

**Code Locatie:**

- `app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/bewerken/page.tsx` (regel 438-453, 849-857)

---

### 2.3 Validatie: Maximum per Kamer

**Regel:** `max_occupancy` is het maximum aantal **bedgebruikers** (niet inclusief babies).

**Waar wordt dit vastgelegd:**

1. **Bij aanmaken kamer:** `room_availability.max_occupancy` wordt gezet op basis van `room_type`:
   - `'1-persoons'` → `max_occupancy = 1`
   - `'2-persoons'` → `max_occupancy = 2`
   - `'3-persoons'` → `max_occupancy = 3`
   - `'4-persoons'` → `max_occupancy = 4`

2. **In database:** `room_availability.max_occupancy` kolom

**Code Locatie:**

- `lib/database.ts` - `applyRoomChanges()` functie (waar kamers worden aangemaakt)

---

### 2.4 Validatie: Pelgrim Toevoegen

**Regels:**

1. ✅ **Baby toevoegen:** Altijd toegestaan (telt niet mee voor bezetting)
2. ✅ **Bedgebruiker toevoegen:** Alleen als `bedUsers < max_occupancy`
3. ❌ **Kamer vol:** Toevoegen niet toegestaan als `bedUsers >= max_occupancy`

**Code Flow:**

```typescript
// 1. Check of pelgrim baby is
const isBaby = !pilgrim?.room_type_booked || pilgrim.room_type_booked === null;

// 2. Als niet-baby: check bezetting
if (!isBaby) {
  const bedUsers = room.assignments.filter((a) => a.pilgrim?.room_type_booked !== null).length;

  if (bedUsers >= room.max_occupancy) {
    // ERROR: Kamer is vol
    return;
  }
}

// 3. Voeg pelgrim toe aan kamer
await roomAssignmentService.assignPilgrim({
  room_availability_id: room.id,
  pilgrim_id: pilgrimId,
});
```

**Code Locatie:**

- `app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/bewerken/page.tsx` (regel 430-554)

---

### 2.5 Validatie: Pelgrim Verwijderen

**Regels:**

1. ✅ **Altijd toegestaan:** Elke pelgrim kan uit een kamer worden verwijderd
2. ✅ **Reason wordt opgeslagen:** Reden wordt opgeslagen in `unassigned_pilgrim_reasons` tabel
3. ✅ **Pelgrim komt in "Niet geplaatst in kamer" lijst**

**Code Flow:**

```typescript
// 1. Verwijder assignment uit database
await roomAssignmentService.removePilgrimWithReason(
  assignmentId,
  `Handmatig uit kamer verwijderd door ${userName}`,
);

// 2. Reason wordt automatisch opgeslagen in database
// 3. Pelgrim wordt toegevoegd aan unassigned lijst
```

**Code Locatie:**

- `app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/bewerken/page.tsx` (regel 344-428)
- `lib/database.ts` - `removePilgrimWithReason()` (regel 7364-7422)

---

### 2.6 Status per Kamer

**Geen expliciete status kolom:** Er is geen `gender` of `status` kolom in `room_availability`.

**Gender wordt bepaald via:**

- `pilgrims.geslacht` (via `room_assignments` → `pilgrims`)
- Wordt gebruikt voor automatische kamerindeling (niet voor handmatige toewijzing)

**Belangrijk:** Bij handmatige toewijzing via de bewerkingspagina wordt **geen gender check** gedaan. De organisator kan zelf bepalen wie in welke kamer komt.

---

## 3. Benodigde Queries

### 3.1 Alle Kamers van een Accommodatie Ophalen (met Bezetting)

**Query:**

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
        profielfoto_url,
        trip_pilgrims(
          trip_id,
          room_type_booked
        )
      )
    )
  `,
  )
  .eq('accommodation_id', accommodationId)
  .order('room_number', { ascending: true });
```

**Data Mapping:**

```typescript
// Na query: map trip_pilgrims data naar pilgrim object
data.forEach((room) => {
  room.assignments.forEach((assignment) => {
    if (assignment.pilgrim?.trip_pilgrims) {
      const tripPilgrim = assignment.pilgrim.trip_pilgrims.find((tp) => tp.trip_id === tripId);
      assignment.pilgrim.room_type_booked = tripPilgrim?.room_type_booked || null;
      delete assignment.pilgrim.trip_pilgrims; // Cleanup
    }
  });
});
```

**Code Locatie:**

- `lib/database.ts` - `roomAvailabilityService.getByAccommodationId()` (regel 6937-6989)

---

### 3.2 Kamer Detail Ophalen (met Pelgrims)

**Query:** Zelfde als 3.1, maar filter op `room_id`:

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
        profielfoto_url,
        trip_pilgrims(
          trip_id,
          room_type_booked
        )
      )
    )
  `,
  )
  .eq('id', roomId)
  .single();
```

**Code Locatie:**

- `lib/database.ts` - `roomAvailabilityService.getByAccommodationId()` (kan gefilterd worden)

---

### 3.3 Pelgrim Toevoegen aan Kamer

**Query:**

```typescript
const { data, error } = await supabase
  .from('room_assignments')
  .insert({
    room_availability_id: roomId,
    pilgrim_id: pilgrimId,
    assigned_by: userId, // Optioneel
  })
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

**Validatie (vooraf):**

```typescript
// 1. Check of kamer vol is (zie 2.2)
// 2. Check of trip gearchiveerd is
await checkTripArchivedViaRoomAvailability(roomId);
```

**Code Locatie:**

- `lib/database.ts` - `roomAssignmentService.assignPilgrim()` (regel 7297-7331)

---

### 3.4 Pelgrim uit Kamer Halen

**Query:**

```typescript
// 1. Haal assignment op om accommodation_id te krijgen
const { data: assignment } = await supabase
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

// 2. Verwijder assignment
const { error } = await supabase.from('room_assignments').delete().eq('id', assignmentId);

// 3. Sla reason op in unassigned_pilgrim_reasons
await unassignedPilgrimReasonsService.create({
  pilgrim_id: assignment.pilgrim_id,
  accommodation_id: assignment.room_availability.accommodation_id,
  reason: reason,
});
```

**Code Locatie:**

- `lib/database.ts` - `roomAssignmentService.removePilgrimWithReason()` (regel 7364-7422)

---

### 3.5 "Niet geplaatst in kamer" Lijst

**Logica:**

```typescript
// 1. Haal alle pelgrims van de trip op
const allPilgrims = trip.pilgrims; // Via tripService.getWithDetails()

// 2. Haal alle room_assignments op voor deze accommodatie
const rooms = await roomAvailabilityService.getByAccommodationId(accommodationId);
const assignedPilgrimIds = new Set();

rooms.forEach((room) => {
  room.assignments?.forEach((assignment) => {
    assignedPilgrimIds.add(assignment.pilgrim_id);
  });
});

// 3. Filter pelgrims die niet in assignments zitten
const unassigned = allPilgrims.filter((pilgrim) => !assignedPilgrimIds.has(pilgrim.id));
```

**Code Locatie:**

- `app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/page.tsx` (regel 276-288)
- `app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/bewerken/page.tsx` (regel 106-117)

---

### 3.6 Bezetting Berekening per Kamer

**Query:** Gebruik de data uit 3.1, dan bereken:

```typescript
room.assignments.forEach((assignment) => {
  const isBedUser =
    assignment.pilgrim?.room_type_booked !== null &&
    assignment.pilgrim?.room_type_booked !== undefined;

  if (isBedUser) {
    bedUsers++;
  } else {
    babies++;
  }
});

// Display: `${bedUsers}/${room.max_occupancy}${babies > 0 ? ` + ${babies} ${babies === 1 ? 'baby' : "baby's"}` : ''}`
```

**Code Locatie:**

- `app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/page.tsx` (regel 907-917)
- `app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/bewerken/page.tsx` (regel 677-687)

---

## 4. UI Flow & Regels

### 4.1 Pagina: `/kamerindeling/[accommodationId]`

**Sectie: "Kamerindeling"**

- **Doel:** Overzicht van alle kamers met bezetting
- **Kolommen:**
  1. **Kamernummer:** `room_availability.room_number`
  2. **Kamertype:** `room_availability.room_type`
  3. **Pelgrims:** Lijst van pelgrimnamen (via `room_assignments`)
  4. **Bezetting:** `bedUsers/max_occupancy + X babies`

**Sectie: "Niet geplaatst in kamer"**

- **Doel:** Lijst van pelgrims zonder kamer
- **Weergave:**
  - Pelgrimnaam
  - Reden (indien beschikbaar): "Niet toegewezen", "Handmatig verwijderd", etc.

**Code Locatie:**

- `app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/page.tsx` (regel 826-959)

---

### 4.2 Pagina: `/kamerindeling/[accommodationId]/bewerken`

**Linker Kolom: "Kamerlijst"**

- **Doel:** Overzicht van alle kamers (klikbaar)
- **Kolommen:**
  1. **Kamer:** `room_availability.room_number`
  2. **Pelgrims:** Lijst van pelgrimnamen
  3. **Bezetting:** `bedUsers/max_occupancy + X babies`
  4. **Select:** Pijl icoon

**Rechter Kolom: "Geselecteerde Kamer"**

- **Doel:** Details van geselecteerde kamer
- **Functionaliteit:**
  - **Kamernaam bewerken:** Klik op edit icoon → input veld → Opslaan
  - **Pelgrim verwijderen:** Klik op prullenbak icoon → Verwijder uit kamer
  - **Kamer verwijderen:** Alleen zichtbaar in edit mode → Verwijder alle pelgrims + kamer

**Rechter Kolom: "Niet geplaatst in kamer"**

- **Doel:** Lijst van pelgrims zonder kamer
- **Functionaliteit:**
  - **Pelgrim toevoegen:** Klik op plus icoon → Voeg toe aan geselecteerde kamer
  - **Validatie:**
    - ✅ Baby: Altijd toegestaan
    - ✅ Bedgebruiker: Alleen als `bedUsers < max_occupancy`
    - ❌ Kamer vol: Button disabled, tooltip "Kamer is vol"

**Code Locatie:**

- `app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/bewerken/page.tsx` (regel 595-898)

---

### 4.3 Regels voor Toevoegen Pelgrim

**Regel 1: Baby Check**

```typescript
const isBaby = !pilgrim.room_type_booked || pilgrim.room_type_booked === null;
```

- ✅ **Baby:** Altijd toegestaan (telt niet mee voor bezetting)
- ✅ **Bedgebruiker:** Check bezetting

**Regel 2: Bezetting Check**

```typescript
const bedUsers = room.assignments.filter((a) => a.pilgrim?.room_type_booked !== null).length;

if (bedUsers >= room.max_occupancy) {
  // ERROR: Kamer is vol
}
```

**Regel 3: Gearchiveerde Reis**

```typescript
if (trip.status === 'gearchiveerd') {
  // ERROR: Kan niet bewerken
}
```

**Code Locatie:**

- `app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/bewerken/page.tsx` (regel 430-554)

---

### 4.4 Regels voor Verwijderen Pelgrim

**Regel 1: Altijd Toegestaan**

- Elke pelgrim kan uit een kamer worden verwijderd (geen validatie nodig)

**Regel 2: Reason Opslaan**

- Reden wordt opgeslagen in `unassigned_pilgrim_reasons` tabel
- Format: `"Handmatig uit kamer verwijderd door [userName]"`

**Regel 3: Gearchiveerde Reis**

```typescript
if (trip.status === 'gearchiveerd') {
  // ERROR: Kan niet bewerken
}
```

**Code Locatie:**

- `app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/bewerken/page.tsx` (regel 344-428)

---

### 4.5 Regels voor Kamer Verwijderen

**Regel 1: Verwijder Alle Pelgrims Eerst**

- Alle pelgrims in de kamer worden eerst verwijderd
- Reason: `"Kamer verwijderd door [userName]"`

**Regel 2: Verwijder Kamer**

- Kamer wordt verwijderd uit `room_availability`
- `room_assignments` worden automatisch verwijderd (CASCADE)

**Regel 3: Update Room Type Counts**

- `room_type_counts` worden bijgewerkt na verwijdering

**Code Locatie:**

- `app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/bewerken/page.tsx` (regel 268-319)

---

## 5. Samenvatting: Belangrijkste Punten voor Flutter Implementatie

### 5.1 Database Tabellen

- ✅ `room_availability`: Kamers per accommodatie
- ✅ `room_assignments`: Pelgrim-to-kamer koppelingen
- ✅ `trip_pilgrims`: Bevat `room_type_booked` (NULL = baby)

### 5.2 Bezetting Logica

- ✅ **Bedgebruikers tellen:** `room_type_booked !== null`
- ✅ **Babies tellen niet:** `room_type_booked === null`
- ✅ **Max bezetting:** `bedUsers < max_occupancy` (voor toevoegen)

### 5.3 Validatie Regels

- ✅ **Baby toevoegen:** Altijd toegestaan
- ✅ **Bedgebruiker toevoegen:** Alleen als `bedUsers < max_occupancy`
- ✅ **Pelgrim verwijderen:** Altijd toegestaan
- ✅ **Gearchiveerde reis:** Geen bewerkingen toegestaan

### 5.4 Queries

- ✅ **Kamers ophalen:** Join `room_availability` + `room_assignments` + `pilgrims` + `trip_pilgrims`
- ✅ **Pelgrim toevoegen:** INSERT in `room_assignments`
- ✅ **Pelgrim verwijderen:** DELETE uit `room_assignments` + INSERT in `unassigned_pilgrim_reasons`
- ✅ **Unassigned lijst:** Filter pelgrims die niet in `room_assignments` zitten

---

## 6. Extra: Unassigned Pilgrim Reasons

**Tabel:** `unassigned_pilgrim_reasons`

- **Doel:** Bewaart redenen waarom pelgrims niet in kamer zitten
- **Velden:**
  - `pilgrim_id`
  - `accommodation_id`
  - `reason` (bijv. "Niet toegewezen", "Handmatig verwijderd", etc.)

**Gebruik:**

- Toon reden in "Niet geplaatst in kamer" sectie
- Wordt automatisch opgeslagen bij verwijderen pelgrim
- Wordt gebruikt voor automatische kamerindeling (buiten scope van deze analyse)

---

**Einde Analyse**
