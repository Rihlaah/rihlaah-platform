# Performance Analyse: Kamerindeling Functionaliteit

## Executive Summary

De kamerindeling functionaliteit ervaart ernstige performance problemen met frequente `Statement Timeout` errors. Deze analyse identificeert de belangrijkste bottlenecks en biedt concrete oplossingsstrategieën.

**Kernprobleem:** Te veel sequentiële database queries en client-side iteraties die timeouts veroorzaken bij grote datasets.

---

## 1. Identificatie van N+1 & Sequentiële Bottlenecks

### 1.1 Kritieke Bottleneck: `roomTypeCountsService.upsert`

**Locatie:** `lib/database.ts` (regel ~6700-6726)

**Probleem:**

```typescript
// ❌ PROBLEEM: N queries voor N updates
const updatePromises = updatesToPerform.map(update =>
  supabase
    .from('room_type_counts')
    .update({...})
    .eq('id', update.id)
    .select()
)

const updateResults = await Promise.all(updatePromises)
```

**Impact:**

- Voor 5 room types = 5 aparte UPDATE queries
- Elke query heeft overhead (network latency, query parsing)
- Bij grote datasets: exponentieel langzamer

**Oplossing:**

- Gebruik Supabase RPC functie voor bulk updates
- Of: Gebruik `UPDATE ... FROM VALUES` via raw SQL

---

### 1.2 Sequentiële Data Loading in `loadData`

**Locatie:** `app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/page.tsx` (regel 126-220)

**Probleem:**

```typescript
// ❌ PROBLEEM: 5+ sequentiële await calls
const tripData = await tripService.getWithDetails(tripId)        // Query 1
await checkAccommodationsWithRoomData()                          // Query 2
await loadRoomTypeCounts()                                       // Query 3
const { unassigned, manualRemovalLog, enrichedData } =
  await loadRoomAvailability(tripData)                            // Query 4 + 5 (rooms + bookings)
const persistentReasons = await
  unassignedPilgrimReasonsService.getByAccommodationId(...)      // Query 6
```

**Impact:**

- Totale laadtijd = som van alle queries
- Network latency wordt vermenigvuldigd
- Bij trage database: cumulatief effect

**Oplossing:**

- Paralleliseer onafhankelijke queries met `Promise.all()`
- Combineer gerelateerde queries in één RPC call

---

### 1.3 Automatische Toewijzing: Al Geoptimaliseerd ✅

**Locatie:** `lib/automaticRoomAssignment.ts`

**Status:** **GOED** - Gebruikt al bulk inserts:

```typescript
// ✅ GOED: Bulk insert
const { error } = await supabase.from('room_assignments').insert(inserts); // Alle assignments in één query
```

**Geen actie nodig** - Dit is al geoptimaliseerd.

---

### 1.4 Room Changes: Gedeeltelijk Geoptimaliseerd

**Locatie:** `lib/database.ts` - `applyRoomChanges` (regel ~6440-6587)

**Status:** **GOED** voor bulk deletes, maar kan beter:

- ✅ Bulk delete assignments: `delete().in('id', assignmentIds)`
- ✅ Bulk delete rooms: `delete().in('id', roomIds)`
- ✅ Bulk insert rooms: `insert(newRooms)`

**Klein verbeterpunt:**

- Room type counts update gebeurt nog via `upsert` (zie 1.1)

---

### 1.5 TripDetailPage: Room Occupancy API

**Locatie:** `app/api/trips/[tripId]/room-occupancy/route.ts` (regel 56-188)

**Probleem:**

```typescript
// ❌ PROBLEEM: Loop met await calls (maar wel parallel via Promise.all)
const accommodationsWithOccupancy = await Promise.all(
  accommodations.map(async (accommodation) => {
    // Voor ELKE accommodatie: 2 aparte queries
    const { data: roomAvailability } = await supabaseAdmin
      .from('room_availability')
      .select('*')
      .eq('accommodation_id', accommodation.id);

    const { data: roomAssignments } = await supabaseAdmin
      .from('room_assignments')
      .select(`*, room:room_availability(...), pilgrim:pilgrims(...)`)
      .in('room_availability_id', roomIds);
  }),
);
```

**Impact:**

- Voor 3 accommodaties = 6 queries (wel parallel, maar nog steeds veel)
- Elke query heeft overhead
- Bij veel accommodaties: veel queries tegelijk

**Oplossing:**

- Combineer queries in één RPC functie
- Of: Gebruik één query met joins voor alle accommodaties tegelijk

---

## 2. Analyse van Query Zwaarte

### 2.1 `roomAvailabilityService.getByAccommodationId`

**Status:** ✅ **GEOPTIMALISEERD**

**Huidige Query:**

```typescript
.select(`
  *,
  assignments:room_assignments(
    id, pilgrim_id, assigned_at, assigned_by,
    pilgrim:pilgrims(id, voornaam, achternaam, email, mobiel, profielfoto_url)
  )
`)
```

**Geen nested `trip_pilgrims` meer** - Dit is correct geoptimaliseerd.

---

### 2.2 `roomAssignmentService.getByAccommodationId`

**Status:** ✅ **GEOPTIMALISEERD**

**Huidige Query:**

```typescript
.select(`
  *,
  pilgrim:pilgrims(id, voornaam, achternaam, email, mobiel, profielfoto_url),
  room:room_availability(id, room_number, room_type, accommodation_id)
`)
```

**Geen nested `trip_pilgrims` meer** - Dit is correct geoptimaliseerd.

---

### 2.3 Frontend Data Enrichment

**Locatie:** `page.tsx` - `loadRoomAvailability` (regel 258-363)

**Status:** ✅ **GOED** - Aparte lichte query:

```typescript
// Lichte query voor room_type_booked
const { data: bookings } = await supabase
  .from('trip_pilgrims')
  .select('pilgrim_id, room_type_booked')
  .eq('trip_id', tripId);
```

**Geen probleem** - Dit is efficiënt.

---

## 3. Data Flow & State Management

### 3.1 Onnodige Herladingen

**Probleem 1: Na Automatische Toewijzing**

```typescript
// ❌ PROBLEEM: Volledige herlading na assignment
await loadRoomAvailability(); // Herlaadt alles
await loadRoomTypeCounts(); // Herlaadt alles
```

**Impact:**

- Na automatische toewijzing wordt ALLE data opnieuw opgehaald
- Dit is onnodig - we weten al wat er is toegewezen

**Oplossing:**

- Update alleen de state met de resultaten van de assignment
- Herlaad alleen als er errors zijn

---

### 3.2 Event-Driven Reloads

**Locatie:** `page.tsx` (regel 111-124)

**Probleem:**

```typescript
// ❌ PROBLEEM: Volledige reload bij elke wijziging
window.addEventListener('roomDataChanged', () => {
  loadData(); // Herlaadt ALLES
});
```

**Impact:**

- Elke wijziging in bewerkingspagina triggert volledige reload
- Dit is te zwaar voor kleine wijzigingen

**Oplossing:**

- Stuur alleen de gewijzigde data via event
- Update state optimistisch

---

### 3.3 useEffect Dependencies

**Locatie:** `page.tsx` (regel 94-98)

**Status:** ✅ **GOED** - Correcte dependencies:

```typescript
useEffect(() => {
  if (user) {
    loadData();
  }
}, [user, tripId, accommodationId]);
```

**Geen probleem** - Triggers alleen bij relevante wijzigingen.

---

### 3.4 TripDetailPage: Room Occupancy Fetching

**Locatie:** `app/dashboard/organisator/reizen/[id]/page.tsx`

**Probleem:**

- `fetchRoomOccupancyData()` wordt aangeroepen via API endpoint
- Deze endpoint (`/api/trips/[tripId]/room-occupancy`) kan zware queries bevatten
- Wordt mogelijk meerdere keren aangeroepen

**Aanbeveling:** Analyseer deze API endpoint apart.

---

## 4. Aanbevelingen voor Bulk/RPC Aanpak

### 4.1 Prioriteit 1: Bulk Update Room Type Counts

**Huidige Implementatie:**

```typescript
// ❌ N queries voor N updates
const updatePromises = updatesToPerform.map(update =>
  supabase.from('room_type_counts').update({...}).eq('id', update.id)
)
await Promise.all(updatePromises)
```

**Aanbevolen Oplossing: Supabase RPC Functie**

**Stap 1: Maak Postgres Functie**

```sql
CREATE OR REPLACE FUNCTION bulk_update_room_type_counts(
  updates JSONB
)
RETURNS void AS $$
DECLARE
  update_item JSONB;
BEGIN
  FOR update_item IN SELECT * FROM jsonb_array_elements(updates)
  LOOP
    UPDATE room_type_counts
    SET
      count = (update_item->>'count')::INTEGER,
      remarks = update_item->>'remarks',
      updated_at = NOW()
    WHERE id = (update_item->>'id')::UUID;
  END LOOP;
END;
$$ LANGUAGE plpgsql;
```

**Stap 2: Gebruik in TypeScript**

```typescript
// ✅ 1 query voor N updates
const updatesJson = updatesToPerform.map((u) => ({
  id: u.id,
  count: u.count,
  remarks: u.remarks,
}));

const { error } = await supabase.rpc('bulk_update_room_type_counts', {
  updates: updatesJson,
});
```

**Verwachte Verbetering:** 5x sneller bij 5 updates

---

### 4.2 Prioriteit 2: Paralleliseer Data Loading

**Huidige Implementatie:**

```typescript
// ❌ Sequentiële loading
const tripData = await tripService.getWithDetails(tripId)
await checkAccommodationsWithRoomData()
await loadRoomTypeCounts()
const { ... } = await loadRoomAvailability(tripData)
const persistentReasons = await unassignedPilgrimReasonsService.getByAccommodationId(...)
```

**Aanbevolen Oplossing:**

```typescript
// ✅ Parallel loading voor onafhankelijke queries
const [tripData, accommodationsWithData, roomTypeCounts, persistentReasons] = await Promise.all([
  tripService.getWithDetails(tripId),
  roomCopyService.getAccommodationsWithRoomData(tripId, accommodationId),
  roomTypeCountsService.getByAccommodationId(accommodationId),
  unassignedPilgrimReasonsService.getByAccommodationId(accommodationId),
]);

// Dan pas loadRoomAvailability (heeft tripData nodig)
const { unassigned, manualRemovalLog, enrichedData } = await loadRoomAvailability(tripData);
```

**Verwachte Verbetering:** 40-60% sneller (4 queries parallel i.p.v. sequentieel)

---

### 4.3 Prioriteit 3: Optimistische State Updates

**Huidige Implementatie:**

```typescript
// ❌ Volledige reload na wijziging
await roomAssignmentService.assignPilgrim({...})
await loadRoomData()  // Herlaadt ALLES
```

**Aanbevolen Oplossing:**

```typescript
// ✅ Optimistische update
const newAssignment = await roomAssignmentService.assignPilgrim({...})

// Update state direct (zonder reload)
setRoomAvailability(prev => prev.map(room =>
  room.id === newAssignment.room_availability_id
    ? { ...room, assignments: [...room.assignments, newAssignment] }
    : room
))

// Optioneel: Stil herladen op achtergrond voor sync
loadRoomData(false).catch(err => console.error('Background reload failed:', err))
```

**Verwachte Verbetering:** Directe UI update, geen wachttijd

---

### 4.4 Prioriteit 4: Combineer Gerelateerde Queries

**Huidige Implementatie:**

```typescript
// ❌ 2 aparte queries
const rooms = await roomAvailabilityService.getByAccommodationId(accommodationId);
const { data: bookings } = await supabase
  .from('trip_pilgrims')
  .select('pilgrim_id, room_type_booked')
  .eq('trip_id', tripId);
```

**Aanbevolen Oplossing: Supabase RPC Functie**

**Stap 1: Maak Postgres Functie**

```sql
CREATE OR REPLACE FUNCTION get_rooms_with_bookings(
  p_accommodation_id UUID,
  p_trip_id UUID
)
RETURNS TABLE (
  -- room_availability fields
  id UUID,
  room_number VARCHAR,
  room_type VARCHAR,
  max_occupancy INTEGER,
  -- assignment fields
  assignment_id UUID,
  pilgrim_id UUID,
  -- pilgrim fields
  pilgrim_voornaam VARCHAR,
  pilgrim_achternaam VARCHAR,
  -- booking field
  room_type_booked VARCHAR
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    ra.id,
    ra.room_number,
    ra.room_type,
    ra.max_occupancy,
    ra_ass.id as assignment_id,
    ra_ass.pilgrim_id,
    p.voornaam as pilgrim_voornaam,
    p.achternaam as pilgrim_achternaam,
    tp.room_type_booked
  FROM room_availability ra
  LEFT JOIN room_assignments ra_ass ON ra_ass.room_availability_id = ra.id
  LEFT JOIN pilgrims p ON p.id = ra_ass.pilgrim_id
  LEFT JOIN trip_pilgrims tp ON tp.pilgrim_id = p.id AND tp.trip_id = p_trip_id
  WHERE ra.accommodation_id = p_accommodation_id
  ORDER BY ra.room_number, ra_ass.assigned_at;
END;
$$ LANGUAGE plpgsql;
```

**Stap 2: Gebruik in TypeScript**

```typescript
// ✅ 1 query voor alles
const { data, error } = await supabase.rpc('get_rooms_with_bookings', {
  p_accommodation_id: accommodationId,
  p_trip_id: tripId,
});

// Transform naar gewenste structuur
const enrichedRooms = transformRpcResult(data);
```

**Verwachte Verbetering:** 50% sneller (1 query i.p.v. 2)

---

### 4.5 Prioriteit 5: Cache Room Type Counts

**Probleem:** Room type counts worden meerdere keren opgehaald tijdens één sessie.

**Oplossing:**

- Cache room type counts in React state
- Alleen herladen bij expliciete wijzigingen
- Gebruik React Query of SWR voor automatische caching

---

## 5. Concrete Implementatie Stappenplan

### Fase 1: Quick Wins (1-2 dagen)

**1.1 Paralleliseer Data Loading**

- **Bestand:** `app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/page.tsx`
- **Wijziging:** Gebruik `Promise.all()` voor onafhankelijke queries in `loadData`
- **Verwachte Impact:** 40-60% sneller laden

**1.2 Optimistische State Updates**

- **Bestand:** `app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/bewerken/page.tsx`
- **Wijziging:** Update state direct na `assignPilgrim` / `removePilgrim`
- **Verwachte Impact:** Directe UI feedback, geen wachttijd

**1.3 Verwijder Onnodige Reloads**

- **Bestand:** `page.tsx` - `handleAutomaticRoomAssignment`
- **Wijziging:** Update state met resultaten i.p.v. volledige reload
- **Verwachte Impact:** 50% sneller na automatische toewijzing

---

### Fase 2: Database Optimalisaties (3-5 dagen)

**2.1 Maak Bulk Update RPC Functie**

- **Bestand:** Nieuwe SQL migration
- **Functie:** `bulk_update_room_type_counts(updates JSONB)`
- **Wijziging:** `lib/database.ts` - `roomTypeCountsService.upsert`
- **Verwachte Impact:** 5x sneller bij meerdere updates

**2.2 Maak Combined Rooms Query RPC**

- **Bestand:** Nieuwe SQL migration
- **Functie:** `get_rooms_with_bookings(p_accommodation_id, p_trip_id)`
- **Wijziging:** `lib/database.ts` - `roomAvailabilityService.getByAccommodationId`
- **Verwachte Impact:** 50% sneller (1 query i.p.v. 2)

**2.3 Optimaliseer Room Occupancy API**

- **Bestand:** `app/api/trips/[tripId]/room-occupancy/route.ts`
- **Probleem:** Loop met await calls per accommodatie (2 queries per accommodatie)
- **Oplossing:** Maak RPC functie die alle accommodaties in één keer ophaalt
- **Verwachte Impact:** 60-70% sneller (1 query i.p.v. 2N queries)

---

### Fase 3: Advanced Optimizations (5-7 dagen)

**3.1 Implementeer React Query / SWR**

- **Doel:** Automatische caching en background refetching
- **Voordeel:** Minder onnodige queries, betere UX

**3.2 Implementeer Paginatie**

- **Doel:** Laad kamers in batches (bijv. 50 per keer)
- **Voordeel:** Sneller eerste render, lazy loading

**3.3 Implementeer Debouncing**

- **Doel:** Debounce search queries en filters
- **Voordeel:** Minder queries tijdens typen

---

## 6. Geschatte Performance Verbetering

### Huidige Performance (Geschat)

- **Initial Load:** 3-5 seconden (bij 50+ pelgrims, 20+ kamers)
- **Na Automatische Toewijzing:** 5-8 seconden (volledige reload)
- **Bij Wijziging:** 2-3 seconden (volledige reload)

### Na Fase 1 (Quick Wins)

- **Initial Load:** 1.5-2.5 seconden (40-50% sneller)
- **Na Automatische Toewijzing:** 1-2 seconden (75% sneller)
- **Bij Wijziging:** <0.5 seconden (optimistische update)

### Na Fase 2 (Database Optimalisaties)

- **Initial Load:** 0.8-1.5 seconden (70-80% sneller)
- **Na Automatische Toewijzing:** 0.5-1 seconden (85% sneller)
- **Bij Wijziging:** <0.3 seconden (optimistische update)

### Na Fase 3 (Advanced)

- **Initial Load:** 0.5-1 seconden (80-90% sneller)
- **Na Automatische Toewijzing:** 0.3-0.5 seconden (90% sneller)
- **Bij Wijziging:** <0.2 seconden (optimistische update)

---

## 7. Risico's & Overwegingen

### 7.1 Database Migrations

- **Risico:** Nieuwe RPC functies moeten getest worden
- **Mitigatie:** Test eerst in development, gebruik transactions

### 7.2 Backward Compatibility

- **Risico:** Oude code kan nog oude queries gebruiken
- **Mitigatie:** Houd oude functies beschikbaar tijdens transitie

### 7.3 Data Consistency

- **Risico:** Optimistische updates kunnen inconsistent zijn
- **Mitigatie:** Background sync voor verificatie

---

## 8. Monitoring & Validatie

### 8.1 Performance Metrics

- **Meet:** Query execution time (via Supabase dashboard)
- **Meet:** Page load time (via browser DevTools)
- **Meet:** Timeout frequency (via error logs)

### 8.2 Test Scenarios

1. **Kleine Dataset:** 10 pelgrims, 5 kamers
2. **Middel Dataset:** 50 pelgrims, 20 kamers
3. **Grote Dataset:** 200+ pelgrims, 50+ kamers

### 8.3 Success Criteria

- ✅ Geen timeouts bij datasets < 200 pelgrims
- ✅ Initial load < 2 seconden
- ✅ Wijzigingen < 0.5 seconden

---

## 9. Samenvatting van Bottlenecks

### Kritieke Bottlenecks (Moeten Direct Opgelost Worden)

1. **`roomTypeCountsService.upsert` - N queries voor N updates**
   - **Impact:** Hoog
   - **Oplossing:** Bulk update RPC functie
   - **Prioriteit:** 1

2. **Sequentiële Data Loading in `loadData`**
   - **Impact:** Hoog
   - **Oplossing:** Paralleliseer met `Promise.all()`
   - **Prioriteit:** 1

3. **Volledige Reload na Automatische Toewijzing**
   - **Impact:** Medium
   - **Oplossing:** Optimistische state updates
   - **Prioriteit:** 2

### Medium Bottlenecks

4. **2 Aparte Queries voor Rooms + Bookings**
   - **Impact:** Medium
   - **Oplossing:** Combined RPC functie
   - **Prioriteit:** 2

5. **Event-Driven Volledige Reloads**
   - **Impact:** Medium
   - **Oplossing:** Optimistische updates + background sync
   - **Prioriteit:** 3

### Low Priority

6. **Room Occupancy API Endpoint**
   - **Impact:** Laag (alleen TripDetailPage)
   - **Oplossing:** Analyseer apart
   - **Prioriteit:** 3

---

## 10. Code Voorbeelden

### 10.1 Paralleliseer Data Loading

**Voor:**

```typescript
const loadData = async () => {
  const tripData = await tripService.getWithDetails(tripId)
  await checkAccommodationsWithRoomData()
  await loadRoomTypeCounts()
  const { ... } = await loadRoomAvailability(tripData)
  const persistentReasons = await unassignedPilgrimReasonsService.getByAccommodationId(...)
}
```

**Na:**

```typescript
const loadData = async () => {
  // Parallel load onafhankelijke data
  const [tripData, accommodationsWithData, roomTypeCounts, persistentReasons] = await Promise.all([
    tripService.getWithDetails(tripId),
    roomCopyService.getAccommodationsWithRoomData(tripId, accommodationId),
    roomTypeCountsService.getByAccommodationId(accommodationId),
    unassignedPilgrimReasonsService.getByAccommodationId(accommodationId),
  ]);

  // Dan pas loadRoomAvailability (heeft tripData nodig)
  const { unassigned, manualRemovalLog, enrichedData } = await loadRoomAvailability(tripData);

  // Update state
  setTrip(tripData);
  setRoomTypeCounts(roomTypeCounts);
  // ... etc
};
```

---

### 10.2 Bulk Update RPC Functie

**SQL Migration:**

```sql
CREATE OR REPLACE FUNCTION bulk_update_room_type_counts(
  p_updates JSONB
)
RETURNS void AS $$
DECLARE
  update_item JSONB;
BEGIN
  FOR update_item IN SELECT * FROM jsonb_array_elements(p_updates)
  LOOP
    UPDATE room_type_counts
    SET
      count = (update_item->>'count')::INTEGER,
      remarks = COALESCE(update_item->>'remarks', remarks),
      updated_at = NOW()
    WHERE id = (update_item->>'id')::UUID;
  END LOOP;
END;
$$ LANGUAGE plpgsql;
```

**TypeScript:**

```typescript
async upsert(accommodationId: string, roomTypeCounts: Array<{...}>) {
  // ... existing logic voor additions/deletions ...

  // Bulk update i.p.v. N queries
  if (updatesToPerform.length > 0) {
    const updatesJson = updatesToPerform.map(u => ({
      id: u.id,
      count: u.count,
      remarks: u.remarks || null
    }))

    const { error } = await supabase.rpc('bulk_update_room_type_counts', {
      p_updates: updatesJson
    })

    if (error) throw new Error(`Bulk update failed: ${error.message}`)
  }
}
```

---

### 10.3 Optimistische State Updates

**Voor:**

```typescript
const handleAddPilgrim = async (pilgrimId: string) => {
  await roomAssignmentService.assignPilgrim({...})
  await loadRoomData()  // Volledige reload
}
```

**Na:**

```typescript
const handleAddPilgrim = async (pilgrimId: string) => {
  // Optimistische update
  const tempAssignment = { id: `temp-${Date.now()}`, pilgrim_id: pilgrimId, ... }
  setRoomAvailability(prev => prev.map(room =>
    room.id === selectedRoom.id
      ? { ...room, assignments: [...room.assignments, tempAssignment] }
      : room
  ))

  // API call
  const newAssignment = await roomAssignmentService.assignPilgrim({...})

  // Vervang temp met echte data
  setRoomAvailability(prev => prev.map(room =>
    room.id === selectedRoom.id
      ? { ...room, assignments: room.assignments.map(a =>
          a.id === tempAssignment.id ? newAssignment : a
        )}
      : room
  ))

  // Optioneel: Background sync
  loadRoomData(false).catch(err => console.error('Background sync failed:', err))
}
```

---

## 11. Conclusie

De belangrijkste performance bottlenecks zijn:

1. **N queries voor N updates** in `roomTypeCountsService.upsert`
2. **Sequentiële data loading** in `loadData`
3. **Volledige reloads** na wijzigingen

**Aanbevolen Aanpak:**

1. Start met Fase 1 (Quick Wins) - Directe impact, weinig risico
2. Implementeer Fase 2 (Database Optimalisaties) - Grootste performance winst
3. Overweeg Fase 3 (Advanced) - Voor verdere optimalisatie

**Verwachte Totale Verbetering:** 70-90% sneller bij grote datasets.

---

**Einde Analyse**
