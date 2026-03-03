# Analyse: Groepsindeling Logica - Rihlaah MVP

**Versie:** 1.0  
**Datum:** 20-01-2026  
**Status:** Volledige technische analyse  
**Focus:** Automatische groepsindeling van pelgrims

---

## 📋 Inhoudsopgave

1. [Overzicht](#1-overzicht)
2. [Database Schema](#2-database-schema)
3. [Business Rules](#3-business-rules)
4. [Technische Implementatie](#4-technische-implementatie)
5. [Volledige Code Flow](#5-volledige-code-flow)
6. [Algoritmes](#6-algoritmes)
7. [Edge Cases & Speciale Situaties](#7-edge-cases--speciale-situaties)
8. [Performance Overwegingen](#8-performance-overwegingen)

---

## 1. Overzicht

### 1.1 Wat is Groepsindeling?

Groepsindeling is het automatisch of handmatig toewijzen van pelgrims aan groepen binnen een reis. Elke groep heeft:

- Een unieke naam per reis (bijv. "Groep 1", "Groep 2")
- Een maximum aantal pelgrims (`max_pilgrims`, default: 15)
- Optioneel een begeleider (guide)
- Een lijst van toegewezen pelgrims

### 1.2 Waar wordt het gebruikt?

- **Reis Detail Pagina** (`/dashboard/organisator/reizen/[id]`): Sectie "Groepen"
- **Excel Import** (`/api/import/pilgrims`): Automatische groepsindeling na import
- **Refresh Groups** (`/api/trips/[tripId]/refresh-groups`): Handmatige herindeling

### 1.3 Belangrijke Bestanden

| Bestand                                          | Functie                                      |
| ------------------------------------------------ | -------------------------------------------- |
| `lib/database.ts` (regel 5370-6178)              | `groupService` - Alle groepsindeling logica  |
| `app/api/trips/[tripId]/refresh-groups/route.ts` | API endpoint voor handmatige refresh         |
| `app/dashboard/organisator/reizen/[id]/page.tsx` | Frontend UI voor groepen sectie              |
| `app/api/import/pilgrims/route.ts`               | Excel import met automatische groepsindeling |

---

## 2. Database Schema

### 2.1 Tabel: `groups`

**Locatie:** `create-groups-tables.sql` (regel 11-22)

```sql
CREATE TABLE IF NOT EXISTS public.groups (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    trip_id UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
    group_name VARCHAR(50) NOT NULL,
    guide_id UUID REFERENCES public.guides(id) ON DELETE SET NULL,
    max_pilgrims INTEGER DEFAULT 15 NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

    -- Ensure unique group names per trip
    UNIQUE(trip_id, group_name)
);
```

**Velden:**

- `id`: Unieke identifier (UUID)
- `trip_id`: Foreign key naar `trips` (CASCADE delete)
- `group_name`: Naam van de groep (bijv. "Groep 1")
- `guide_id`: Optionele begeleider (NULL allowed, SET NULL on delete)
- `max_pilgrims`: Maximum aantal pelgrims per groep (default: 15)
- `created_at`, `updated_at`: Timestamps

**Constraints:**

- `UNIQUE(trip_id, group_name)`: Elke groep naam is uniek per reis

### 2.2 Tabel: `group_pilgrims`

**Locatie:** `create-groups-tables.sql` (regel 28-36)

```sql
CREATE TABLE IF NOT EXISTS public.group_pilgrims (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    pilgrim_id UUID NOT NULL REFERENCES public.pilgrims(id) ON DELETE CASCADE,
    assigned_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

    -- Ensure a pilgrim can only be in one group per trip
    UNIQUE(pilgrim_id)
);
```

**Velden:**

- `id`: Unieke identifier (UUID)
- `group_id`: Foreign key naar `groups` (CASCADE delete)
- `pilgrim_id`: Foreign key naar `pilgrims` (CASCADE delete)
- `assigned_at`: Timestamp van toewijzing

**Constraints:**

- `UNIQUE(pilgrim_id)`: Een pelgrim kan maar in **één groep** zitten (globale constraint, niet per trip!)

**⚠️ BELANGRIJK:** De `UNIQUE(pilgrim_id)` constraint is **globaal**, niet per trip. Dit betekent dat een pelgrim maar in één groep kan zitten, zelfs als die groep bij verschillende reizen hoort. Dit kan problemen veroorzaken als een pelgrim aan meerdere reizen is gekoppeld.

### 2.3 Tabel: `trip_pilgrims`

**Locatie:** `create-trip-pilgrims-table.sql`

```sql
CREATE TABLE IF NOT EXISTS public.trip_pilgrims (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trip_id UUID REFERENCES public.trips(id) ON DELETE CASCADE NOT NULL,
    pilgrim_id UUID REFERENCES public.pilgrims(id) ON DELETE CASCADE NOT NULL,
    booking_number TEXT,  -- ⭐ Gebruikt voor groepsindeling!
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    UNIQUE(trip_id, pilgrim_id)
);
```

**Belangrijk veld:**

- `booking_number`: Wordt gebruikt door `autoAssignPilgrimsWithBookingLogic` om pelgrims van dezelfde boeking bij elkaar te houden.

### 2.4 Indexen

**Locatie:** `create-groups-tables.sql` (regel 42-45)

```sql
CREATE INDEX IF NOT EXISTS idx_groups_trip_id ON public.groups(trip_id);
CREATE INDEX IF NOT EXISTS idx_groups_guide_id ON public.groups(guide_id);
CREATE INDEX IF NOT EXISTS idx_group_pilgrims_group_id ON public.group_pilgrims(group_id);
CREATE INDEX IF NOT EXISTS idx_group_pilgrims_pilgrim_id ON public.group_pilgrims(pilgrim_id);
```

---

## 3. Business Rules

### 3.1 Maximum Groepsgrootte

**Regel:** Elke groep heeft een maximum aantal pelgrims (`max_pilgrims`).

**Prioriteit (van hoog naar laag):**

1. **Trip-specifieke setting:** `trips.max_groepsgrootte`
2. **Organisatie default:** `trip_settings.max_groepsgrootte` (per organisatie)
3. **Fallback:** 15 (hardcoded default)

**Code locatie:**

- `app/api/trips/[tripId]/refresh-groups/route.ts` (regel 40-60)
- `lib/database.ts` - `groupService.autoAssignPilgrimsWithBookingLogic` (regel 5699)

### 3.2 Booking Logic

**Regel:** Pelgrims met hetzelfde `booking_number` worden bij voorkeur in dezelfde groep geplaatst.

**Implementatie:**

- `autoAssignPilgrimsWithBookingLogic` groepeert pelgrims eerst per `booking_number`
- Probeert hele booking groups in één groep te plaatsen
- Als booking group te groot is → split over meerdere groepen
- Als booking group past → combineer met andere booking groups waar mogelijk

**Code locatie:**

- `lib/database.ts` - `groupService.autoAssignPilgrimsWithBookingLogic` (regel 5699-5947)

### 3.3 Begeleider Toewijzing

**Regel:** De begeleider (`guide_id`) van de reis wordt automatisch toegewezen aan de eerste groep.

**Code locatie:**

- `app/api/trips/[tripId]/refresh-groups/route.ts` (regel 170)
- `app/api/import/pilgrims/route.ts` (regel 944-950)

### 3.4 Groep Naamgeving

**Regel:** Groepen krijgen automatisch namen: "Groep 1", "Groep 2", "Groep 3", etc.

**Code locatie:**

- `lib/database.ts` - `groupService.getNextAvailableGroup` (regel 5655)
- `app/api/trips/[tripId]/refresh-groups/route.ts` (regel 169)

### 3.5 Pelgrim Uniciteit

**Regel:** Een pelgrim kan maar in **één groep** zitten (globale constraint).

**⚠️ PROBLEEM:** Dit is een globale constraint, niet per trip. Als een pelgrim aan meerdere reizen is gekoppeld, kan deze maar in één groep zitten (van één van die reizen).

**Code locatie:**

- Database constraint: `UNIQUE(pilgrim_id)` in `group_pilgrims` tabel

### 3.6 Gearchiveerde Reizen

**Regel:** Groepen kunnen niet worden vernieuwd voor gearchiveerde reizen.

**Code locatie:**

- `app/api/trips/[tripId]/refresh-groups/route.ts` (regel 35-38)

---

## 4. Technische Implementatie

### 4.1 Group Service (`lib/database.ts`)

**Locatie:** `lib/database.ts` (regel 5370-6178)

De `groupService` bevat alle logica voor groepsbeheer:

#### 4.1.1 Basis CRUD Operaties

**`getByTripId(tripId, useAdmin)`** (regel 5376-5415)

- Haalt alle groepen op voor een reis
- Include guide en pelgrims data via joins
- Retourneert getransformeerde data met `pilgrims` array en `pilgrim_count`

**`getById(groupId)`** (regel 5418-5455)

- Haalt één groep op met details
- Zelfde transformatie als `getByTripId`

**`create(groupData, useAdmin)`** (regel 5458-5484)

- Maakt een nieuwe groep aan
- Default `max_pilgrims = 15` als niet opgegeven

**`update(groupId, groupData, useAdmin)`** (regel 5487-5513)

- Werkt groep data bij
- Update `updated_at` timestamp

**`delete(groupId)`** (regel 5516-5530)

- Verwijdert een groep (CASCADE delete van `group_pilgrims`)

#### 4.1.2 Pelgrim Toewijzing

**`assignPilgrim(groupId, pilgrimId, useAdmin)`** (regel 5558-5588)

- Wijst één pelgrim toe aan een groep
- Controleert huidige groepsgrootte
- Voegt record toe aan `group_pilgrims`

**`batchAssignPilgrims(groupId, pilgrimIds, useAdmin)`** (regel 5534-5556)

- Wijst meerdere pelgrims toe aan een groep in één query
- **Performance optimalisatie:** Gebruikt bulk insert

**`removePilgrim(groupId, pilgrimId)`** (regel 5591-5606)

- Verwijdert pelgrim uit groep

**`movePilgrimToGroup(pilgrimId, fromGroupId, toGroupId)`** (regel 5614-5624)

- Verplaatst pelgrim tussen groepen
- Eerst verwijderen, dan toewijzen

#### 4.1.3 Automatische Toewijzing

**`getNextAvailableGroup(tripId, maxPilgrims, useAdmin)`** (regel 5627-5664)

- Zoekt eerste groep met beschikbare ruimte
- Als geen groep beschikbaar → maakt nieuwe groep aan
- Retourneert groep met ruimte

**`autoAssignPilgrims(tripId, pilgrimIds, maxPilgrims, useAdmin)`** (regel 5667-5696)

- **Simpele toewijzing:** Elke pelgrim wordt toegewezen aan volgende beschikbare groep
- **Geen booking logic:** Negeert `booking_number`
- Slaat pelgrims over die al in een groep zitten

**`autoAssignPilgrimsWithBookingLogic(tripId, pilgrimIds, maxPilgrims, useAdmin)`** (regel 5699-5947)

- **Geavanceerde toewijzing:** Houdt rekening met `booking_number`
- Gebruikt bin packing algoritme
- Probeert booking groups bij elkaar te houden
- Combineert kleine booking groups waar mogelijk
- Split grote booking groups over meerdere groepen

---

## 5. Volledige Code Flow

### 5.1 Scenario 1: Handmatige Refresh (Knop "Groepen opnieuw indelen")

#### Stap 1: Frontend - Button Click

**Bestand:** `app/dashboard/organisator/reizen/[id]/page.tsx`

**Regel 1724-1726:**

```typescript
const handleRefreshGroupsClick = () => {
  setShowRefreshGroupsModal(true);
};
```

**Regel 2909-2917:**

```tsx
<button
  onClick={handleRefreshGroupsClick}
  disabled={refreshingGroups}
  className="p-2 text-gray-400 hover:text-gray-600 disabled:cursor-not-allowed disabled:opacity-50"
  title="Groepen opnieuw indelen"
>
  <svg className="h-[25px] w-[25px]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
    />
  </svg>
</button>
```

#### Stap 2: Frontend - Confirmation Modal

**Regel 5319-5351:**

```tsx
{
  showRefreshGroupsModal && (
    <ConfirmationModal
      isOpen={showRefreshGroupsModal}
      onClose={handleCancelRefreshGroups}
      title="Groepen opnieuw indelen"
      message="Weet je zeker dat je alle groepen opnieuw wilt indelen? Alle bestaande groepen worden verwijderd en pelgrims worden opnieuw ingedeeld op basis van de huidige maximale groepsgrootte."
      confirmText={refreshingGroups ? 'Bezig...' : 'Opnieuw indelen'}
      cancelText="Annuleren"
      onConfirm={handleConfirmRefreshGroups}
      onCancel={handleCancelRefreshGroups}
      isLoading={refreshingGroups}
    />
  );
}
```

#### Stap 3: Frontend - API Call

**Regel 1846-1877:**

```typescript
const handleConfirmRefreshGroups = async () => {
  if (!trip) return;

  try {
    setRefreshingGroups(true);
    setError(null);

    const response = await fetch(`/api/trips/${trip.id}/refresh-groups`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error || 'Failed to refresh groups');
    }

    const result = await response.json();
    console.log('Groups refreshed:', result);

    // Reload trip data to show updated groups
    await loadTrip();
    setShowRefreshGroupsModal(false);
  } catch (error) {
    console.error('Error refreshing groups:', error);
    setError('Er is een fout opgetreden bij het vernieuwen van de groepen.');
  } finally {
    setRefreshingGroups(false);
  }
};
```

#### Stap 4: Backend - API Endpoint

**Bestand:** `app/api/trips/[tripId]/refresh-groups/route.ts`

**Volledige flow:**

1. **Trip Validatie** (regel 19-38)

   ```typescript
   const { tripId } = await params;

   // Get trip details
   const { data: tripData, error: tripError } = await supabase
     .from('trips')
     .select('begeleider_id, organisatie_id, max_groepsgrootte, status')
     .eq('id', tripId)
     .single();

   // Check if archived
   if (tripData?.status === 'gearchiveerd') {
     return NextResponse.json(
       { error: 'Cannot refresh groups for archived trips' },
       { status: 403 },
     );
   }
   ```

2. **Max Groepsgrootte Bepalen** (regel 40-60)

   ```typescript
   let maxGroupSize = 15; // Default
   if (tripData?.max_groepsgrootte) {
     maxGroupSize = tripData.max_groepsgrootte;
   } else if (tripData?.organisatie_id) {
     const { data: settingsData } = await supabase
       .from('trip_settings')
       .select('max_groepsgrootte')
       .eq('organisatie_id', tripData.organisatie_id)
       .single();

     if (settingsData?.max_groepsgrootte) {
       maxGroupSize = settingsData.max_groepsgrootte;
     }
   }
   ```

3. **Pelgrims Ophalen** (regel 62-84)

   ```typescript
   const { data: tripPilgrims, error: pilgrimsError } = await supabase
     .from('trip_pilgrims')
     .select('pilgrim_id')
     .eq('trip_id', tripId);

   const pilgrimIds = tripPilgrims.map((tp) => tp.pilgrim_id).filter((id) => id != null);
   ```

4. **Pelgrim Validatie** (regel 86-112)

   ```typescript
   // Verify all pilgrim IDs exist
   const { data: validPilgrims } = await supabase
     .from('pilgrims')
     .select('id')
     .in('id', pilgrimIds);

   const validPilgrimIds = validPilgrims?.map((p) => p.id) || [];
   const finalPilgrimIds = pilgrimIds.filter((id) => validPilgrimIds.includes(id));
   ```

5. **Bestaande Groepen Verwijderen** (regel 114-153)

   ```typescript
   // Get all group IDs
   const { data: existingGroups } = await supabase
     .from('groups')
     .select('id')
     .eq('trip_id', tripId);

   // Delete group_pilgrims first (CASCADE)
   if (existingGroups && existingGroups.length > 0) {
     const groupIds = existingGroups.map((g) => g.id);
     await supabase.from('group_pilgrims').delete().in('group_id', groupIds);
   }

   // Delete groups
   await supabase.from('groups').delete().eq('trip_id', tripId);
   ```

6. **Nieuwe Groepen Aanmaken en Pelgrims Toewijzen** (regel 155-227)

   ```typescript
   let groupNumber = 1;
   let currentGroupPilgrims = 0;
   let currentGroupId: string | null = null;

   for (const pilgrimId of finalPilgrimIds) {
     // Create new group if needed
     if (currentGroupPilgrims === 0) {
       const { data: newGroup } = await supabase
         .from('groups')
         .insert({
           trip_id: tripId,
           group_name: `Groep ${groupNumber}`,
           guide_id: groupNumber === 1 ? tripData.begeleider_id : null,
           max_pilgrims: maxGroupSize,
         })
         .select()
         .single();

       currentGroupId = newGroup.id;
     }

     // Assign pilgrim to current group
     await supabase.from('group_pilgrims').insert({
       group_id: currentGroupId,
       pilgrim_id: pilgrimId,
     });

     currentGroupPilgrims++;

     // Move to next group if full
     if (currentGroupPilgrims >= maxGroupSize) {
       groupNumber++;
       currentGroupPilgrims = 0;
       currentGroupId = null;
     }
   }
   ```

**⚠️ BELANGRIJK:** Deze endpoint gebruikt **GEEN booking logic**! Het is een simpele sequentiële toewijzing. Pelgrims worden gewoon één voor één toegewezen aan groepen totdat een groep vol is.

### 5.2 Scenario 2: Excel Import met Automatische Groepsindeling

#### Stap 1: Excel Import API

**Bestand:** `app/api/import/pilgrims/route.ts`

**Regel 899-951:**

```typescript
// Auto-assign pilgrims to groups
const groupAssignmentStart = Date.now();
console.log('\n🏷️ Auto-assigning pilgrims to groups...');

// Get trip details
const { data: tripData } = await supabaseAdmin
  .from('trips')
  .select('begeleider_id, organisatie_id, max_groepsgrootte')
  .eq('id', tripId)
  .single();

// Get max group size
let maxGroupSize = 15;
if (tripData?.max_groepsgrootte) {
  maxGroupSize = tripData.max_groepsgrootte;
} else if (tripData?.organisatie_id) {
  maxGroupSize = await tripSettingsService.getMaxGroepsgrootte(tripData.organisatie_id);
}

// Get all pilgrims linked to this trip
const { data: allTripPilgrims } = await supabaseAdmin
  .from('trip_pilgrims')
  .select('pilgrim_id')
  .eq('trip_id', tripId);

if (allTripPilgrims && allTripPilgrims.length > 0) {
  const allPilgrimIds = allTripPilgrims.map((tp) => tp.pilgrim_id);

  // ⭐ Gebruikt booking logic!
  groupAssignments = await groupService.autoAssignPilgrimsWithBookingLogic(
    tripId,
    allPilgrimIds,
    maxGroupSize,
    true, // useAdmin
  );
}

// Assign guide to first group
if (tripData?.begeleider_id) {
  const groups = await groupService.getByTripId(tripId, true);
  if (groups.length > 0) {
    await groupService.update(groups[0].id, { guide_id: tripData.begeleider_id }, true);
  }
}
```

**⚠️ BELANGRIJK:** Excel import gebruikt **WEL booking logic** via `autoAssignPilgrimsWithBookingLogic`!

---

## 6. Algoritmes

### 6.1 Simpele Toewijzing (`autoAssignPilgrims`)

**Locatie:** `lib/database.ts` (regel 5667-5696)

**Algoritme:**

1. Voor elke pelgrim:
   - Check of pelgrim al in een groep zit → skip
   - Zoek volgende beschikbare groep (`getNextAvailableGroup`)
   - Wijs pelgrim toe aan groep
2. Groepen worden automatisch aangemaakt als nodig

**Complexiteit:** O(n \* m) waar n = aantal pelgrims, m = aantal groepen

**Gebruik:**

- Wordt gebruikt als fallback in `autoAssignPilgrimsWithBookingLogic` voor pelgrims zonder `booking_number`

### 6.2 Booking Logic Toewijzing (`autoAssignPilgrimsWithBookingLogic`)

**Locatie:** `lib/database.ts` (regel 5699-5947)

**Algoritme:**

#### Stap 1: Data Ophalen (regel 5705-5725)

```typescript
// Get pilgrims with booking information
const { data: tripPilgrims } = await client
  .from('trip_pilgrims')
  .select(
    `
    pilgrim_id,
    booking_number,
    pilgrim:pilgrims(id, voornaam, achternaam)
  `,
  )
  .eq('trip_id', tripId)
  .in('pilgrim_id', pilgrimIds);
```

#### Stap 2: Groeperen per Booking Number (regel 5729-5745)

```typescript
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

**Resultaat:**

- `bookingGroups`: Map van `booking_number` → `pilgrim_id[]`
- `unassignedPilgrims`: Array van pelgrims zonder `booking_number`

#### Stap 3: Bestaande Groepen Ophalen (regel 5747-5789)

```typescript
// Get all existing groups with their current sizes
const { data: existingGroups } = await client
  .from('groups')
  .select('id, group_name, max_pilgrims')
  .eq('trip_id', tripId);

// Batch query all group sizes
const groupIds = existingGroups.map((g) => g.id);
const { data: allGroupPilgrims } = await client
  .from('group_pilgrims')
  .select('group_id, pilgrim_id')
  .in('group_id', groupIds);

// Calculate group sizes in memory
const groupSizes = new Map<string, number>();
for (const gp of allGroupPilgrims) {
  const currentSize = groupSizes.get(gp.group_id) || 0;
  groupSizes.set(gp.group_id, currentSize + 1);
}

// Calculate available space
const groupsWithSpace: GroupWithSpace[] = [];
for (const group of existingGroups) {
  const currentSize = groupSizes.get(group.id) || 0;
  const availableSpace = maxPilgrims - currentSize;

  if (availableSpace > 0) {
    groupsWithSpace.push({
      ...group,
      currentSize,
      availableSpace,
    });
  }
}

// Sort by available space (ascending) - fill smaller groups first
groupsWithSpace.sort((a, b) => a.availableSpace - b.availableSpace);
```

**Resultaat:**

- `groupsWithSpace`: Array van groepen met beschikbare ruimte, gesorteerd op beschikbare ruimte (kleinste eerst)

#### Stap 4: Bin Packing Algoritme (regel 5796-5936)

**Strategie:**

1. **Sorteer booking groups op grootte** (grootste eerst) - regel 5800, 5815
2. **Probeer hele booking group te plaatsen** - regel 5820-5850
3. **Probeer combinaties** - regel 5852-5888
4. **Split indien nodig** - regel 5890-5935

**Code:**

```typescript
// Sort booking groups by size (largest first)
bookingGroupsArray.sort((a, b) => b[1].length - a[1].length);

const processedBookings = new Set<string>();

// Process each booking group
for (const [bookingNumber, pilgrimIds] of bookingGroupsArray) {
  if (processedBookings.has(bookingNumber)) continue;

  let remainingPilgrims = [...pilgrimIds];

  // Try to fit the entire booking group first
  if (remainingPilgrims.length <= maxPilgrims) {
    const suitableGroup = groupsWithSpace.find(
      (group) => group.availableSpace >= remainingPilgrims.length,
    );

    if (suitableGroup) {
      const currentSize = suitableGroup.currentSize;
      const newSize = currentSize + remainingPilgrims.length;

      if (newSize <= maxPilgrims) {
        // Assign entire booking group (batch operation)
        await this.batchAssignPilgrims(suitableGroup.id, remainingPilgrims, useAdmin);

        // Update group space
        suitableGroup.availableSpace -= remainingPilgrims.length;
        suitableGroup.currentSize += remainingPilgrims.length;
        processedBookings.add(bookingNumber);
        remainingPilgrims = [];
      }
    }
  }

  // If we couldn't fit the entire booking group, try combinations
  if (remainingPilgrims.length > 0) {
    // Try to combine with other unprocessed booking groups
    for (const [otherBookingNumber, otherPilgrimIds] of bookingGroupsArray) {
      if (otherBookingNumber === bookingNumber || processedBookings.has(otherBookingNumber))
        continue;

      const combinedSize = remainingPilgrims.length + otherPilgrimIds.length;
      if (combinedSize <= maxPilgrims) {
        const suitableGroup = groupsWithSpace.find((group) => group.availableSpace >= combinedSize);

        if (suitableGroup) {
          const newSize = suitableGroup.currentSize + combinedSize;

          if (newSize <= maxPilgrims) {
            // Assign both booking groups (batch operation)
            const allPilgrimsToAssign = [...remainingPilgrims, ...otherPilgrimIds];
            await this.batchAssignPilgrims(suitableGroup.id, allPilgrimsToAssign, useAdmin);

            // Update group space
            suitableGroup.availableSpace -= combinedSize;
            suitableGroup.currentSize += combinedSize;
            processedBookings.add(bookingNumber);
            processedBookings.add(otherBookingNumber);
            remainingPilgrims = [];
            break;
          }
        }
      }
    }
  }

  // If still remaining pilgrims, fill existing groups first
  if (remainingPilgrims.length > 0) {
    while (remainingPilgrims.length > 0) {
      const suitableGroup = groupsWithSpace.find((group) => group.availableSpace > 0);

      if (suitableGroup) {
        const availableSpace = suitableGroup.availableSpace;
        const pilgrimsToAssign = remainingPilgrims.splice(0, availableSpace);

        // Batch assign pilgrims
        await this.batchAssignPilgrims(suitableGroup.id, pilgrimsToAssign, useAdmin);

        // Update group space
        suitableGroup.availableSpace -= pilgrimsToAssign.length;
        suitableGroup.currentSize += pilgrimsToAssign.length;
      } else {
        // Create new group if needed
        const newGroup = await this.getNextAvailableGroup(tripId, maxPilgrims, useAdmin);
        groupsWithSpace.push({
          id: newGroup.id,
          group_name: newGroup.group_name,
          max_pilgrims: maxPilgrims,
          availableSpace: maxPilgrims,
          currentSize: 0,
        });
      }
    }
  }
}
```

#### Stap 5: Pelgrims zonder Booking Number (regel 5938-5943)

```typescript
// Process pilgrims without booking numbers using regular assignment
if (unassignedPilgrims.length > 0) {
  const regularAssignments = await this.autoAssignPilgrims(
    tripId,
    unassignedPilgrims,
    maxPilgrims,
    useAdmin,
  );
  assignments.push(...regularAssignments);
}
```

**Complexiteit:** O(n²) waar n = aantal booking groups (combinatie check)

**Optimalisaties:**

- Batch queries voor group sizes (regel 5754-5767)
- Batch assignments (`batchAssignPilgrims`) in plaats van individuele inserts
- In-memory group size tracking (geen queries tijdens loop)

### 6.3 Get Next Available Group

**Locatie:** `lib/database.ts` (regel 5627-5664)

**Algoritme:**

1. Haal alle groepen op voor trip
2. Voor elke groep:
   - Query huidige pelgrim count
   - Als `currentSize < maxPilgrims` → return groep
3. Als geen groep beschikbaar → maak nieuwe groep aan

**Complexiteit:** O(m) waar m = aantal groepen (met database queries)

**Optimalisatie mogelijkheid:** Batch query alle group sizes in één keer (zoals in `autoAssignPilgrimsWithBookingLogic`)

---

## 7. Edge Cases & Speciale Situaties

### 7.1 Pelgrim al in Groep

**Situatie:** Pelgrim wordt toegewezen terwijl deze al in een groep zit.

**Handling:**

- `autoAssignPilgrims` checkt eerst of pelgrim al in groep zit (regel 5674-5684)
- Als ja → skip pelgrim
- Als nee → wijs toe

**Code:**

```typescript
const { data: existingAssignment } = await client
  .from('group_pilgrims')
  .select('*')
  .eq('pilgrim_id', pilgrimId)
  .single();

if (existingAssignment) {
  console.log(`ℹ️ Pilgrim ${pilgrimId} already assigned to group, skipping`);
  continue;
}
```

### 7.2 Booking Group Groter dan Max Groepsgrootte

**Situatie:** Een booking group heeft meer pelgrims dan `max_pilgrims`.

**Handling:**

- Booking group wordt gesplit over meerdere groepen
- Stap 4 van bin packing algoritme (regel 5890-5935) vult groepen tot ze vol zijn
- Resterende pelgrims gaan naar volgende groep

**Voorbeeld:**

- `max_pilgrims = 15`
- Booking group heeft 25 pelgrims
- Resultaat: 15 pelgrims in Groep 1, 10 pelgrims in Groep 2

### 7.3 Geen Pelgrims

**Situatie:** Geen pelgrims om toe te wijzen.

**Handling:**

- `refresh-groups` endpoint retourneert early (regel 73-76)
- `autoAssignPilgrimsWithBookingLogic` retourneert lege array

### 7.4 Ongeldige Pelgrim IDs

**Situatie:** `trip_pilgrims` bevat pelgrim IDs die niet bestaan in `pilgrims` tabel.

**Handling:**

- `refresh-groups` endpoint valideert alle IDs (regel 86-112)
- Alleen geldige IDs worden gebruikt
- Ongeldige IDs worden gelogd maar genegeerd

### 7.5 Gearchiveerde Reis

**Situatie:** Gebruiker probeert groepen te vernieuwen voor gearchiveerde reis.

**Handling:**

- `refresh-groups` endpoint checkt `trip.status` (regel 35-38)
- Retourneert 403 error als `status === 'gearchiveerd'`

### 7.6 Meerdere Reizen per Pelgrim

**Situatie:** Een pelgrim is gekoppeld aan meerdere reizen.

**Probleem:**

- `group_pilgrims.UNIQUE(pilgrim_id)` constraint is **globaal**
- Pelgrim kan maar in één groep zitten (van één reis)
- Als pelgrim al in groep van reis A zit, kan deze niet in groep van reis B

**Huidige Implementatie:**

- Geen expliciete handling
- Database constraint voorkomt dubbele toewijzing
- Kan leiden tot errors bij toewijzing

**Mogelijke Oplossing:**

- Wijzig constraint naar `UNIQUE(trip_id, pilgrim_id)` in `group_pilgrims`
- Of: Check of pelgrim al in groep van andere reis zit voordat toewijzing

### 7.7 Guide Toewijzing

**Situatie:** Begeleider wordt toegewezen aan eerste groep.

**Handling:**

- `refresh-groups` endpoint wijst `begeleider_id` toe aan `Groep 1` (regel 170)
- Excel import wijst guide toe aan eerste groep na toewijzing (regel 944-950)

**Code:**

```typescript
guide_id: groupNumber === 1 ? tripData.begeleider_id : null;
```

### 7.8 Groep Naam Conflict

**Situatie:** Groep naam bestaat al (bijv. "Groep 1").

**Handling:**

- Database constraint `UNIQUE(trip_id, group_name)` voorkomt duplicaten
- `getNextAvailableGroup` gebruikt `existingGroups.length + 1` voor volgende nummer
- Oude groepen worden verwijderd voordat nieuwe worden aangemaakt (refresh scenario)

---

## 8. Performance Overwegingen

### 8.1 Database Queries

**Probleem:** `getNextAvailableGroup` queryt elke groep individueel voor size check.

**Huidige Implementatie:**

```typescript
for (const group of groups) {
  const { data: currentPilgrims } = await client
    .from('group_pilgrims')
    .select('pilgrim_id')
    .eq('group_id', group.id);

  const currentSize = currentPilgrims?.length || 0;
  // ...
}
```

**Complexiteit:** O(m) queries waar m = aantal groepen

**Optimalisatie in `autoAssignPilgrimsWithBookingLogic`:**

- Batch query alle group sizes in één keer (regel 5754-5767)
- In-memory tracking van group sizes
- Geen queries tijdens loop

### 8.2 Batch Operations

**Optimalisatie:** `batchAssignPilgrims` gebruikt bulk insert in plaats van individuele inserts.

**Code:**

```typescript
const assignments = pilgrimIds.map((pilgrimId) => ({
  group_id: groupId,
  pilgrim_id: pilgrimId,
}));

const { data, error } = await client.from('group_pilgrims').insert(assignments).select();
```

**Voordeel:** 1 query in plaats van n queries (waar n = aantal pelgrims)

### 8.3 In-Memory Tracking

**Optimalisatie:** Group sizes worden in-memory getrackt tijdens `autoAssignPilgrimsWithBookingLogic`.

**Code:**

```typescript
const groupSizes = new Map<string, number>();
// ... populate from batch query

// Update in-memory during loop
suitableGroup.availableSpace -= remainingPilgrims.length;
suitableGroup.currentSize += remainingPilgrims.length;
```

**Voordeel:** Geen extra queries tijdens toewijzing loop

### 8.4 Scalability

**Limieten:**

- Geen expliciete limieten op aantal groepen of pelgrims
- Database constraints en indexes zorgen voor performance
- Bin packing algoritme kan traag worden bij veel booking groups (O(n²) combinatie check)

**Aanbevelingen:**

- Batch queries gebruiken waar mogelijk
- In-memory tracking gebruiken
- Overweeg caching voor group sizes bij grote datasets

---

## 9. Samenvatting

### 9.1 Belangrijkste Punten

1. **Twee Toewijzingsmethoden:**
   - `autoAssignPilgrims`: Simpele sequentiële toewijzing
   - `autoAssignPilgrimsWithBookingLogic`: Geavanceerde bin packing met booking logic

2. **Booking Logic:**
   - Pelgrims metzelfde `booking_number` worden bij voorkeur bij elkaar gehouden
   - Probeert hele booking groups in één groep te plaatsen
   - Split grote booking groups over meerdere groepen
   - Combineert kleine booking groups waar mogelijk

3. **Max Groepsgrootte Prioriteit:**
   - Trip-specifieke setting > Organisatie default > 15 (hardcoded)

4. **Begeleider Toewijzing:**
   - Automatisch toegewezen aan eerste groep

5. **Database Constraints:**
   - `UNIQUE(pilgrim_id)` in `group_pilgrims` → pelgrim kan maar in één groep (globaal!)
   - `UNIQUE(trip_id, group_name)` in `groups` → unieke groep namen per reis

### 9.2 Bekende Problemen

1. **Globale Pelgrim Constraint:**
   - `UNIQUE(pilgrim_id)` voorkomt dat pelgrim in meerdere groepen zit (ook bij verschillende reizen)
   - Kan problemen veroorzaken als pelgrim aan meerdere reizen is gekoppeld

2. **Refresh Endpoint gebruikt geen Booking Logic:**
   - `/api/trips/[tripId]/refresh-groups` gebruikt simpele sequentiële toewijzing
   - Excel import gebruikt wel booking logic
   - Inconsistentie tussen beide flows

3. **Performance bij Grote Datasets:**
   - Bin packing combinatie check is O(n²)
   - Kan traag worden bij veel booking groups

### 9.3 Aanbevelingen

1. **Wijzig Database Constraint:**
   - Overweeg `UNIQUE(trip_id, pilgrim_id)` in plaats van `UNIQUE(pilgrim_id)` in `group_pilgrims`
   - Of: Voeg expliciete check toe voor pelgrims in andere reizen

2. **Consistentie:**
   - Gebruik `autoAssignPilgrimsWithBookingLogic` ook in refresh endpoint
   - Of: Maak expliciet onderscheid tussen "simpele" en "booking logic" refresh

3. **Performance:**
   - Gebruik batch queries waar mogelijk
   - Overweeg caching voor group sizes
   - Optimaliseer bin packing algoritme (bijv. limiet op combinatie checks)

---

**Einde Analyse**
