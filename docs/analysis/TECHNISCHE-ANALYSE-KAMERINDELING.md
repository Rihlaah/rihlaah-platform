# Technische Analyse: Kamerindelingslogica in Rihlaah

**Datum:** 2025-02-24  
**Doel:** Volledige analyse van de kamerindelingslogica om te bepalen hoe de nieuwe booking flow hierop moet aansluiten zonder bestaande functionaliteit te breken.

---

## 📊 Executive Summary

### Belangrijkste Bevindingen

1. **Bron van Waarheid voor Occupancy:**
   - ✅ `room_availability.max_occupancy` (INTEGER kolom) is de **definitieve bron van waarheid**
   - ⚠️ `room_type_counts.room_type` (VARCHAR string) wordt gebruikt voor matching, maar bevat GEEN occupancy data
   - ❌ Er zijn **3 verschillende manieren** om occupancy te bepalen uit strings (inconsistentie!)

2. **Tabel Relaties:**
   - `room_type_counts` en `room_availability` zijn **NIET direct gekoppeld** via foreign keys
   - Ze zijn gekoppeld via:
     - `accommodation_id` (beide tabellen)
     - `room_type` (string matching - geen constraint)
   - **Geen database-level integriteit** tussen deze tabellen

3. **Kritieke Risico's:**
   - ❌ Booking-public-config gebruikt **regex parsing** om occupancy te bepalen (fragiel)
   - ❌ Automatic room assignment gebruikt **hardcoded switch statement** (niet schaalbaar)
   - ❌ Database service gebruikt **string split parsing** (inconsistent)
   - ⚠️ Als `room_type` labels veranderen, breekt de logica op 3 plaatsen

---

## 1. Bron van Occupancy (met regels + bestanden)

### 1.1 Database Kolom: `room_availability.max_occupancy`

**Locatie:** Database schema  
**Bestand:** `create-room-management-tables.sql` (regel 16)

```sql
max_occupancy INTEGER NOT NULL DEFAULT 1
```

**Gebruik:**

- ✅ **Definitieve bron van waarheid** voor hoeveel personen in een kamer kunnen
- ✅ Gebruikt in alle room assignment logica
- ✅ Gebruikt in occupancy berekeningen

**Voorbeelden van gebruik:**

#### A. Room Occupancy API

**Bestand:** `app/api/trips/[tripId]/room-occupancy/route.ts`  
**Regels:** 135-136

```typescript
const currentOccupancy = assignmentsForRoom.length;
const isFullyOccupied = currentOccupancy >= room.max_occupancy;
```

#### B. Automatic Room Assignment

**Bestand:** `lib/automaticRoomAssignment.ts`  
**Regels:** 551, 704, 754, 882

```typescript
const availableSpots = room.max_occupancy - currentAssignments.length;
```

#### C. Room Assignment Service

**Bestand:** `lib/database.ts`  
**Regels:** 6658, 6685

```typescript
max_occupancy: number; // In interface en create/update functies
```

---

### 1.2 String Parsing Methoden (⚠️ INCONSISTENT!)

#### A. Regex Parsing (Booking Public Config)

**Bestand:** `supabase/functions/booking-public-config/index.ts`  
**Regels:** 226-229

```typescript
const extractOccupancy = (roomType: string): number => {
  const match = roomType.match(/(\d+)/);
  return match ? parseInt(match[1]) : 2; // Default to 2 if no number found
};
```

**Probleem:**

- ❌ Gebruikt regex om getal uit string te halen
- ❌ Fallback naar hardcoded `2` als geen match
- ❌ Geen validatie of error handling

#### B. Hardcoded Switch Statement (Automatic Room Assignment)

**Bestand:** `lib/automaticRoomAssignment.ts`  
**Regels:** 847-859

```typescript
private getRoomCapacity(roomType: string): number {
  const capacity = (() => {
    switch (roomType) {
      case '1-persoons': return 1
      case '2-persoons': return 2
      case '3-persoons': return 3
      case '4-persoons': return 4
      default: return 2
    }
  })()
  return capacity
}
```

**Probleem:**

- ❌ Hardcoded switch statement
- ❌ Alleen ondersteunt 1-4 personen
- ❌ Fallback naar `2` als type niet herkend wordt
- ❌ Niet schaalbaar voor nieuwe room types

**Gebruik:**

- Regel 502: `const roomCapacity = this.getRoomCapacity(group.room_type)`
- Regel 693: `const roomCapacity = this.getRoomCapacity(pilgrims[0].room_type)`
- Regel 741: `const roomCapacity = this.getRoomCapacity(roomType as any)`
- Regel 962: `max_occupancy: this.getRoomCapacity(roomType)`

#### C. String Split Parsing (Database Service)

**Bestand:** `lib/database.ts`  
**Regel:** 6383

```typescript
const roomCapacity = parseInt(addition.room_type.split('-')[0]);
```

**Probleem:**

- ❌ String split parsing (fragiel)
- ❌ Geen error handling
- ❌ Kan `NaN` retourneren als format niet klopt

**Gebruik:**

- Bij het aanmaken van nieuwe rooms vanuit `room_type_counts`

---

## 2. Hoe Tabellen aan Elkaar Gekoppeld Zijn

### 2.1 Database Schema Overzicht

```
trip_accommodations (id)
    │
    ├── room_type_counts (accommodation_id → FK)
    │   ├── room_type (VARCHAR) - bijv. "2-persoons"
    │   ├── count (INTEGER) - aantal kamers van dit type
    │   └── price_per_person (NUMERIC) - prijs per persoon
    │
    └── room_availability (accommodation_id → FK)
        ├── room_number (VARCHAR) - bijv. "001"
        ├── room_type (VARCHAR) - bijv. "2-persoons"
        ├── max_occupancy (INTEGER) - MAX aantal personen
        └── is_available (BOOLEAN)
            │
            └── room_assignments (room_availability_id → FK)
                └── pilgrim_id (FK → pilgrims.id)
```

### 2.2 Exacte Linking

**Er is GEEN directe foreign key tussen `room_type_counts` en `room_availability`!**

**Koppeling gebeurt via:**

1. **`accommodation_id`** (beide tabellen hebben deze FK naar `trip_accommodations`)
2. **`room_type`** (string matching - geen database constraint)

**Code voorbeeld:**

**Bestand:** `lib/database.ts`  
**Regels:** 6307-6312

```typescript
// Count existing rooms by type
const existingRoomCounts = new Map();
for (const room of existingRooms) {
  const count = existingRoomCounts.get(room.room_type) || 0;
  existingRoomCounts.set(room.room_type, count + 1);
}
```

**Probleem:**

- ⚠️ Geen database-level integriteit
- ⚠️ String matching kan falen bij typfouten
- ⚠️ Geen automatische synchronisatie

### 2.3 Relatie Flow

```
1. Organisator configureert room types:
   room_type_counts (accommodation_id, room_type, count)

2. Systeem creëert individuele rooms:
   room_availability (accommodation_id, room_type, max_occupancy)
   - max_occupancy wordt BEREKEND uit room_type string (parsing!)

3. Rooms worden toegewezen aan pilgrims:
   room_assignments (room_availability_id, pilgrim_id)
   - Check: current_assignments.length < max_occupancy
```

---

## 3. Waar `room_type_counts` Gebruikt Wordt

### 3.1 Voor Prijs (Booking Module)

**Bestand:** `supabase/functions/booking-public-config/index.ts`  
**Regels:** 210-222

```typescript
const { data: roomTypesData, error: roomTypesError } = await supabase
  .from('room_type_counts')
  .select('id, room_type, price_per_person, is_bookable, price_label, count')
  .in('accommodation_id', accommodationIds)
  .eq('is_bookable', true);
```

**Gebruik:**

- ✅ `price_per_person` - voor prijsberekening
- ✅ `is_bookable` - filter voor boekbare kamers
- ✅ `price_label` - display label
- ✅ `count` - beschikbare hoeveelheid
- ⚠️ `room_type` - wordt gebruikt voor occupancy parsing (fragiel!)

### 3.2 Voor Label (UI)

**Bestand:** `app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/page.tsx`  
**Regels:** 224-252

```typescript
const loadRoomTypeCounts = async () => {
  const countsData = await roomTypeCountsService.getByAccommodationId(accommodationId);
  const updatedRoomTypes = countsData.map((rtc) => ({
    type: rtc.room_type, // Display label
    quantity: rtc.count.toString(),
    remarks: rtc.remarks || '',
  }));
};
```

**Gebruik:**

- ✅ Display label in UI
- ✅ Aantal kamers (`count`)
- ✅ Opmerkingen (`remarks`)

### 3.3 Voor Logica (Room Creation)

**Bestand:** `lib/database.ts`  
**Regels:** 6355-6408

```typescript
async applyRoomChanges(accommodationId: string, changes: any) {
  // ...
  for (const addition of changes.additions || []) {
    const roomCapacity = parseInt(addition.room_type.split('-')[0])  // ⚠️ PARSING!

    const roomData = {
      accommodation_id: accommodationId,
      room_number: nextRoomNumber,
      room_type: addition.room_type,  // String wordt gekopieerd
      max_occupancy: roomCapacity,     // BEREKEND uit string
      is_available: true
    }

    await roomAvailabilityService.create(roomData)
  }
}
```

**Probleem:**

- ❌ `max_occupancy` wordt BEREKEND uit `room_type` string
- ❌ Geen validatie of error handling
- ❌ Als `room_type` format verandert, breekt dit

---

## 4. Waar `room_availability` Gebruikt Wordt

### 4.1 Voor `max_occupancy` (Room Capacity)

**Bestand:** `lib/automaticRoomAssignment.ts`  
**Regels:** 880-888

```typescript
// CRITICAL: Check room capacity before assignment
const currentAssignments = await this.getCurrentRoomAssignments(room.id);
const currentOccupancy = currentAssignments.length;
const availableSpots = room.max_occupancy - currentOccupancy;

if (pilgrims.length > availableSpots) {
  throw new Error(
    `Room capacity exceeded: trying to assign ${pilgrims.length} pilgrims to room with only ${availableSpots} available spots`,
  );
}
```

**Gebruik:**

- ✅ **Definitieve check** voor room capacity
- ✅ Voorkomt overbezetting
- ✅ Gebruikt in alle assignment logica

### 4.2 Voor Beschikbaarheid

**Bestand:** `lib/automaticRoomAssignment.ts`  
**Regels:** 222-239

```typescript
private async getAvailableRooms(): Promise<RoomAvailability[]> {
  const { data, error } = await supabase
    .from('room_availability')
    .select('*')
    .eq('accommodation_id', this.accommodationId)
    .eq('is_available', true)  // Filter op beschikbaarheid
    .order('room_number')

  return data || []
}
```

**Gebruik:**

- ✅ Filter op `is_available = true`
- ✅ Sorteert op `room_number`
- ✅ Gebruikt voor room assignment algoritme

### 4.3 Voor Kamerverdeling

**Bestand:** `lib/automaticRoomAssignment.ts`  
**Regels:** 505-532

```typescript
// First try to use rooms of the exact booked type
const exactTypeRooms = await this.getAllRoomsOfType(group.room_type);

// Fill exact type rooms first
await this.fillRoomsFromList(exactTypeRooms, pilgrims, allowMixedGender);

// IMPORTANT: Only place pilgrims in their exact room type
// If no exact room type is available, pilgrims should remain unassigned
```

**Gebruik:**

- ✅ Matching op `room_type` (string)
- ✅ Alleen exacte type match (geen fallback)
- ✅ Gebruikt `max_occupancy` voor capacity checks

---

## 5. Eindoordeel

### 5.1 Welke Tabel is de Bron van Waarheid?

**✅ `room_availability.max_occupancy` is de definitieve bron van waarheid**

**Redenen:**

1. Database kolom met INTEGER type (niet afhankelijk van string parsing)
2. Gebruikt in alle kritieke capacity checks
3. Wordt gecontroleerd voordat assignments worden gemaakt
4. Is de enige betrouwbare bron voor room capacity

**❌ `room_type_counts.room_type` is NIET de bron van waarheid voor occupancy**

**Redenen:**

1. Is een VARCHAR string (geen numerieke waarde)
2. Wordt gebruikt voor matching en display labels
3. Occupancy wordt BEREKEND uit deze string (fragiel!)
4. Geen database constraint die occupancy garandeert

---

### 5.2 Of de Huidige Booking-Public-Config Foutieve Assumpties Maakt

**❌ JA, de huidige implementatie maakt foutieve assumpties:**

#### Probleem 1: Regex Parsing

```typescript
// supabase/functions/booking-public-config/index.ts:226-229
const extractOccupancy = (roomType: string): number => {
  const match = roomType.match(/(\d+)/);
  return match ? parseInt(match[1]) : 2; // ⚠️ Fallback naar 2
};
```

**Assumpties:**

- ❌ Assumeert dat eerste getal in string altijd occupancy is
- ❌ Fallback naar `2` als geen match (mogelijk incorrect)
- ❌ Geen validatie of error handling

#### Probleem 2: Geen Database Query

De booking-public-config API:

- ✅ Queries `room_type_counts` voor prijzen en labels
- ❌ Queries **NIET** `room_availability` voor echte occupancy
- ❌ Berekent occupancy uit string parsing (fragiel!)

**Aanbeveling:**

- Query `room_availability` om echte `max_occupancy` te krijgen
- Of voeg `occupancy` kolom toe aan `room_type_counts`

---

### 5.3 Wat We Moeten Veranderen vóór Boekingsflow Afronden

#### ✅ Prioriteit 1: Fix Occupancy Bepaling

**Optie A: Query `room_availability` (Aanbevolen)**

```typescript
// In booking-public-config/index.ts
const { data: roomAvailability } = await supabase
  .from('room_availability')
  .select('room_type, max_occupancy')
  .in('accommodation_id', accommodationIds)
  .eq('is_available', true);

// Group by room_type and get max_occupancy
const occupancyMap = new Map();
roomAvailability.forEach((room) => {
  if (!occupancyMap.has(room.room_type)) {
    occupancyMap.set(room.room_type, room.max_occupancy);
  }
});

// Use in roomtypes mapping
const roomtypes = roomTypes.map((rt) => ({
  occupancy: occupancyMap.get(rt.room_type) || 2, // Fallback
  // ...
}));
```

**Optie B: Voeg `occupancy` Kolom Toe aan `room_type_counts`**

```sql
ALTER TABLE room_type_counts
ADD COLUMN occupancy INTEGER;

-- Backfill
UPDATE room_type_counts
SET occupancy = CAST(SUBSTRING(room_type FROM '^(\d+)') AS INTEGER)
WHERE occupancy IS NULL;
```

#### ✅ Prioriteit 2: Maak Gedeelde Utility Functie

**Bestand:** `supabase/functions/_shared/booking/room.utils.ts`

```typescript
/**
 * Get occupancy from room_type_counts
 * Tries multiple methods for reliability
 */
export function getOccupancyFromRoomType(
  roomType: string,
  roomAvailability?: { room_type: string; max_occupancy: number }[],
): number {
  // Method 1: If roomAvailability provided, use max_occupancy
  if (roomAvailability) {
    const room = roomAvailability.find((r) => r.room_type === roomType);
    if (room) return room.max_occupancy;
  }

  // Method 2: Parse from string (fallback)
  const match = roomType.match(/^(\d+)-persoons/);
  if (match) return parseInt(match[1]);

  // Method 3: Hardcoded fallback
  return 2;
}
```

#### ✅ Prioriteit 3: Valideer Consistentie

**Check script:**

```sql
-- Check for inconsistent occupancy
SELECT
  rtc.room_type,
  rtc.count,
  COUNT(ra.id) as actual_rooms,
  AVG(ra.max_occupancy) as avg_occupancy,
  MIN(ra.max_occupancy) as min_occupancy,
  MAX(ra.max_occupancy) as max_occupancy
FROM room_type_counts rtc
LEFT JOIN room_availability ra
  ON rtc.accommodation_id = ra.accommodation_id
  AND rtc.room_type = ra.room_type
GROUP BY rtc.id, rtc.room_type, rtc.count
HAVING COUNT(ra.id) != rtc.count
   OR MIN(ra.max_occupancy) != MAX(ra.max_occupancy);
```

---

## 6. Risico Analyse

### 6.1 Huidige Risico's

| Risico                                  | Waarschijnlijkheid | Impact | Prioriteit |
| --------------------------------------- | ------------------ | ------ | ---------- |
| String parsing faalt bij nieuwe formats | Hoog               | Hoog   | 🔴 Kritiek |
| Inconsistentie tussen parsing methoden  | Hoog               | Medium | 🟠 Hoog    |
| Geen validatie bij room creation        | Medium             | Hoog   | 🟠 Hoog    |
| Fallback naar incorrecte waarde (2)     | Medium             | Medium | 🟡 Medium  |
| Geen database constraint                | Laag               | Hoog   | 🟡 Medium  |

### 6.2 Impact op Booking Flow

**Als we niets doen:**

- ❌ Booking flow kan incorrecte occupancy tonen
- ❌ Prijsberekening kan fout zijn (occupancy \* price_per_person)
- ❌ Room assignment kan falen als occupancy niet klopt
- ❌ Gebruikers kunnen kamers boeken die niet bestaan

**Als we fixen:**

- ✅ Betrouwbare occupancy data
- ✅ Consistente prijsberekening
- ✅ Correcte room assignment
- ✅ Betere error handling

---

## 7. Aanbevelingen

### 7.1 Korte Termijn (Voor Booking Flow)

1. **✅ Fix booking-public-config API**
   - Query `room_availability` voor echte `max_occupancy`
   - Of voeg `occupancy` kolom toe aan `room_type_counts`
   - Verwijder regex parsing

2. **✅ Maak gedeelde utility functie**
   - `getOccupancyFromRoomType()` in shared utils
   - Gebruik in alle plaatsen waar occupancy nodig is
   - Consistente error handling

3. **✅ Valideer data consistency**
   - Check script om inconsistenties te vinden
   - Fix bestaande data indien nodig

### 7.2 Lange Termijn (Na Booking Flow)

1. **✅ Voeg `occupancy` kolom toe aan `room_type_counts`**
   - Single source of truth
   - Database constraint voor validatie
   - Geen string parsing meer nodig

2. **✅ Maak database constraint**
   - CHECK constraint: `occupancy BETWEEN 1 AND 10`
   - Foreign key tussen `room_type_counts` en `room_availability` (optioneel)

3. **✅ Refactor alle parsing code**
   - Vervang alle `getRoomCapacity()`, `extractOccupancy()`, string splits
   - Gebruik database kolom in plaats van parsing

---

## 8. Conclusie

### Samenvatting

1. **Bron van waarheid:** `room_availability.max_occupancy` (INTEGER kolom)
2. **Probleem:** Booking-public-config gebruikt string parsing i.p.v. database query
3. **Risico:** Inconsistentie kan leiden tot incorrecte prijzen en assignments
4. **Oplossing:** Query `room_availability` of voeg `occupancy` kolom toe aan `room_type_counts`

### Actie Items

- [ ] Fix `booking-public-config/index.ts` om echte occupancy te gebruiken
- [ ] Maak gedeelde utility functie voor occupancy
- [ ] Valideer data consistency met check script
- [ ] Test booking flow met verschillende room types
- [ ] Documenteer occupancy logica voor toekomstige developers

---

**Document gegenereerd:** 2025-02-24  
**Gebaseerd op:** Volledige codebase analyse van kamerindelingslogica
