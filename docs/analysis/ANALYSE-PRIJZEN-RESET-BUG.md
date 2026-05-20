# Deep Dive Analyse: Waarom resetten prijzen naar €0 bij wijziging kamerbeschikbaarheid?

## Executive Summary

**Probleem:** Wanneer kamerbeschikbaarheid wordt gewijzigd in `/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]`, worden alle prijzen (`price_per_person`) van **alle** kamertypes gereset naar €0 of verdwijnen ze.

**Root Cause:** De functie `applyRoomChanges` in `lib/database.ts` voert een `DELETE` + `INSERT` operatie uit op `room_type_counts`, waarbij:

1. **Alle** records worden verwijderd (inclusief prijzen)
2. **Nieuwe** records worden aangemaakt met **nieuwe UUIDs**
3. De nieuwe records bevatten **geen** prijsinformatie (`price_per_person`, `is_bookable`, `description_1/2/3`)
4. De Edge Function die prijzen update werkt op basis van **ID**, niet `room_type` string
5. Omdat IDs veranderen, kunnen prijzen niet meer worden gekoppeld

---

## 1. Data Structuur & Relaties

### 1.1 Database Schema

**Tabel: `room_type_counts`**

```sql
CREATE TABLE public.room_type_counts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    accommodation_id UUID NOT NULL REFERENCES trip_accommodations(id),
    room_type VARCHAR(50) NOT NULL,  -- e.g., '2-persoons', '3-persoons'
    count INTEGER NOT NULL DEFAULT 0,
    remarks TEXT,
    price_per_person NUMERIC,         -- ⚠️ PRIJZEN STAAN HIER
    is_bookable BOOLEAN DEFAULT true,
    price_label TEXT,
    description_1 TEXT,
    description_2 TEXT,
    description_3 TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(accommodation_id, room_type)
);
```

**Belangrijke Observaties:**

- Prijzen staan **in dezelfde tabel** als counts (`price_per_person`)
- Er is **geen aparte prijstabel** - alles zit in `room_type_counts`
- Koppeling gebeurt via **`id` (UUID)**, niet via `room_type` string
- `UNIQUE(accommodation_id, room_type)` voorkomt duplicaten per accommodation

### 1.2 ERD (Textual)

```
trip_accommodations (1) ──< (N) room_type_counts
                                │
                                ├─ id (UUID) [PRIMARY KEY]
                                ├─ accommodation_id (FK)
                                ├─ room_type (VARCHAR)
                                ├─ count (INTEGER)
                                ├─ price_per_person (NUMERIC) ⚠️
                                ├─ is_bookable (BOOLEAN)
                                ├─ description_1/2/3 (TEXT)
                                └─ remarks (TEXT)
```

**Geen Foreign Key Constraints:**

- Er zijn **geen** cascade delete constraints
- Er zijn **geen** referenties vanuit andere tabellen naar `room_type_counts.id`
- De koppeling is **logisch** (via `room_type` string) maar **operationeel** (via `id` UUID)

---

## 2. De Destructieve Actie: `applyRoomChanges`

### 2.1 Locatie

**Bestand:** `lib/database.ts`  
**Functie:** `roomTypeCountsService.applyRoomChanges`  
**Regel:** 6437-6715

### 2.2 De DELETE Operatie

```typescript
// Regel 6595-6605
console.log('Deleting existing room type counts for accommodation:', accommodationId);

const { error: deleteError } = await supabase
  .from('room_type_counts')
  .delete()
  .eq('accommodation_id', accommodationId); // ⚠️ VERWIJDERD ALLES!
```

**Impact:**

- **Alle** `room_type_counts` records voor deze accommodation worden verwijderd
- Dit betekent: **ALLE prijzen, descriptions, is_bookable flags** gaan verloren
- Geen cascade, maar directe data loss

### 2.3 De INSERT Operatie

```typescript
// Regel 6684-6689
const countsToInsert = Array.from(finalCounts.entries()).map(([roomType, data]) => ({
  accommodation_id: accommodationId,
  room_type: roomType,
  count: data.count,
  remarks: data.remarks,
  // ⚠️ GEEN price_per_person, is_bookable, description_1/2/3!
}));

// Regel 6701-6704
const { data, error } = await supabase
  .from('room_type_counts')
  .insert(countsToInsert) // ⚠️ NIEUWE RECORDS MET NIEUWE UUIDs
  .select();
```

**Probleem:**

1. **Nieuwe UUIDs:** Elke INSERT genereert nieuwe `id` waarden
2. **Geen prijsinformatie:** Alleen `count` en `remarks` worden meegenomen
3. **Geen descriptions:** `description_1/2/3` worden niet gekopieerd
4. **Geen is_bookable:** Default waarde wordt gebruikt (true)

### 2.4 Waarom Dit Gebeurt

**Flow:**

1. Gebruiker wijzigt kamerbeschikbaarheid (bijv. 14x 1-persoons → 15x 1-persoons)
2. `roomTypeCountsService.upsert()` wordt aangeroepen
3. `applyRoomChanges()` wordt uitgevoerd
4. **DELETE** alle bestaande records
5. **INSERT** nieuwe records (alleen count + remarks)
6. **Resultaat:** Prijzen zijn weg, nieuwe IDs zijn gegenereerd

---

## 3. De Prijs Update Flow

### 3.1 Frontend: Trip Booking Instellingen

**Bestand:** `app/dashboard/organisator/reizen/[id]/page.tsx`  
**Sectie:** "Trip Booking Instellingen" → "Kamertypes" tab  
**Regel:** 4234-4237

```typescript
<InputField
  type="number"
  value={roomType.price_per_person || ''}
  onChange={(value) => {
    const updated = [...bookingEditData.room_types]
    updated[index] = { ...updated[index], price_per_person: parseFloat(value) || 0 }
    setBookingEditData({ ...bookingEditData, room_types: updated })
  }}
/>
```

**Hoe prijzen worden opgehaald:**

- Regel 742-743: Prijzen worden opgehaald uit `room_type_counts` via `roomTypeCountsService.getByAccommodationId()`
- Regel 1204: Frontend gebruikt `rt.all_ids` om alle IDs met dezelfde `room_type` naam te vinden
- Regel 1229-1238: Elke ID krijgt dezelfde prijs toegewezen

### 3.2 Backend: Edge Function Update

**Bestand:** `supabase/functions/organizer-trip-booking-settings/index.ts`  
**Regel:** 317-410

```typescript
for (const roomType of validated.room_types) {
  // Verify that this room_type_count belongs to one of the trip's accommodations
  const { data: roomTypeData, error: roomTypeCheckError } = await supabase
    .from('room_type_counts')
    .select('id, accommodation_id, count')
    .eq('id', roomType.id) // ⚠️ ZOEKT OP ID, NIET OP room_type!
    .in('accommodation_id', accommodationIds)
    .single();

  // Update price_per_person
  const roomTypeUpdate: any = {
    updated_at: new Date().toISOString(),
  };
  if (roomType.price_per_person !== undefined && roomType.price_per_person !== null) {
    roomTypeUpdate.price_per_person = roomType.price_per_person;
  }

  // Update the room_type_count
  const { data: updatedRoomType, error: roomTypeError } = await supabase
    .from('room_type_counts')
    .update(roomTypeUpdate)
    .eq('id', roomType.id) // ⚠️ UPDATE OP ID!
    .select()
    .single();
}
```

**Kritiek Punt:**

- Edge Function werkt **uitsluitend** op basis van `id` (UUID)
- Als de ID verandert (door DELETE + INSERT), kan de Edge Function het record niet meer vinden
- **Geen fallback** naar `room_type` string matching

---

## 4. Waarom Andere Kamertypes Ook Op 0 Springen

### 4.1 Scenario

**Stap 1:** Gebruiker heeft 3 kamertypes:

- `2-persoons` (ID: `abc-123`, prijs: €500)
- `3-persoons` (ID: `def-456`, prijs: €600)
- `4-persoons` (ID: `ghi-789`, prijs: €700)

**Stap 2:** Gebruiker wijzigt alleen `2-persoons` van 14 → 15 kamers

**Stap 3:** `applyRoomChanges` wordt uitgevoerd:

```typescript
// DELETE alle records voor deze accommodation
DELETE FROM room_type_counts WHERE accommodation_id = 'xxx';

// INSERT nieuwe records
INSERT INTO room_type_counts (accommodation_id, room_type, count, remarks) VALUES
  ('xxx', '2-persoons', 15, ''),
  ('xxx', '3-persoons', 5, ''),   -- ⚠️ NIEUWE ID!
  ('xxx', '4-persoons', 3, '');   -- ⚠️ NIEUWE ID!
```

**Resultaat:**

- `2-persoons`: Nieuwe ID `xyz-111`, prijs = NULL
- `3-persoons`: Nieuwe ID `xyz-222`, prijs = NULL (was `def-456`)
- `4-persoons`: Nieuwe ID `xyz-333`, prijs = NULL (was `ghi-789`)

**Stap 4:** Frontend probeert prijzen op te slaan:

- Frontend heeft nog de **oude IDs** (`def-456`, `ghi-789`)
- Edge Function zoekt op deze IDs → **NIET GEVONDEN** (records zijn verwijderd)
- Prijzen worden niet geüpdatet → **Blijven NULL/0**

### 4.2 Alternatief Scenario: Frontend Heeft Nieuwe IDs

Als de frontend de nieuwe IDs heeft:

- Edge Function kan de records vinden
- **MAAR:** Als de gebruiker alleen `2-persoons` heeft bewerkt, worden alleen die prijzen meegestuurd
- Andere kamertypes (`3-persoons`, `4-persoons`) worden **niet** meegestuurd in de payload
- Edge Function update alleen records die in de payload zitten
- Andere records blijven met NULL prijzen

---

## 5. Betrokken Bestanden

### 5.1 Core Logic

| Bestand           | Functie/Regel                                                  | Beschrijving                                           |
| ----------------- | -------------------------------------------------------------- | ------------------------------------------------------ |
| `lib/database.ts` | `roomTypeCountsService.applyRoomChanges` (regel 6437-6715)     | **ROOT CAUSE:** DELETE + INSERT zonder prijsinformatie |
| `lib/database.ts` | `roomTypeCountsService.upsert` (regel 6315-6368)               | Roept `applyRoomChanges` aan                           |
| `lib/database.ts` | `roomTypeCountsService.getByAccommodationId` (regel 6286-6312) | Haalt room_type_counts op (inclusief prijzen)          |

### 5.2 Frontend

| Bestand                                                                          | Functie/Regel                                  | Beschrijving                                                |
| -------------------------------------------------------------------------------- | ---------------------------------------------- | ----------------------------------------------------------- |
| `app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/page.tsx` | `handleSaveAvailability` (regel 333-382)       | Slaat kamerbeschikbaarheid op → triggert `applyRoomChanges` |
| `app/dashboard/organisator/reizen/[id]/page.tsx`                                 | `saveBookingSettings` (regel 1169-1299)        | Slaat prijzen op via Edge Function                          |
| `app/dashboard/organisator/reizen/[id]/page.tsx`                                 | `bookingEditData.room_types` (regel 4234-4237) | UI voor prijs invoer                                        |

### 5.3 Backend (Edge Function)

| Bestand                                                       | Functie/Regel                         | Beschrijving                   |
| ------------------------------------------------------------- | ------------------------------------- | ------------------------------ |
| `supabase/functions/organizer-trip-booking-settings/index.ts` | Room type update loop (regel 317-410) | Update prijzen op basis van ID |

### 5.4 Database Schema

| Bestand                             | Beschrijving                                          |
| ----------------------------------- | ----------------------------------------------------- |
| `database_dump.sql`                 | Schema definitie `room_type_counts` (regel 4043-4059) |
| `create-room-type-counts-table.sql` | Migratie script voor `room_type_counts`               |

---

## 6. De Oorzaak: Samenvatting

### 6.1 Technische Oorzaak

1. **DELETE + INSERT Pattern:**
   - `applyRoomChanges` gebruikt een "drop and recreate" strategie
   - Alle records worden verwijderd, nieuwe worden aangemaakt
   - **Geen** migratie van bestaande data (prijzen, descriptions)

2. **ID-Based Updates:**
   - Edge Function werkt op basis van UUID (`id`)
   - Nieuwe records krijgen nieuwe UUIDs
   - Oude IDs bestaan niet meer → updates falen

3. **Incomplete Data Migration:**
   - Bij INSERT worden alleen `count` en `remarks` meegenomen
   - `price_per_person`, `is_bookable`, `description_1/2/3` worden **niet** gekopieerd

### 6.2 Business Logic Oorzaak

**Assumptie:** De codebase gaat ervan uit dat:

- `room_type_counts` alleen counts bevat (niet prijzen)
- Prijzen worden apart beheerd (maar ze staan in dezelfde tabel!)
- Wijziging van counts is onafhankelijk van prijzen (maar ze delen dezelfde records!)

**Realiteit:**

- Prijzen en counts staan in **dezelfde tabel**
- Wijziging van counts **moet** prijzen behouden
- IDs mogen **niet** veranderen als prijzen al zijn ingesteld

---

## 7. Aanbevolen Oplossingen

### 7.1 Oplossing 1: Preserve Existing Data bij INSERT (Aanbevolen)

**Wijziging in `applyRoomChanges`:**

```typescript
// VOOR DELETE: Haal bestaande data op
const existingCountsData = await this.getByAccommodationId(accommodationId);

// Maak een map van bestaande prijzen/descriptions per room_type
const existingDataMap = new Map<
  string,
  {
    price_per_person: number | null;
    is_bookable: boolean;
    description_1: string | null;
    description_2: string | null;
    description_3: string | null;
  }
>();

existingCountsData.forEach((existing) => {
  existingDataMap.set(existing.room_type, {
    price_per_person: existing.price_per_person,
    is_bookable: existing.is_bookable ?? true,
    description_1: existing.description_1,
    description_2: existing.description_2,
    description_3: existing.description_3,
  });
});

// Bij INSERT: Gebruik bestaande data
const countsToInsert = Array.from(finalCounts.entries()).map(([roomType, data]) => {
  const existing = existingDataMap.get(roomType) || {};
  return {
    accommodation_id: accommodationId,
    room_type: roomType,
    count: data.count,
    remarks: data.remarks,
    price_per_person: existing.price_per_person ?? null, // ✅ PRESERVE
    is_bookable: existing.is_bookable ?? true, // ✅ PRESERVE
    description_1: existing.description_1 ?? null, // ✅ PRESERVE
    description_2: existing.description_2 ?? null, // ✅ PRESERVE
    description_3: existing.description_3 ?? null, // ✅ PRESERVE
  };
});
```

**Voordelen:**

- ✅ Behoudt alle bestaande prijzen en descriptions
- ✅ Minimale code wijziging
- ✅ Backwards compatible

**Nadelen:**

- ⚠️ Nieuwe IDs worden nog steeds gegenereerd (Edge Function moet nieuwe IDs krijgen)

### 7.2 Oplossing 2: UPDATE in plaats van DELETE + INSERT

**Wijziging in `applyRoomChanges`:**

```typescript
// In plaats van DELETE + INSERT, gebruik UPDATE + INSERT voor nieuwe types

// 1. UPDATE bestaande records
for (const [roomType, data] of finalCounts.entries()) {
  const existing = existingCountsData.find((e) => e.room_type === roomType);
  if (existing) {
    // UPDATE bestaand record (behoud ID en alle velden)
    await supabase
      .from('room_type_counts')
      .update({
        count: data.count,
        remarks: data.remarks,
        updated_at: new Date().toISOString(),
        // ⚠️ NIET price_per_person, is_bookable, descriptions updaten!
        // Die blijven zoals ze zijn
      })
      .eq('id', existing.id);
  }
}

// 2. INSERT alleen nieuwe types (die nog niet bestaan)
const newTypes = Array.from(finalCounts.entries())
  .filter(([roomType]) => !existingCountsData.some((e) => e.room_type === roomType))
  .map(([roomType, data]) => ({
    accommodation_id: accommodationId,
    room_type: roomType,
    count: data.count,
    remarks: data.remarks,
  }));

if (newTypes.length > 0) {
  await supabase.from('room_type_counts').insert(newTypes);
}

// 3. DELETE alleen types die niet meer bestaan
const typesToDelete = existingCountsData
  .filter((existing) => !finalCounts.has(existing.room_type))
  .map((e) => e.id);

if (typesToDelete.length > 0) {
  await supabase.from('room_type_counts').delete().in('id', typesToDelete);
}
```

**Voordelen:**

- ✅ Behoudt IDs (Edge Function blijft werken)
- ✅ Behoudt alle prijzen en descriptions
- ✅ Alleen wijzigingen worden doorgevoerd

**Nadelen:**

- ⚠️ Complexere logica (UPDATE + INSERT + DELETE)
- ⚠️ Meer database queries (maar wel efficiënter)

### 7.3 Oplossing 3: Edge Function Aanpassen (Niet Aanbevolen)

**Wijziging:** Edge Function zoekt op `room_type` + `accommodation_id` in plaats van alleen `id`.

**Nadelen:**

- ⚠️ Breaking change voor bestaande code
- ⚠️ Losse oplossing (lost root cause niet op)
- ⚠️ Kan conflicten veroorzaken bij meerdere accommodations met zelfde room_type

---

## 8. Aanbevolen Implementatie

**Kies Oplossing 2 (UPDATE + INSERT + DELETE):**

1. **Behoudt IDs:** Edge Function blijft werken zonder wijzigingen
2. **Behoudt Data:** Alle prijzen en descriptions blijven intact
3. **Efficiënt:** Alleen wijzigingen worden doorgevoerd
4. **Veilig:** Geen data loss risico

**Implementatie Stappen:**

1. Refactor `applyRoomChanges` om UPDATE te gebruiken voor bestaande types
2. INSERT alleen voor nieuwe types
3. DELETE alleen voor verwijderde types
4. Test met bestaande prijzen om te verifiëren dat ze behouden blijven

---

## 9. Test Scenario's

### 9.1 Test 1: Wijzig Count, Behoud Prijs

**Setup:**

- Accommodation heeft `2-persoons` (count: 10, prijs: €500)
- Gebruiker wijzigt count naar 15

**Verwacht Resultaat:**

- Count = 15
- Prijs = €500 (ongewijzigd)

### 9.2 Test 2: Voeg Nieuw Type Toe

**Setup:**

- Accommodation heeft `2-persoons` (count: 10, prijs: €500)
- Gebruiker voegt `3-persoons` toe (count: 5)

**Verwacht Resultaat:**

- `2-persoons`: count = 10, prijs = €500 (ongewijzigd)
- `3-persoons`: count = 5, prijs = NULL (nieuw type)

### 9.3 Test 3: Verwijder Type

**Setup:**

- Accommodation heeft `2-persoons` (count: 10, prijs: €500) en `3-persoons` (count: 5, prijs: €600)
- Gebruiker verwijdert `3-persoons`

**Verwacht Resultaat:**

- `2-persoons`: count = 10, prijs = €500 (ongewijzigd)
- `3-persoons`: record verwijderd

### 9.4 Test 4: Wijzig Meerdere Types

**Setup:**

- Accommodation heeft 3 types met verschillende prijzen
- Gebruiker wijzigt counts van alle 3 types

**Verwacht Resultaat:**

- Alle counts gewijzigd
- Alle prijzen behouden

---

## 10. Conclusie

**Root Cause:** `applyRoomChanges` gebruikt een DELETE + INSERT strategie die alle bestaande data (prijzen, descriptions) verliest en nieuwe UUIDs genereert, waardoor de Edge Function prijzen niet meer kan updaten.

**Impact:** Kritiek - Gebruikers verliezen alle prijsinformatie bij elke wijziging van kamerbeschikbaarheid.

**Oplossing:** Refactor naar UPDATE + INSERT + DELETE strategie die bestaande data behoudt en IDs intact laat.

**Prioriteit:** Hoog - Dit is een data loss bug die directe impact heeft op de business.
