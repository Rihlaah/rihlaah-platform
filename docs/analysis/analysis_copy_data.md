# Performance Analyse: Kamerdata Overnemen Functionaliteit

## Executive Summary

De "Kamerdata overnemen" functionaliteit (`copyAllRoomData`) is extreem traag bij grote hoeveelheden data door een **N+1 query probleem**. Bij het kopiëren van 50 kamers met 100 pelgrims worden er **202+ database queries** uitgevoerd in plaats van enkele bulk operaties.

**Kernprobleem:** Elke kamer en elke assignment wordt individueel aangemaakt via aparte database calls, wat resulteert in honderden round-trips naar de database.

---

## 1. Flow Tracering

### 1.1 Entry Point: `handleCopyRoomData`

**Locatie:** `app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/page.tsx` (regel 650-670)

```typescript
const handleCopyRoomData = async () => {
  // ...
  await roomCopyService.copyAllRoomData(selectedSourceAccommodation, accommodationId);
  await loadRoomTypeCounts();
  await loadRoomAvailability();
  // ...
};
```

**Flow:**

1. Aanroep naar `roomCopyService.copyAllRoomData()`
2. Na voltooiing: Herlaad room type counts en room availability

---

### 1.2 Main Function: `copyAllRoomData`

**Locatie:** `lib/database.ts` (regel 7454-7474)

```typescript
async copyAllRoomData(fromAccommodationId: string, toAccommodationId: string) {
  // Copy room type counts first
  const roomTypeCounts = await this.copyRoomTypeCounts(fromAccommodationId, toAccommodationId)

  // Copy room assignments
  const roomAssignments = await this.copyRoomAssignments(fromAccommodationId, toAccommodationId)

  return { roomTypeCounts, roomAssignments }
}
```

**Flow:**

1. Eerst `copyRoomTypeCounts()` (sequentiële uitvoering)
2. Dan `copyRoomAssignments()` (sequentiële uitvoering)

---

### 1.3 Room Type Counts Copy: `copyRoomTypeCounts`

**Locatie:** `lib/database.ts` (regel 7363-7396)

```typescript
async copyRoomTypeCounts(fromAccommodationId: string, toAccommodationId: string) {
  // Query 1: Haal source room type counts op
  const sourceRoomTypeCounts = await roomTypeCountsService.getByAccommodationId(fromAccommodationId)

  // Query 2: Verwijder bestaande room type counts
  await roomTypeCountsService.deleteByAccommodationId(toAccommodationId)

  // Query 3: Upsert nieuwe room type counts (gebruikt nu RPC - geoptimaliseerd!)
  await roomTypeCountsService.upsert(toAccommodationId, roomTypeCountsToCopy)

  // Query 4: Haal opnieuw op voor return
  const copiedCounts = await roomTypeCountsService.getByAccommodationId(toAccommodationId)

  return copiedCounts
}
```

**Status:** ✅ **REDELIJK GEOPTIMALISEERD**

- Gebruikt nu RPC functie voor bulk upsert (geen N queries meer)
- Maar nog steeds 4 queries totaal (kan naar 2-3)

---

### 1.4 Room Assignments Copy: `copyRoomAssignments` ⚠️ **KRITIEKE BOTTLENECK**

**Locatie:** `lib/database.ts` (regel 7399-7451)

```typescript
async copyRoomAssignments(fromAccommodationId: string, toAccommodationId: string) {
  // Query 1: Haal source rooms op
  const sourceRoomAvailability = await roomAvailabilityService.getByAccommodationId(fromAccommodationId)

  // Query 2: Haal bestaande rooms op
  const existingRooms = await roomAvailabilityService.getByAccommodationId(toAccommodationId)

  // ❌ BOTTLENECK 1: Loop met DELETE queries
  for (const room of existingRooms) {
    await roomAvailabilityService.delete(room.id)  // N queries!
  }

  // ❌ BOTTLENECK 2: Loop met CREATE queries
  for (const sourceRoom of sourceRoomAvailability) {
    // Query per kamer: CREATE
    const newRoom = await roomAvailabilityService.create({...})  // N queries!

    // ❌ BOTTLENECK 3: Nested loop met ASSIGN queries
    if (sourceRoom.assignments && sourceRoom.assignments.length > 0) {
      for (const assignment of sourceRoom.assignments) {
        await roomAssignmentService.assignPilgrim({...})  // M queries!
      }
    }
  }

  return copiedRooms
}
```

**Query Breakdown:**

- Query 1: Haal source rooms op (1 query)
- Query 2: Haal existing rooms op (1 query)
- Loop 1: DELETE elke bestaande kamer (N queries, waar N = aantal bestaande kamers)
- Loop 2: CREATE elke source kamer (N queries, waar N = aantal source kamers)
- Loop 3: ASSIGN elke pelgrim (M queries, waar M = totaal aantal assignments)

---

## 2. Identificatie van Bottlenecks

### 2.1 N+1 Query Problemen

#### **Bottleneck 1: Delete Loop (Regel 7413-7415)**

```typescript
for (const room of existingRooms) {
  await roomAvailabilityService.delete(room.id); // ❌ N queries
}
```

**Probleem:**

- Elke kamer wordt apart verwijderd
- Voor 50 kamers = 50 DELETE queries
- Elke query heeft overhead (network latency, query parsing, transaction overhead)

**Oplossing:**

- Bulk delete: `DELETE FROM room_availability WHERE accommodation_id = ?`
- 1 query i.p.v. N queries

---

#### **Bottleneck 2: Create Loop (Regel 7420-7428)**

```typescript
for (const sourceRoom of sourceRoomAvailability) {
  const newRoom = await roomAvailabilityService.create({...})  // ❌ N queries
}
```

**Probleem:**

- Elke kamer wordt apart aangemaakt
- Voor 50 kamers = 50 INSERT queries
- Elke query moet wachten op de vorige (sequentiële uitvoering)

**Oplossing:**

- Bulk insert: `INSERT INTO room_availability (...) VALUES (...), (...), (...)`
- 1 query i.p.v. N queries

---

#### **Bottleneck 3: Assign Loop (Regel 7431-7438)**

```typescript
for (const assignment of sourceRoom.assignments) {
  await roomAssignmentService.assignPilgrim({...})  // ❌ M queries
}
```

**Probleem:**

- Elke assignment wordt apart toegevoegd
- Voor 100 pelgrims = 100 INSERT queries
- Nested binnen de room loop = extra overhead

**Oplossing:**

- Bulk insert: `INSERT INTO room_assignments (...) VALUES (...), (...), (...)`
- 1 query i.p.v. M queries

---

### 2.2 Query Totaal Analyse

**Scenario: 50 kamers, 100 pelgrims, 20 bestaande kamers**

| Stap | Operatie                       | Aantal Queries | Totaal  |
| ---- | ------------------------------ | -------------- | ------- |
| 1    | Haal source rooms op           | 1              | 1       |
| 2    | Haal existing rooms op         | 1              | 2       |
| 3    | Delete bestaande kamers (loop) | 20             | 22      |
| 4    | Create nieuwe kamers (loop)    | 50             | 72      |
| 5    | Assign pelgrims (nested loop)  | 100            | **172** |

**Totaal: 172 queries** voor één copy operatie!

**Met optimalisatie (bulk operaties):**
| Stap | Operatie | Aantal Queries | Totaal |
|------|----------|----------------|--------|
| 1 | Haal source rooms op | 1 | 1 |
| 2 | Bulk delete bestaande kamers | 1 | 2 |
| 3 | Bulk insert nieuwe kamers | 1 | 3 |
| 4 | Bulk insert assignments | 1 | **4** |

**Totaal: 4 queries** (43x sneller!)

---

### 2.3 Extra Bottlenecks

#### **Sequentiële Uitvoering**

```typescript
// ❌ Sequentiële uitvoering
const roomTypeCounts = await this.copyRoomTypeCounts(...)  // Wacht
const roomAssignments = await this.copyRoomAssignments(...)  // Wacht
```

**Probleem:**

- `copyRoomTypeCounts` en `copyRoomAssignments` worden sequentieel uitgevoerd
- Geen afhankelijkheid tussen beide, kunnen parallel

**Oplossing:**

- Parallel uitvoeren met `Promise.all()` (indien geen afhankelijkheden)

---

#### **Onnodige Herlading**

```typescript
// ❌ Onnodige queries na copy
await loadRoomTypeCounts(); // Herlaadt data die we net hebben aangemaakt
await loadRoomAvailability(); // Herlaadt data die we net hebben aangemaakt
```

**Probleem:**

- Na het kopiëren wordt alle data opnieuw opgehaald
- Dit is onnodig - we weten al wat er is gekopieerd

**Oplossing:**

- Gebruik de return waarden van `copyAllRoomData` om state te updaten
- Herlaad alleen bij errors

---

## 3. Veiligheidsanalyse

### 3.1 Transactie Gebruik

**Huidige Implementatie:** ❌ **GEEN TRANSACTIES**

```typescript
async copyRoomAssignments(...) {
  // Delete bestaande kamers
  for (const room of existingRooms) {
    await roomAvailabilityService.delete(room.id)  // Query 1, 2, 3...
  }

  // Create nieuwe kamers
  for (const sourceRoom of sourceRoomAvailability) {
    const newRoom = await roomAvailabilityService.create({...})  // Query 1, 2, 3...
    // ...
  }
}
```

**Probleem:**

- Geen database transactie
- Als het proces halverwege faalt (netwerkfout, timeout, etc.), blijft de data in inconsistente staat:
  - Bestaande kamers zijn mogelijk al verwijderd
  - Nieuwe kamers zijn mogelijk gedeeltelijk aangemaakt
  - Assignments zijn mogelijk gedeeltelijk toegevoegd

**Risico Scenario:**

1. Delete 20 kamers → ✅ Succes
2. Create 30 kamers → ✅ Succes
3. Create kamer 31 → ❌ Timeout/Error
4. **Resultaat:** 20 kamers verwijderd, 30 kamers aangemaakt, rest ontbreekt → **Inconsistente staat!**

---

### 3.2 Rollback Mogelijkheden

**Huidige Implementatie:** ❌ **GEEN ROLLBACK**

- Bij een fout kan de operatie niet worden teruggedraaid
- Handmatige cleanup vereist
- Data corruptie mogelijk

---

### 3.3 Aanbeveling: Transactie Gebruik

**Oplossing:**

- Gebruik database transactie (PostgreSQL `BEGIN` / `COMMIT` / `ROLLBACK`)
- Alle operaties in één transactie
- Bij fout: automatische rollback naar originele staat

**Implementatie:**

- Supabase RPC functie met `BEGIN` / `COMMIT` / `ROLLBACK`
- Of: Gebruik Supabase client met transactie support (indien beschikbaar)

---

## 4. Oplossingsvoorstel: Supabase RPC Functie

### 4.1 Overzicht

**Doel:** Verplaats alle copy logica naar een server-side RPC functie die:

1. Alles in één transactie uitvoert
2. Bulk operaties gebruikt (geen loops)
3. ID mapping afhandelt (source room ID → new room ID)
4. Automatische rollback bij fouten

---

### 4.2 Functie Structuur

**Functie Naam:** `copy_room_data`

**Parameters:**

```sql
copy_room_data(
  _param_from_accommodation_id UUID,
  _param_to_accommodation_id UUID
)
```

**Return Type:**

```sql
RETURNS TABLE (
  rooms_copied INTEGER,
  assignments_copied INTEGER,
  room_type_counts_copied INTEGER
)
```

---

### 4.3 Logica Stappenplan

#### **Stap 1: Begin Transactie**

```sql
BEGIN;
```

#### **Stap 2: Haal Source Data Op**

```sql
-- Haal source room type counts op (in-memory)
SELECT * FROM room_type_counts WHERE accommodation_id = _param_from_accommodation_id;

-- Haal source rooms op (in-memory)
SELECT * FROM room_availability WHERE accommodation_id = _param_from_accommodation_id;

-- Haal source assignments op (in-memory)
SELECT ra.*, ra_ass.pilgrim_id, ra_ass.assigned_by
FROM room_availability ra
JOIN room_assignments ra_ass ON ra_ass.room_availability_id = ra.id
WHERE ra.accommodation_id = _param_from_accommodation_id;
```

#### **Stap 3: Verwijder Bestaande Data (Bulk)**

```sql
-- Bulk delete assignments voor destination accommodation
DELETE FROM room_assignments
WHERE room_availability_id IN (
  SELECT id FROM room_availability WHERE accommodation_id = _param_to_accommodation_id
);

-- Bulk delete rooms voor destination accommodation
DELETE FROM room_availability
WHERE accommodation_id = _param_to_accommodation_id;

-- Delete room type counts voor destination accommodation
DELETE FROM room_type_counts
WHERE accommodation_id = _param_to_accommodation_id;
```

#### **Stap 4: Kopieer Room Type Counts (Bulk)**

```sql
-- Bulk insert room type counts
INSERT INTO room_type_counts (accommodation_id, room_type, count, remarks, ...)
SELECT _param_to_accommodation_id, room_type, count, remarks, ...
FROM room_type_counts
WHERE accommodation_id = _param_from_accommodation_id;
```

#### **Stap 5: Kopieer Rooms (Bulk) met ID Mapping**

```sql
-- Maak een temporary table voor ID mapping
CREATE TEMP TABLE room_id_mapping (
  source_room_id UUID,
  new_room_id UUID
);

-- Bulk insert rooms en sla ID mapping op
WITH inserted_rooms AS (
  INSERT INTO room_availability (
    accommodation_id,
    room_number,
    room_type,
    max_occupancy,
    is_available
  )
  SELECT
    _param_to_accommodation_id,
    room_number,
    room_type,
    max_occupancy,
    is_available
  FROM room_availability
  WHERE accommodation_id = _param_from_accommodation_id
  RETURNING id, room_number
)
INSERT INTO room_id_mapping (source_room_id, new_room_id)
SELECT ra.id, ir.id
FROM room_availability ra
JOIN inserted_rooms ir ON ir.room_number = ra.room_number
WHERE ra.accommodation_id = _param_from_accommodation_id;
```

#### **Stap 6: Kopieer Assignments (Bulk) met ID Mapping**

```sql
-- Bulk insert assignments met ID mapping
INSERT INTO room_assignments (
  room_availability_id,
  pilgrim_id,
  assigned_by,
  assigned_at
)
SELECT
  rim.new_room_id,
  ra_ass.pilgrim_id,
  ra_ass.assigned_by,
  ra_ass.assigned_at
FROM room_assignments ra_ass
JOIN room_availability ra ON ra.id = ra_ass.room_availability_id
JOIN room_id_mapping rim ON rim.source_room_id = ra.id
WHERE ra.accommodation_id = _param_from_accommodation_id;
```

#### **Stap 7: Commit Transactie**

```sql
COMMIT;
```

#### **Stap 8: Return Resultaten**

```sql
RETURN QUERY
SELECT
  (SELECT COUNT(*) FROM room_availability WHERE accommodation_id = _param_to_accommodation_id)::INTEGER,
  (SELECT COUNT(*) FROM room_assignments ra JOIN room_availability ra2 ON ra.room_availability_id = ra2.id WHERE ra2.accommodation_id = _param_to_accommodation_id)::INTEGER,
  (SELECT COUNT(*) FROM room_type_counts WHERE accommodation_id = _param_to_accommodation_id)::INTEGER;
```

---

### 4.4 Error Handling

```sql
EXCEPTION
  WHEN OTHERS THEN
    ROLLBACK;
    RAISE EXCEPTION 'Error copying room data: %', SQLERRM;
```

**Voordeel:**

- Automatische rollback bij fouten
- Geen data corruptie
- Duidelijke error messages

---

### 4.5 TypeScript Implementatie

**Voor:**

```typescript
async copyAllRoomData(fromAccommodationId: string, toAccommodationId: string) {
  const roomTypeCounts = await this.copyRoomTypeCounts(...)  // 4 queries
  const roomAssignments = await this.copyRoomAssignments(...)  // 172 queries
  return { roomTypeCounts, roomAssignments }
}
```

**Na:**

```typescript
async copyAllRoomData(fromAccommodationId: string, toAccommodationId: string) {
  const { data, error } = await supabase.rpc('copy_room_data', {
    _param_from_accommodation_id: fromAccommodationId,
    _param_to_accommodation_id: toAccommodationId
  })

  if (error) throw new Error(`Failed to copy room data: ${error.message}`)

  return {
    rooms_copied: data[0].rooms_copied,
    assignments_copied: data[0].assignments_copied,
    room_type_counts_copied: data[0].room_type_counts_copied
  }
}
```

**Resultaat:**

- **1 query** i.p.v. 176 queries
- **Transactie** voor data integriteit
- **Automatische rollback** bij fouten

---

## 5. Concreet Stappenplan

### Fase 1: SQL RPC Functie Ontwikkeling (2-3 dagen)

**Stap 1.1: Maak SQL Migratie Bestand**

- Bestand: `migrations/copy_room_data_rpc.sql`
- Implementeer functie `copy_room_data` met bovenstaande logica
- Test in development database

**Stap 1.2: Test Scenarios**

- Test met kleine dataset (5 kamers, 10 pelgrims)
- Test met grote dataset (50 kamers, 100 pelgrims)
- Test error handling (simuleer fouten)
- Test rollback (simuleer timeout)

**Stap 1.3: Performance Validatie**

- Meet query execution time
- Vergelijk met oude implementatie
- Valideer dat transactie correct werkt

---

### Fase 2: TypeScript Integratie (1 dag)

**Stap 2.1: Update `roomCopyService.copyAllRoomData`**

- Vervang huidige implementatie met RPC call
- Update return type
- Update error handling

**Stap 2.2: Update Frontend (`page.tsx`)**

- Update `handleCopyRoomData` om nieuwe return waarden te gebruiken
- Verwijder onnodige `loadRoomTypeCounts()` en `loadRoomAvailability()` calls
- Update state direct met return waarden

**Stap 2.3: Test Integratie**

- Test copy functionaliteit in UI
- Valideer dat data correct wordt gekopieerd
- Valideer error handling

---

### Fase 3: Optimalisatie & Cleanup (1 dag)

**Stap 3.1: Verwijder Oude Code**

- Verwijder `copyRoomTypeCounts` (niet meer nodig)
- Verwijder `copyRoomAssignments` (niet meer nodig)
- Of: Houd als fallback voor backwards compatibility

**Stap 3.2: Documentatie**

- Update code comments
- Documenteer RPC functie parameters
- Update changelog

**Stap 3.3: Monitoring**

- Voeg logging toe voor performance tracking
- Monitor error rates
- Track query execution times

---

## 6. Geschatte Performance Verbetering

### Huidige Performance (Geschat)

**Scenario: 50 kamers, 100 pelgrims, 20 bestaande kamers**

- **Queries:** 176 queries
- **Network Round-trips:** 176
- **Totale Tijd:** ~30-60 seconden (afhankelijk van netwerk latency)
- **Risico:** Timeouts bij grote datasets

### Na Optimalisatie (Geschat)

- **Queries:** 1 query (RPC call)
- **Network Round-trips:** 1
- **Totale Tijd:** ~1-3 seconden
- **Risico:** Minimale kans op timeouts

**Verwachte Verbetering:** **10-30x sneller**

---

## 7. Risico's & Overwegingen

### 7.1 Database Migrations

**Risico:** Nieuwe RPC functie moet getest worden
**Mitigatie:** Test eerst in development, gebruik transactions

### 7.2 Backward Compatibility

**Risico:** Oude code kan nog gebruikt worden
**Mitigatie:** Houd oude functies beschikbaar tijdens transitie, of deprecate met warning

### 7.3 Data Consistency

**Risico:** ID mapping kan fouten bevatten
**Mitigatie:** Test grondig, gebruik `room_number` als fallback voor mapping

### 7.4 Error Messages

**Risico:** Database errors kunnen onduidelijk zijn
**Mitigatie:** Goede error handling in RPC functie, duidelijke error messages

---

## 8. Conclusie

De "Kamerdata overnemen" functionaliteit heeft een **kritiek N+1 query probleem** dat resulteert in honderden database queries. Door de logica te verplaatsen naar een **Supabase RPC functie** met bulk operaties en transactie support kunnen we:

1. **Performance verbeteren:** 10-30x sneller
2. **Data integriteit garanderen:** Transactie met automatische rollback
3. **Timeouts voorkomen:** 1 query i.p.v. 176 queries
4. **Code vereenvoudigen:** Minder complexe client-side logica

**Aanbevolen Aanpak:**

1. Start met Fase 1 (SQL RPC Functie) - Grootste impact
2. Implementeer Fase 2 (TypeScript Integratie) - Directe winst
3. Voer Fase 3 uit (Optimalisatie) - Cleanup en monitoring

**Verwachte Totale Verbetering:** 10-30x sneller bij grote datasets, met betere data integriteit.

---

**Einde Analyse**
