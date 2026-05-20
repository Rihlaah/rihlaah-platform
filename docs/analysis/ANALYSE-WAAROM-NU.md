# Analyse: Waarom treedt dit probleem NU op?

## Belangrijke Observatie

De gebruiker meldt dat dit probleem **nu pas** optreedt, terwijl het eerder met dezelfde data tientallen keren succesvol werkte.

## Mogelijke Oorzaken

### 1. ⚠️ **Extra Database Query Toegevoegd** (MEEST WAARSCHIJNLIJK)

**Code locatie:** `fillRoomsFromList()` regel 554-597

**Wat er gebeurt:**

```typescript
// Regel 550: Eerste check
const currentAssignments = await this.getCurrentRoomAssignments(room.id);
const availableSpots = room.max_occupancy - currentAssignments.length;

if (availableSpots > 0) {
  // Regel 555: NIEUWE CHECK (extra database call!)
  if (currentAssignments.length > 0) {
    // Regel 557-565: EXTRA QUERY voor compatibility check
    const { data: currentPilgrims, error } = await supabase
      .from('room_assignments')
      .select(`...`)
      .eq('room_availability_id', room.id);

    // Regel 572-597: Compatibility checks (gender, booking)
  }

  // Regel 601: Bepaal pilgrimsToAssign
  const pilgrimsToAssign = pilgrims.splice(0, Math.min(availableSpots, pilgrims.length));

  // Regel 617: Maak assignments
  await this.assignPilgrimsToRoom(room, pilgrimsToAssign);
}
```

**Probleem:**

- Tussen regel 550 en 617 zit nu een **extra database query** (regel 557-565)
- Deze query duurt tijd (bijv. 50-200ms)
- In die tijd kan een andere iteratie van de loop (voor een andere room) al assignments hebben gemaakt
- Als die andere room dezelfde room is (door een bug of edge case), krijg je een race condition

**Waarom nu pas:**

- Deze extra query is mogelijk **recent toegevoegd** voor gender/booking compatibility checks
- Eerder was deze check er niet, dus was de tijd tussen check en assignment veel korter
- Met kortere tijd tussen check en assignment is de kans op race conditions veel kleiner

### 2. ⚠️ **Database Performance Verandering**

**Mogelijke oorzaken:**

- Database is **langzamer** geworden (meer data, slechtere indexes, connection pooling issues)
- Network latency is **toegenomen** (andere server, meer load)
- Database queries duren **langer** (bijv. 100ms → 500ms)

**Effect:**

- Langere tijd tussen `getCurrentRoomAssignments()` (regel 550) en `assignPilgrimsToRoom()` (regel 617)
- Meer tijd = meer kans dat een andere operatie de room al vult
- Race conditions worden **waarschijnlijker** bij langere delays

**Hoe te checken:**

- Vergelijk query performance tussen nu en eerder
- Check database load/performance metrics
- Check network latency naar database

### 3. ⚠️ **Meer Data / Complexere Scenario's**

**Mogelijke oorzaken:**

- Er zijn nu **meer pilgrims** (38 pilgrims volgens de data)
- Er zijn **meer booking groups** die dezelfde rooms proberen te gebruiken
- De **room distribution** is anders (meer 3-persoons en 4-persoons rooms)

**Effect:**

- Meer concurrentie voor dezelfde rooms
- Meer kans dat meerdere processen tegelijk dezelfde room proberen te claimen
- Race conditions worden **waarschijnlijker** bij meer concurrentie

**Bewijs uit data:**

- 38 pilgrims totaal
- 11 rooms beschikbaar
- 4 rooms volledig gevuld (14 pilgrims)
- Dit betekent dat er veel pilgrims zijn die moeten worden verdeeld over relatief weinig rooms

### 4. ⚠️ **Code Wijziging: Extra Compatibility Checks**

**Code locatie:** Regel 554-597

**Wat er gebeurt:**

- Er zijn nu **extra checks** voor gender en booking compatibility
- Deze checks vereisen een **extra database query** (regel 557-565)
- Deze query wordt alleen uitgevoerd als `currentAssignments.length > 0`

**Timing probleem:**

1. Check 1 (regel 550): Room heeft 0 pilgrims → `availableSpots = 3`
2. **Tijd verstrijkt** (extra query op regel 557, compatibility checks)
3. Check 2 (regel 880 in `assignPilgrimsToRoom`): Room heeft nu 1 pelgrim → `availableSpots = 2`
4. Maar er worden nog steeds 3 pilgrims toegewezen → ERROR

**Waarom nu pas:**

- Deze compatibility checks zijn mogelijk **recent toegevoegd**
- Eerder was er geen extra query tussen de checks
- De tijd tussen check en assignment was korter, dus minder kans op race conditions

### 5. ⚠️ **Supabase Client Caching / Connection Pooling**

**Mogelijke oorzaken:**

- Supabase client heeft **caching** toegevoegd
- Connection pooling is **veranderd**
- Read isolation level is **aangepast**

**Effect:**

- `getCurrentRoomAssignments()` kan **verouderde data** teruggeven
- Tussen verschillende calls kan de cache niet up-to-date zijn
- Race conditions worden **waarschijnlijker** bij caching issues

## 🎯 Meest Waarschijnlijke Oorzaak

**Combinatie van:**

1. **Extra database query** voor compatibility checks (regel 557-565)
2. **Langere tijd** tussen eerste check (regel 550) en assignment (regel 617)
3. **Meer data** (38 pilgrims, meer concurrentie)

**Scenario:**

1. Booking Group A: Check room 002 → 0 pilgrims → `availableSpots = 3`
2. Booking Group A: Extra query voor compatibility (50-200ms)
3. Booking Group B: Check room 002 → nog steeds 0 pilgrims (verouderde data) → `availableSpots = 3`
4. Booking Group A: Wijst 3 pilgrims toe → room heeft nu 3 pilgrims
5. Booking Group B: Probeert nog steeds 3 pilgrims toe te wijzen → ERROR

**Waarom eerder niet:**

- Geen extra query = kortere tijd tussen check en assignment
- Minder data = minder concurrentie
- Minder kans op race conditions

## 🔍 Hoe te Verifiëren

### Check 1: Code History

```bash
git log --oneline --all -- lib/automaticRoomAssignment.ts
git diff <old-commit> <new-commit> -- lib/automaticRoomAssignment.ts
```

Zoek naar:

- Toevoeging van de extra query op regel 557-565
- Wijzigingen in `fillRoomsFromList`
- Wijzigingen in compatibility checks

### Check 2: Database Performance

```sql
-- Check query performance
EXPLAIN ANALYZE
SELECT * FROM room_assignments
WHERE room_availability_id = '...';
```

Vergelijk:

- Query execution time
- Index usage
- Sequential scans vs index scans

### Check 3: Timing Analyse

Voeg logging toe om te zien:

- Hoe lang de extra query duurt (regel 557-565)
- Hoe lang er zit tussen check (regel 550) en assignment (regel 617)
- Of er meerdere calls zijn voor dezelfde room

## 🔧 Aanbevolen Fix

### Fix 1: Verwijder Dubbele Query

De extra query op regel 557-565 haalt dezelfde data op als `getCurrentRoomAssignments()` (regel 550). Gebruik de data van regel 550 in plaats van een nieuwe query.

### Fix 2: Atomic Check-and-Assign

Gebruik een database-level lock of transaction om de check en assignment atomisch te maken.

### Fix 3: Serialiseer per Room

Zorg dat assignments voor dezelfde room **serieel** worden gemaakt, niet parallel.
