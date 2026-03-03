# Analyse Resultaten: Room Capacity Exceeded Error

## Data Analyse

### Stap 1: Room Data

- **11 rooms beschikbaar** voor deze accommodation
- Room types: 2-persoons (1x), 3-persoons (4x), 4-persoons (6x)
- Alle rooms hebben correcte `max_occupancy` waarden

### Stap 2: Pilgrims Data

- **38 pilgrims** totaal voor deze trip/accommodation

### Stap 3: Room Assignments History

**Belangrijke bevindingen:**

1. **Room 006** (`fc984e7a-de55-4956-a502-89164849b0f7`):
   - 4-persoons kamer (max_occupancy = 4)
   - **4 pilgrims toegewezen** ✅ (exact vol)
   - Assignments gemaakt tussen 09:01:25 en 09:01:27

2. **Room 003** (`2b66109e-ce12-487f-b759-cf227578d0e9`):
   - 3-persoons kamer (max_occupancy = 3)
   - **3 pilgrims toegewezen** ✅ (exact vol)
   - Assignments gemaakt tussen 09:01:20 en 09:01:21

3. **Room 002** (`f775c98b-67d7-4205-919e-3e3f50d1a1e2`):
   - 3-persoons kamer (max_occupancy = 3)
   - **3 pilgrims toegewezen** ✅ (exact vol)
   - Assignments gemaakt tussen 09:01:14 en 09:01:15

4. **Room 010** (`1b62e069-f06b-4094-9b73-8805cb69b211`):
   - 4-persoons kamer (max_occupancy = 4)
   - **4 pilgrims toegewezen** ✅ (exact vol)
   - Assignments gemaakt tussen 09:01:13 en 09:01:15

### Stap 4: Duplicate Assignments

- Geen duplicate assignments gevonden ✅

---

## 🔍 OORZAAK ANALYSE

### Probleem Identificatie

**De error:** `"Room capacity exceeded: trying to assign 3 pilgrims to room with only 2 available spots"`

**Wat dit betekent:**

- Er wordt geprobeerd 3 pilgrims toe te wijzen aan een room
- De check zegt dat er maar 2 spots beschikbaar zijn
- Dit suggereert dat de room al 1 pelgrim heeft (bij een 3-persoons kamer) of 2 pelgrims (bij een 4-persoons kamer)

### Mogelijke Oorzaken

#### 1. ⚠️ **Race Condition / Timing Issue** (MEEST WAARSCHIJNLIJK)

**Scenario:**

1. Functie A berekent `availableSpots = 3` voor room X (room is leeg)
2. Functie B berekent ook `availableSpots = 3` voor dezelfde room X (room is nog leeg)
3. Functie A wijst 3 pilgrims toe → room heeft nu 3 pilgrims
4. Functie B probeert nog steeds 3 pilgrims toe te wijzen → ERROR (room is al vol)

**Bewijs:**

- Alle assignments zijn gemaakt binnen **2 seconden** (09:01:13 - 09:01:27)
- Dit suggereert dat meerdere assignments **parallel** worden gemaakt
- De `getCurrentRoomAssignments()` functie haalt data op **VOORDAT** assignments worden gemaakt
- Tussen de check en de insert kan een andere operatie de room al vullen

**Code locatie:**

- `fillRoomsFromList()` regel 550-617
- `fillBetweenBookings()` regel 703-708
- `fillRemainingPilgrims()` regel 807-819

#### 2. ⚠️ **Verouderde Data in `getCurrentRoomAssignments()`**

**Scenario:**

- `getCurrentRoomAssignments()` wordt aangeroepen
- Er zijn al assignments gemaakt, maar deze zijn nog niet zichtbaar in de query
- Mogelijke oorzaken:
  - Database caching
  - Transacties die nog niet zijn gecommit
  - Read isolation level issues

**Bewijs:**

- De assignments zijn gemaakt in **chronologische volgorde** (timestamps)
- Room 010: 4 assignments tussen 09:01:13 - 09:01:15
- Room 002: 3 assignments tussen 09:01:14 - 09:01:15
- Room 003: 3 assignments tussen 09:01:20 - 09:01:21
- Room 006: 4 assignments tussen 09:01:25 - 09:01:27

**Probleem:** Als assignments **parallel** worden gemaakt voor dezelfde room, kan de tweede check verouderde data zien.

#### 3. ⚠️ **Geen Transactionele Locking**

**Probleem:**

- Er is geen `SELECT FOR UPDATE` lock op de room
- Meerdere processen kunnen tegelijk dezelfde room "claimen"
- Geen database-level locking om race conditions te voorkomen

**Code locatie:**

- `getCurrentRoomAssignments()` regel 861-873
- Gebruikt gewone `SELECT` zonder locking

---

## 🎯 SPECIFIEKE OORZAAK

Gebaseerd op de data en de error message:

### Meest Waarschijnlijke Scenario:

1. **Room 002** (`f775c98b-67d7-4205-919e-3e3f50d1a1e2`):
   - 3-persoons kamer (max_occupancy = 3)
   - Eerste assignment: 09:01:14.51333 (pelgrim 1)
   - Tweede assignment: 09:01:15.207081 (pelgrim 2)
   - Derde assignment: 09:01:15.855784 (pelgrim 3)

2. **Wat er waarschijnlijk gebeurde:**
   - Tijdens het toewijzen van pelgrim 2 en 3 (binnen 0.7 seconden)
   - Er werd een **nieuwe check** gedaan voor een andere groep pilgrims
   - Deze check zag dat room 002 al 1 pelgrim had
   - `availableSpots = 3 - 1 = 2`
   - Maar er werden **3 pilgrims** doorgegeven om toe te wijzen
   - → ERROR: "trying to assign 3 pilgrims to room with only 2 available spots"

### Alternatief Scenario:

**Room 006** (`fc984e7a-de55-4956-a502-89164849b0f7`):

- 4-persoons kamer (max_occupancy = 4)
- Alle 4 assignments binnen 2 seconden (09:01:25 - 09:01:27)
- Als er een parallel proces was dat probeerde 3 pilgrims toe te wijzen terwijl er al 2 waren toegewezen
- `availableSpots = 4 - 2 = 2`
- Maar er werden **3 pilgrims** doorgegeven
- → ERROR: "trying to assign 3 pilgrims to room with only 2 available spots"

---

## 🔧 AANBEVOLEN FIXES

### Fix 1: Transactionele Locking (KRITIEK)

```typescript
// In getCurrentRoomAssignments()
const { data, error } = await supabase
  .from('room_availability')
  .select('*')
  .eq('id', roomId)
  .single();
// TODO: Add SELECT FOR UPDATE equivalent in Supabase
```

**Probleem:** Supabase client library ondersteunt geen `SELECT FOR UPDATE` direct.

**Oplossing:** Gebruik database functions met `SELECT FOR UPDATE` of gebruik optimistic locking.

### Fix 2: Double-Check in `assignPilgrimsToRoom` (AL AANWEZIG)

De check is al aanwezig op regel 885-888, maar deze wordt te laat uitgevoerd.

**Verbetering:** Voeg een **pre-check** toe VOORDAT `pilgrimsToAssign` wordt gemaakt.

### Fix 3: Serialisatie van Assignments

In plaats van parallel assignments, maak assignments **serieel** per room.

**Code wijziging:**

- Gebruik een queue of lock mechanisme
- Of verwerk rooms één voor één in plaats van parallel

### Fix 4: Betere Logging

Voeg logging toe om te zien:

- Welke room wordt gecheckt
- Wat de `availableSpots` waarde is
- Hoeveel pilgrims worden doorgegeven
- Welke andere assignments er op dat moment worden gemaakt

---

## 📊 CONCLUSIE

**Hoofdoorzaak:** **Race Condition / Timing Issue**

De automatische kamerindeling maakt assignments **parallel** voor meerdere rooms tegelijk. Tussen het moment dat `getCurrentRoomAssignments()` wordt aangeroepen en het moment dat de assignments worden gemaakt, kunnen andere processen dezelfde room al vullen. Dit leidt tot een situatie waarin:

1. Check A: Room heeft 0 pilgrims → `availableSpots = 3`
2. Check B: Room heeft nog steeds 0 pilgrims → `availableSpots = 3` (verouderde data)
3. Assignment A: Wijst 3 pilgrims toe → Room heeft nu 3 pilgrims
4. Assignment B: Probeert nog steeds 3 pilgrims toe te wijzen → ERROR (room is al vol)

**Oplossing:** Implementeer transactionele locking of serialiseer assignments per room.
