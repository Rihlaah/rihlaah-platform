# Volledige Analyse: Geslacht (Gender) Integratie in Rihlaah

**Datum:** 2025-02-24  
**Doel:** Volledige analyse van hoe `geslacht` (gender) werkt binnen de bestaande Rihlaah-applicatie, zodat de nieuwe online booking-flow 100% compatibel is met automatische kamerverdeling en groepsindeling.

---

## 📊 1. Database Analyse

### 1.1 Tabel: `pilgrims.geslacht`

**Schema:**

```sql
geslacht TEXT NOT NULL CHECK (geslacht IN ('man', 'vrouw'))
```

**Eigenschappen:**

- **Type:** `TEXT`
- **Verplicht:** ✅ **NOT NULL** (database constraint)
- **Geldige Waarden:** `'man'` of `'vrouw'` (lowercase)
- **Constraint:** `CHECK (geslacht IN ('man', 'vrouw'))`

**Historische Wijzigingen:**

- Eerder: `'Man'`, `'Vrouw'`, `'Anders'` (hoofdletters)
- Migratie: `update-pilgrims-dropdowns.sql` converteerde naar lowercase
- `'Anders'` werd verwijderd en geconverteerd naar `'man'` (default)

**Bestand:** `create-pilgrims-table.sql` (regel 12)  
**Fix Script:** `fix-pilgrim-geslacht-constraint.sql` (tijdelijke fix voor NULL + hoofdletters)

---

### 1.2 Tabel: `room_availability.gender_type`

**Schema:**

```sql
gender_type VARCHAR(10) CHECK (gender_type IN ('Man', 'Vrouw', 'Gemengd'))
```

**Eigenschappen:**

- **Type:** `VARCHAR(10)`
- **Verplicht:** ❌ **NULLABLE** (kan NULL zijn)
- **Geldige Waarden:** `'Man'`, `'Vrouw'`, `'Gemengd'` (hoofdletters!)
- **Default:** `'Gemengd'` (via `add-room-assignment-fields.sql` regel 29-31)

**Belangrijk:**

- ⚠️ **Andere case dan `pilgrims.geslacht`!**
- `pilgrims.geslacht` = lowercase (`'man'`, `'vrouw'`)
- `room_availability.gender_type` = hoofdletters (`'Man'`, `'Vrouw'`, `'Gemengd'`)

**Bestand:** `add-room-assignment-fields.sql` (regel 14-15)

---

### 1.3 Tabel: `booking_pilgrims.gender`

**Schema:**

```sql
gender TEXT  -- NULLABLE, geen constraint
```

**Eigenschappen:**

- **Type:** `TEXT`
- **Verplicht:** ❌ **NULLABLE**
- **Geldige Waarden:** Geen database constraint (vrij formaat)
- **Gebruik:** Tijdelijke opslag tijdens booking flow

**Bestand:** `migrations/create-booking-module-tables.sql` (regel 100)

---

### 1.4 Tabel: `guides.geslacht`

**Schema:**

```sql
geslacht VARCHAR(20) CHECK (geslacht IN ('man', 'vrouw', 'anders'))
```

**Eigenschappen:**

- **Type:** `VARCHAR(20)`
- **Verplicht:** ❌ **NULLABLE**
- **Geldige Waarden:** `'man'`, `'vrouw'`, `'anders'` (lowercase)
- **Opmerking:** Guides hebben extra optie `'anders'` (pilgrims niet)

**Bestand:** `extend-guides-schema.sql` (regel 8)

---

### 1.5 Overzicht Database Kolommen

| Tabel               | Kolom         | Type        | Verplicht   | Geldige Waarden                 | Case         |
| ------------------- | ------------- | ----------- | ----------- | ------------------------------- | ------------ |
| `pilgrims`          | `geslacht`    | TEXT        | ✅ NOT NULL | `'man'`, `'vrouw'`              | lowercase    |
| `room_availability` | `gender_type` | VARCHAR(10) | ❌ NULLABLE | `'Man'`, `'Vrouw'`, `'Gemengd'` | Hoofdletters |
| `booking_pilgrims`  | `gender`      | TEXT        | ❌ NULLABLE | Geen constraint                 | Vrij         |
| `guides`            | `geslacht`    | VARCHAR(20) | ❌ NULLABLE | `'man'`, `'vrouw'`, `'anders'`  | lowercase    |

**Belangrijkste Bevinding:**

- ✅ **`pilgrims.geslacht` is de bron van waarheid** (NOT NULL, lowercase)
- ⚠️ **Case mismatch:** `pilgrims.geslacht` (lowercase) vs `room_availability.gender_type` (hoofdletters)
- ⚠️ **Conversie nodig:** `'man'` → `'Man'`, `'vrouw'` → `'Vrouw'`

---

## 🔍 2. Code Analyse — Kamerindeling

### 2.1 Waar Haalt Code Geslacht Vandaan?

**Service:** `AutomaticRoomAssignmentService`

**Code:** `lib/automaticRoomAssignment.ts`

#### A. Query Pelgrims met Geslacht

**Regel:** 187-193

```typescript
const { data, error } = await supabase
  .from('trip_pilgrims')
  .select(
    `
    *,
    pilgrim:pilgrims(*)  // ✅ Haalt pilgrims.geslacht op
  `,
  )
  .eq('trip_id', this.tripId);
```

**Resultaat:**

- `pilgrim.geslacht` komt uit `pilgrims` tabel
- Waarden: `'man'` of `'vrouw'` (lowercase)

#### B. Query Current Room Assignments

**Regel:** 557-565

```typescript
const { data: currentPilgrims, error } = await supabase
  .from('room_assignments')
  .select(
    `
    pilgrim:pilgrims(
      geslacht,  // ✅ Haalt geslacht op voor compatibility check
      trip_pilgrims!inner(booking_number, co_bookers_together)
    )
  `,
  )
  .eq('room_availability_id', room.id);
```

**Resultaat:**

- Haalt `geslacht` op van pelgrims die al in kamer zitten
- Gebruikt voor gender compatibility check

---

### 2.2 Wat Gebeurt Er Als Geslacht Ontbreekt?

#### Scenario 1: Geslacht is NULL

**Code:** Regel 572, 574

```typescript
const currentGenders = new Set(
  (currentPilgrims || []).map((cp: any) => cp.pilgrim?.geslacht).filter(Boolean),
);
const newGender = pilgrims[0].geslacht;
```

**Gedrag:**

- `.filter(Boolean)` verwijdert NULL/undefined waarden
- Als `newGender` NULL is → `pilgrims[0].geslacht` is undefined
- **Probleem:** `!currentGenders.has(undefined)` → kan incorrecte logica veroorzaken

#### Scenario 2: Geslacht in Filter

**Code:** Regel 430-431

```typescript
const malePilgrims = booking.pilgrims.filter((p) => p.geslacht === 'man');
const femalePilgrims = booking.pilgrims.filter((p) => p.geslacht === 'vrouw');
```

**Gedrag:**

- Pelgrims zonder `geslacht` worden **uitgesloten** van beide groepen
- **Probleem:** Pelgrims zonder geslacht worden **niet verwerkt** (blijven unassigned)

#### Scenario 3: Geslacht in Room Gender Type Update

**Code:** Regel 923-931

```typescript
const genders = new Set(pilgrims.map((p) => (p.geslacht === 'man' ? 'Man' : 'Vrouw')));
let genderType: 'Man' | 'Vrouw' | 'Gemengd';

if (genders.size === 1) {
  genderType = genders.values().next().value || 'Man'; // ⚠️ Fallback naar 'Man'
} else if (allowMixedGender) {
  genderType = 'Gemengd';
} else {
  genderType = pilgrims[0].geslacht === 'man' ? 'Man' : 'Vrouw'; // ⚠️ Als geslacht NULL → 'Vrouw' (incorrect!)
}
```

**Probleem:**

- Als `pilgrims[0].geslacht` NULL is → `pilgrims[0].geslacht === 'man'` = false → gebruikt `'Vrouw'` (incorrect!)
- Als alle pelgrims NULL geslacht hebben → `genders.size === 0` → gebruikt fallback `'Man'` (mogelijk incorrect)

---

### 2.3 Worden Pelgrims met Verschillend Geslacht Altijd Gescheiden?

**Antwoord:** **NEE, alleen als `co_bookers_together = FALSE`**

#### Regel 1: Co-Bookers Together = TRUE

**Code:** Regel 372-380, 391-415

```typescript
if (booking.co_bookers_together) {
  // Rule A.1: Co-bookers together = JA
  // → Groepeer per room_type, plaats samen (gemengd geslacht toegestaan binnen boeking)
  const result = await this.processCoBookersTogether(booking, availableRooms, createdRooms);
}
```

**Gedrag:**

- ✅ **Gemengd geslacht toegestaan** binnen dezelfde boeking
- ✅ `allowMixedGender = true` wordt doorgegeven
- ✅ Kamers worden gemarkeerd als `gender_type = 'Gemengd'`

#### Regel 2: Co-Bookers Together = FALSE

**Code:** Regel 418-425, 429-455

```typescript
else {
  // Rule A.2: Co-bookers together = NEE
  // → Splits op geslacht, plaats apart
  const result = await this.processCoBookersSeparate(booking, availableRooms, createdRooms)
}

// Split by gender first
const malePilgrims = booking.pilgrims.filter(p => p.geslacht === 'man')
const femalePilgrims = booking.pilgrims.filter(p => p.geslacht === 'vrouw')

// Process each gender separately
for (const pilgrims of [malePilgrims, femalePilgrims]) {
  // ...
  await this.fillRoomsForGroup(group, availableRooms, createdRooms, false)  // allowMixedGender = false
}
```

**Gedrag:**

- ✅ **Gescheiden op geslacht** - mannen en vrouwen apart
- ✅ `allowMixedGender = false` wordt doorgegeven
- ✅ Gender compatibility check voorkomt mixen

#### Regel 3: Gender Compatibility Check

**Code:** Regel 577-581

```typescript
// Check gender compatibility (only if not allowing mixed gender)
if (!allowMixedGender && currentGenders.size > 0 && !currentGenders.has(newGender)) {
  console.log(
    `🚫 Skipping room ${room.room_number} - gender conflict: existing genders [${Array.from(currentGenders).join(', ')}], new gender: ${newGender}`,
  );
  continue; // Skip deze kamer
}
```

**Gedrag:**

- ✅ Als `allowMixedGender = false` → check of geslacht overeenkomt
- ✅ Als geslacht niet overeenkomt → skip kamer (voorkomt mixen)
- ✅ Als `allowMixedGender = true` → geen check (gemengd toegestaan)

---

### 2.4 Wordt Geslacht Gebruikt als Harde Constraint?

**Antwoord:** **JA, maar alleen als `co_bookers_together = FALSE`**

**Harde Constraints:**

1. ✅ **Database constraint:** `pilgrims.geslacht` moet `'man'` of `'vrouw'` zijn (NOT NULL)
2. ✅ **Application constraint:** Als `co_bookers_together = FALSE` → geslacht moet overeenkomen
3. ✅ **Application constraint:** Verschillende boekingen mogen niet mixen als `co_bookers_together = TRUE`

**Zachte Constraints:**

- ⚠️ Als `co_bookers_together = TRUE` → geslacht wordt genegeerd (gemengd toegestaan)
- ⚠️ Als geslacht NULL is → wordt gefilterd (niet verwerkt)

---

### 2.5 Welke Waarden Worden Verwacht?

**In `pilgrims.geslacht`:**

- ✅ `'man'` (lowercase)
- ✅ `'vrouw'` (lowercase)
- ❌ `'Man'`, `'Vrouw'` (hoofdletters) - worden niet herkend in filters
- ❌ `NULL` - veroorzaakt problemen

**In `room_availability.gender_type`:**

- ✅ `'Man'` (hoofdletter)
- ✅ `'Vrouw'` (hoofdletter)
- ✅ `'Gemengd'` (hoofdletter)

**Conversie Logica:**
**Code:** Regel 923

```typescript
const genders = new Set(pilgrims.map((p) => (p.geslacht === 'man' ? 'Man' : 'Vrouw')));
```

**Conversie:**

- `'man'` → `'Man'`
- `'vrouw'` → `'Vrouw'`
- ⚠️ Als `geslacht` NULL → `undefined === 'man'` = false → `'Vrouw'` (incorrect!)

---

## 📥 3. Code Analyse — Excel Import

### 3.1 Mapping van Excel-Kolommen

**Bestand:** `app/api/import/pilgrims/route.ts`

**Code:** Regel 87, 697

```typescript
// Excel kolom mapping
geslacht: 'Geslacht',  // Header in Excel

// Normalisatie
geslacht: row.geslacht ? row.geslacht.toLowerCase() : null,
```

**Normalisatie:**

- ✅ `.toLowerCase()` → converteert naar lowercase
- ✅ `'Man'` → `'man'`
- ✅ `'Vrouw'` → `'vrouw'`
- ✅ `'MAN'` → `'man'`
- ✅ `'VROUW'` → `'vrouw'`
- ⚠️ Als leeg → `null` (kan database constraint error veroorzaken!)

---

### 3.2 Validatie

**Code:** Geen expliciete validatie in import flow

**Probleem:**

- ❌ Geen check of `geslacht` `'man'` of `'vrouw'` is
- ❌ Als Excel waarde `'anders'` of `'other'` bevat → wordt opgeslagen als `'anders'` (database constraint error!)
- ❌ Als Excel waarde leeg is → wordt `null` (database constraint error!)

**Database Constraint:**

```sql
CHECK (geslacht IN ('man', 'vrouw'))
```

- ❌ `NULL` → constraint error
- ❌ `'anders'` → constraint error
- ❌ `'other'` → constraint error

---

### 3.3 Consistentie met Kamerindeling

**Excel Import:**

- ✅ Normaliseert naar lowercase (`'man'`, `'vrouw'`)
- ✅ Slaat op in `pilgrims.geslacht`

**Kamerindeling:**

- ✅ Verwacht lowercase (`'man'`, `'vrouw'`)
- ✅ Gebruikt `pilgrims.geslacht` direct

**Conclusie:**

- ✅ **Consistent** - beide gebruiken lowercase
- ⚠️ **Probleem:** Geen validatie in import → kan constraint errors veroorzaken

---

## 👥 4. Code Analyse — Groepsindeling

### 4.1 Speelt Geslacht een Rol in Groepsindeling?

**Antwoord:** **NEE, geslacht wordt NIET gebruikt in groepsindeling**

**Service:** `groupService.autoAssignPilgrimsWithBookingLogic()`

**Code:** `lib/database.ts` (regel 5622-5631)

```typescript
// Get pilgrims with booking information from trip_pilgrims
const { data: tripPilgrims, error: pilgrimsError } = await client
  .from('trip_pilgrims')
  .select(
    `
    pilgrim_id,
    booking_number,  // ✅ Gebruikt
    pilgrim:pilgrims(id, voornaam, achternaam)  // ❌ geslacht NIET opgehaald!
  `,
  )
  .eq('trip_id', tripId)
  .in('pilgrim_id', pilgrimIds);
```

**Bevinding:**

- ❌ `geslacht` wordt **NIET** opgehaald in groepsindeling query
- ❌ `geslacht` wordt **NIET** gebruikt in groepsindeling logica
- ✅ Alleen `booking_number` wordt gebruikt voor groepering

**Conclusie:**

- ✅ **Geslacht is NIET nodig voor groepsindeling**
- ✅ Groepsindeling gebruikt alleen `booking_number` voor groepering
- ✅ Geslacht wordt alleen gebruikt voor **kamerindeling**

---

### 4.2 Moet Nieuwe Booking Module Geslacht Leveren voor Groepsindeling?

**Antwoord:** **NEE, geslacht is niet nodig voor groepsindeling**

**Reden:**

- Groepsindeling gebruikt alleen `booking_number` voor groepering
- Geslacht wordt niet opgehaald of gebruikt in groepsindeling queries
- Groepsindeling is gender-agnostic

**Maar:**

- ✅ Geslacht **IS nodig** voor kamerindeling
- ✅ Geslacht moet worden opgeslagen in `pilgrims.geslacht` voor kamerindeling

---

## ⚠️ 5. Impactanalyse voor Nieuwe Booking Module

### 5.1 Waar MOET Online Booking Geslacht Opslaan?

**Aanbeveling:** **Twee plaatsen**

#### 1. `booking_pilgrims.gender` (Tijdelijk)

- ✅ Opslaan tijdens booking-create flow
- ✅ Gebruik voor validatie en display
- ✅ Wordt later gekopieerd naar `pilgrims.geslacht`

#### 2. `pilgrims.geslacht` (Definitief)

- ✅ **VERPLICHT** - database constraint (NOT NULL)
- ✅ **BRON VAN WAARHEID** - gebruikt door kamerindeling
- ✅ Moet worden aangemaakt tijdens booking-create (minimale pelgrim)

**NIET Opslaan In:**

- ❌ `trip_pilgrims.geslacht` - bestaat niet
- ❌ `room_availability.gender_type` - wordt automatisch bepaald door kamerindeling

---

### 5.2 Welke Waarden MOET Booking Opslaan?

**Aanbeveling:** **Exact dezelfde waarden als Excel import**

| Input (User)                    | Normalisatie     | Database Waarde           |
| ------------------------------- | ---------------- | ------------------------- |
| `'man'`, `'Man'`, `'MAN'`       | `.toLowerCase()` | `'man'`                   |
| `'vrouw'`, `'Vrouw'`, `'VROUW'` | `.toLowerCase()` | `'vrouw'`                 |
| `'male'`, `'m'`                 | Map naar         | `'man'`                   |
| `'female'`, `'f'`, `'v'`        | Map naar         | `'vrouw'`                 |
| Leeg / NULL                     | ❌ **ERROR**     | Database constraint error |

**Validatie:**

```typescript
function normalizeGender(input: string | null | undefined): 'man' | 'vrouw' {
  if (!input) {
    throw new Error('Gender is required');
  }

  const normalized = input.toLowerCase().trim();

  if (normalized === 'man' || normalized === 'm' || normalized === 'male') {
    return 'man';
  }

  if (
    normalized === 'vrouw' ||
    normalized === 'v' ||
    normalized === 'female' ||
    normalized === 'f'
  ) {
    return 'vrouw';
  }

  throw new Error(`Invalid gender value: ${input}. Must be 'man' or 'vrouw'`);
}
```

---

### 5.3 Welke Velden MOETEN Verplicht Zijn bij Online Booking?

**Minimaal Vereist voor Kamerindeling:**

| Veld                      | Verplicht? | Reden                                                        |
| ------------------------- | ---------- | ------------------------------------------------------------ |
| `pilgrims.geslacht`       | ✅ **JA**  | Database constraint (NOT NULL) + gebruikt door kamerindeling |
| `booking_pilgrims.gender` | ✅ **JA**  | Tijdelijke opslag tijdens booking flow                       |
| `pilgrims.voornaam`       | ✅ **JA**  | Database constraint (NOT NULL)                               |
| `pilgrims.achternaam`     | ✅ **JA**  | Database constraint (NOT NULL)                               |
| `pilgrims.email`          | ✅ **JA**  | Database constraint (NOT NULL) + uniek per organisatie       |
| `pilgrims.geboortedatum`  | ✅ **JA**  | Database constraint (NOT NULL)                               |
| `pilgrims.mobiel`         | ✅ **JA**  | Database constraint (NOT NULL)                               |

**Optioneel (Kunnen Later Aangevuld):**

- `pilgrims.nationaliteit` (nullable gemaakt)
- `pilgrims.paspoortnummer` (nullable gemaakt)
- `pilgrims.paspoort_vervaldatum` (nullable gemaakt)
- `pilgrims.visum_status` (nullable gemaakt)
- `pilgrims.noodcontact_*` (nullable gemaakt)

---

### 5.4 Wat Zijn de Risico's als Booking Géén Geslacht Opslaat?

#### Risico 1: Database Constraint Error

**Probleem:**

```sql
-- pilgrims.geslacht is NOT NULL
INSERT INTO pilgrims (..., geslacht) VALUES (..., NULL)
-- ❌ ERROR: null value in column "geslacht" violates not-null constraint
```

**Impact:** 🔴 **KRITIEK** - Booking-create faalt volledig

---

#### Risico 2: Kamerindeling Faalt

**Probleem:**

```typescript
// Regel 430-431: Filter op geslacht
const malePilgrims = booking.pilgrims.filter((p) => p.geslacht === 'man');
const femalePilgrims = booking.pilgrims.filter((p) => p.geslacht === 'vrouw');

// Pelgrims zonder geslacht worden uitgesloten van beide groepen
// → Blijven unassigned
```

**Impact:** 🔴 **KRITIEK** - Pelgrims kunnen niet worden toegewezen aan kamers

---

#### Risico 3: Incorrecte Room Gender Type

**Probleem:**

```typescript
// Regel 931: Fallback logica
genderType = pilgrims[0].geslacht === 'man' ? 'Man' : 'Vrouw';
// Als geslacht NULL → gebruikt 'Vrouw' (incorrect!)
```

**Impact:** 🟠 **HOOG** - Kamers krijgen verkeerde `gender_type` label

---

#### Risico 4: Gender Compatibility Check Faalt

**Probleem:**

```typescript
// Regel 578: Gender compatibility check
if (!allowMixedGender && currentGenders.size > 0 && !currentGenders.has(newGender)) {
  // Als newGender undefined is → check faalt incorrect
}
```

**Impact:** 🟠 **HOOG** - Pelgrims kunnen in verkeerde kamers worden geplaatst

---

#### Risico 5: Groepsindeling Werkt Wel

**Probleem:** Geen probleem - groepsindeling gebruikt geslacht niet

**Impact:** ✅ **GEEN RISICO** - Groepsindeling werkt ongeacht geslacht

---

## 📋 6. Overzicht: Alle Bestanden waar Geslacht Gebruikt Wordt

### 6.1 Database Schema Bestanden

| Bestand                                       | Regel | Gebruik                                                                                        |
| --------------------------------------------- | ----- | ---------------------------------------------------------------------------------------------- |
| `create-pilgrims-table.sql`                   | 12    | Schema definitie: `geslacht TEXT NOT NULL CHECK (geslacht IN ('man', 'vrouw'))`                |
| `add-room-assignment-fields.sql`              | 15    | Schema definitie: `gender_type VARCHAR(10) CHECK (gender_type IN ('Man', 'Vrouw', 'Gemengd'))` |
| `update-pilgrims-dropdowns.sql`               | 2-14  | Migratie: Converteer hoofdletters naar lowercase, verwijder 'Anders'                           |
| `fix-pilgrim-geslacht-constraint.sql`         | 1-28  | Fix script: Tijdelijke fix voor NULL + hoofdletters                                            |
| `migrations/create-booking-module-tables.sql` | 100   | Schema definitie: `booking_pilgrims.gender TEXT` (nullable)                                    |

---

### 6.2 Code Bestanden — Kamerindeling

| Bestand                          | Regel     | Gebruik                                                      |
| -------------------------------- | --------- | ------------------------------------------------------------ |
| `lib/automaticRoomAssignment.ts` | 430-431   | Filter pelgrims op geslacht (man/vrouw)                      |
| `lib/automaticRoomAssignment.ts` | 438       | Bepaal gender voor room type group                           |
| `lib/automaticRoomAssignment.ts` | 572-574   | Haal current genders op, check compatibility                 |
| `lib/automaticRoomAssignment.ts` | 577-581   | Gender compatibility check (harde constraint)                |
| `lib/automaticRoomAssignment.ts` | 723-746   | Groepeer restanten op gender + room type                     |
| `lib/automaticRoomAssignment.ts` | 775-784   | Gender compatibility check tussen boekingen                  |
| `lib/automaticRoomAssignment.ts` | 923-931   | Update room gender_type (conversie lowercase → hoofdletters) |
| `lib/automaticRoomAssignment.ts` | 964       | Set room gender_type bij aanmaken nieuwe kamer               |
| `lib/automaticRoomAssignment.ts` | 1321-1322 | Check gender conflict bij room swap                          |
| `lib/automaticRoomAssignment.ts` | 1369-1381 | Check of swap gender conflict veroorzaakt                    |

---

### 6.3 Code Bestanden — Excel Import

| Bestand                            | Regel              | Gebruik                                                                    |
| ---------------------------------- | ------------------ | -------------------------------------------------------------------------- |
| `app/api/import/pilgrims/route.ts` | 87                 | Excel kolom mapping: `geslacht: 'Geslacht'`                                |
| `app/api/import/pilgrims/route.ts` | 113, 139, 165, 191 | Voorbeelddata: `geslacht: 'man'` of `'vrouw'`                              |
| `app/api/import/pilgrims/route.ts` | 697                | Normalisatie: `geslacht: row.geslacht ? row.geslacht.toLowerCase() : null` |
| `PELGRIMS_IMPORT_INSTRUCTIES.md`   | 43                 | Documentatie: `geslacht` kolom specificatie                                |

---

### 6.4 Code Bestanden — Type Definitions

| Bestand                                                 | Regel  | Gebruik                                     |
| ------------------------------------------------------- | ------ | ------------------------------------------- | -------- | ---------- |
| `lib/types.ts`                                          | 473    | Interface: `geslacht: 'man'                 | 'vrouw'` |
| `lib/types.ts`                                          | 392    | Interface: `gender_type?: 'Man'             | 'Vrouw'  | 'Gemengd'` |
| `supabase/functions/_shared/booking/booking.schemas.ts` | 52, 92 | Zod schema: `gender: z.string().optional()` |

---

### 6.5 Code Bestanden — UI Forms

| Bestand                                             | Regel                  | Gebruik                                        |
| --------------------------------------------------- | ---------------------- | ---------------------------------------------- | -------- | -------- | --- | ----- |
| `app/dashboard/organisator/pelgrims/nieuw/page.tsx` | 173                    | Form: `geslacht: formData.geslacht as 'man'    | 'vrouw'` |
| `app/dashboard/organisator/pelgrims/[id]/page.tsx`  | 684                    | Form: `geslacht: e.target.value as 'man'       | 'vrouw'` |
| `lib/database.ts`                                   | 2945, 3102, 3158, 3256 | Service: `geslacht: formData.geslacht as 'man' | 'vrouw'  | 'anders' |     | null` |

---

## 🎯 7. Aanbevelingen voor Booking Module

### 7.1 Waar Opslaan?

**Aanbeveling:**

1. ✅ **`booking_pilgrims.gender`** - Tijdelijk tijdens booking flow
2. ✅ **`pilgrims.geslacht`** - Definitief (VERPLICHT, NOT NULL)

**Flow:**

```
Booking Create:
  1. User vult gender in → opslaan in booking_pilgrims.gender
  2. Maak minimale pilgrim aan → kopieer naar pilgrims.geslacht

After-Booking:
  1. User vult volledige data in
  2. Update pilgrims.geslacht (als gewijzigd)
```

---

### 7.2 Hoe Opslaan?

**Aanbeveling: Normalisatie Functie**

```typescript
// supabase/functions/_shared/booking/gender.utils.ts
export function normalizeGender(input: string | null | undefined): 'man' | 'vrouw' {
  if (!input) {
    throw new Error('Gender is required and cannot be null or empty');
  }

  const normalized = input.toLowerCase().trim();

  // Direct matches
  if (normalized === 'man' || normalized === 'm') {
    return 'man';
  }

  if (normalized === 'vrouw' || normalized === 'v' || normalized === 'vrouw') {
    return 'vrouw';
  }

  // English alternatives
  if (normalized === 'male') {
    return 'man';
  }

  if (normalized === 'female') {
    return 'vrouw';
  }

  throw new Error(
    `Invalid gender value: "${input}". Must be one of: man, vrouw, m, v, male, female`,
  );
}
```

**Gebruik:**

```typescript
// In booking-create
const normalizedGender = normalizeGender(booking_pilgrim.gender);

// Opslaan
await supabase.from('pilgrims').insert({
  geslacht: normalizedGender, // ✅ Altijd 'man' of 'vrouw' (lowercase)
  // ...
});
```

---

### 7.3 Hoe Valideren?

**Aanbeveling: Zod Schema**

```typescript
// supabase/functions/_shared/booking/booking.schemas.ts
export const genderSchema = z
  .string()
  .toLowerCase()
  .refine((val) => val === 'man' || val === 'vrouw', {
    message: "Gender must be 'man' or 'vrouw'",
  })
  .transform((val) => val as 'man' | 'vrouw');

// Of met alternatieven
export const genderSchemaFlexible = z
  .string()
  .toLowerCase()
  .transform((val) => {
    if (val === 'man' || val === 'm' || val === 'male') return 'man';
    if (val === 'vrouw' || val === 'v' || val === 'female') return 'vrouw';
    throw new Error(`Invalid gender: ${val}`);
  });
```

**Gebruik in Booking Create Schema:**

```typescript
export const bookingPilgrimSchema = z.object({
  first_name: z.string().min(1),
  last_name: z.string().min(1),
  gender: genderSchema, // ✅ Verplicht, gevalideerd
  birthdate: z.string().optional(),
  email: z.string().email().optional(),
  phone: z.string().optional(),
  preferred_roomtype: z.string().optional(),
});
```

---

### 7.4 Hoe Aansluiten op Bestaande Kamerindeling?

**Aanbeveling: Exact dezelfde waarden gebruiken**

#### Stap 1: Normaliseer Input

```typescript
const normalizedGender = normalizeGender(booking_pilgrim.gender);
// Resultaat: 'man' of 'vrouw' (lowercase)
```

#### Stap 2: Opslaan in pilgrims.geslacht

```typescript
await supabase.from('pilgrims').insert({
  geslacht: normalizedGender, // ✅ 'man' of 'vrouw' (lowercase)
  // ...
});
```

#### Stap 3: Kamerindeling Gebruikt Direct

```typescript
// automaticRoomAssignment.ts gebruikt pilgrims.geslacht direct
const malePilgrims = booking.pilgrims.filter((p) => p.geslacht === 'man');
const femalePilgrims = booking.pilgrims.filter((p) => p.geslacht === 'vrouw');
// ✅ Werkt automatisch als geslacht correct is opgeslagen
```

**Belangrijk:**

- ✅ Gebruik **exact** `'man'` of `'vrouw'` (lowercase)
- ✅ **Geen** hoofdletters (`'Man'`, `'Vrouw'`)
- ✅ **Geen** andere waarden (`'anders'`, `'other'`, etc.)
- ✅ **Geen** NULL waarden

---

## 📊 8. Samenvatting: Exacte Waarden + Normalisatieproces

### 8.1 Database Waarden

| Tabel               | Kolom         | Verwachte Waarden               | Case         | Verplicht   |
| ------------------- | ------------- | ------------------------------- | ------------ | ----------- |
| `pilgrims`          | `geslacht`    | `'man'`, `'vrouw'`              | lowercase    | ✅ NOT NULL |
| `room_availability` | `gender_type` | `'Man'`, `'Vrouw'`, `'Gemengd'` | Hoofdletters | ❌ NULLABLE |
| `booking_pilgrims`  | `gender`      | Geen constraint                 | Vrij         | ❌ NULLABLE |

---

### 8.2 Normalisatieproces

**Input → Database:**

```
User Input → Normalisatie → Database
─────────────────────────────────────
'man'      → 'man'        → 'man' ✅
'Man'      → 'man'        → 'man' ✅
'MAN'      → 'man'        → 'man' ✅
'm'        → 'man'        → 'man' ✅
'male'     → 'man'        → 'man' ✅
'vrouw'    → 'vrouw'      → 'vrouw' ✅
'Vrouw'    → 'vrouw'      → 'vrouw' ✅
'VROUW'    → 'vrouw'      → 'vrouw' ✅
'v'        → 'vrouw'      → 'vrouw' ✅
'female'   → 'vrouw'      → 'vrouw' ✅
''         → ERROR        → ❌ Constraint error
NULL       → ERROR        → ❌ Constraint error
'anders'   → ERROR        → ❌ Constraint error
'other'    → ERROR        → ❌ Constraint error
```

---

### 8.3 Conversie: pilgrims.geslacht → room_availability.gender_type

**Code:** `lib/automaticRoomAssignment.ts` (regel 923)

```typescript
// Conversie: lowercase → hoofdletters
const genders = new Set(pilgrims.map((p) => (p.geslacht === 'man' ? 'Man' : 'Vrouw')));
// 'man' → 'Man'
// 'vrouw' → 'Vrouw'
```

**Belangrijk:**

- ✅ Conversie gebeurt **automatisch** in kamerindeling code
- ✅ Booking module hoeft **geen** conversie te doen
- ✅ Opslaan als lowercase in `pilgrims.geslacht` is voldoende

---

## ⚠️ 9. Risicoanalyse: Wat Gaat Stuk als We Geslacht Vergeten?

### 9.1 Database Constraint Error

**Scenario:** Booking-create probeert pelgrim aan te maken zonder `geslacht`

**Error:**

```
ERROR: null value in column "geslacht" violates not-null constraint
```

**Impact:** 🔴 **KRITIEK** - Booking-create faalt volledig

**Oplossing:** ✅ Zorg dat `geslacht` altijd wordt ingevuld en gevalideerd

---

### 9.2 Kamerindeling Faalt

**Scenario:** Pelgrims zonder `geslacht` worden niet toegewezen

**Code:** Regel 430-431

```typescript
const malePilgrims = booking.pilgrims.filter((p) => p.geslacht === 'man');
const femalePilgrims = booking.pilgrims.filter((p) => p.geslacht === 'vrouw');
// Pelgrims zonder geslacht worden uitgesloten → blijven unassigned
```

**Impact:** 🔴 **KRITIEK** - Pelgrims kunnen niet worden toegewezen aan kamers

**Oplossing:** ✅ Zorg dat `geslacht` altijd wordt ingevuld voordat kamerindeling wordt getriggerd

---

### 9.3 Incorrecte Room Gender Type

**Scenario:** Room krijgt verkeerde `gender_type` als geslacht NULL is

**Code:** Regel 931

```typescript
genderType = pilgrims[0].geslacht === 'man' ? 'Man' : 'Vrouw';
// Als geslacht NULL → gebruikt 'Vrouw' (incorrect!)
```

**Impact:** 🟠 **HOOG** - Kamers krijgen verkeerde label, kan leiden tot incorrecte assignments

**Oplossing:** ✅ Zorg dat `geslacht` altijd geldig is voordat kamerindeling wordt getriggerd

---

### 9.4 Gender Compatibility Check Faalt

**Scenario:** Check faalt incorrect als geslacht NULL is

**Code:** Regel 578

```typescript
if (!allowMixedGender && currentGenders.size > 0 && !currentGenders.has(newGender)) {
  // Als newGender undefined is → check kan incorrect zijn
}
```

**Impact:** 🟠 **HOOG** - Pelgrims kunnen in verkeerde kamers worden geplaatst

**Oplossing:** ✅ Zorg dat `geslacht` altijd geldig is voordat kamerindeling wordt getriggerd

---

## ✅ 10. Finale Aanbevelingen

### 10.1 Waar Opslaan

**✅ Aanbeveling:**

1. **`booking_pilgrims.gender`** - Tijdelijk tijdens booking flow (voor validatie en display)
2. **`pilgrims.geslacht`** - Definitief (VERPLICHT, NOT NULL, gebruikt door kamerindeling)

**NIET Opslaan In:**

- ❌ `trip_pilgrims.geslacht` - bestaat niet
- ❌ `room_availability.gender_type` - wordt automatisch bepaald

---

### 10.2 Hoe Opslaan

**✅ Aanbeveling:**

- Gebruik normalisatie functie: `normalizeGender(input)`
- Opslaan als **lowercase** (`'man'`, `'vrouw'`)
- Valideer met Zod schema: `genderSchema`
- **Geen** NULL waarden toestaan

---

### 10.3 Hoe Valideren

**✅ Aanbeveling:**

- **Client-side:** Dropdown met opties `'man'` en `'vrouw'`
- **Server-side:** Zod schema validatie
- **Database:** CHECK constraint (al aanwezig)

---

### 10.4 Hoe Aansluiten op Bestaande Kamerindeling

**✅ Aanbeveling:**

- Opslaan als **exact** `'man'` of `'vrouw'` (lowercase) in `pilgrims.geslacht`
- Kamerindeling code gebruikt dit direct (geen conversie nodig)
- Conversie naar `room_availability.gender_type` (hoofdletters) gebeurt automatisch

---

### 10.5 Verplichte Velden voor Booking Module

**✅ Minimaal Vereist:**

| Veld            | Tabel              | Verplicht? | Reden                                                        |
| --------------- | ------------------ | ---------- | ------------------------------------------------------------ |
| `gender`        | `booking_pilgrims` | ✅ **JA**  | Tijdelijke opslag + validatie                                |
| `geslacht`      | `pilgrims`         | ✅ **JA**  | Database constraint (NOT NULL) + gebruikt door kamerindeling |
| `voornaam`      | `pilgrims`         | ✅ **JA**  | Database constraint (NOT NULL)                               |
| `achternaam`    | `pilgrims`         | ✅ **JA**  | Database constraint (NOT NULL)                               |
| `email`         | `pilgrims`         | ✅ **JA**  | Database constraint (NOT NULL) + uniek per organisatie       |
| `geboortedatum` | `pilgrims`         | ✅ **JA**  | Database constraint (NOT NULL)                               |
| `mobiel`        | `pilgrims`         | ✅ **JA**  | Database constraint (NOT NULL)                               |

---

## 📋 11. Conclusie

### Belangrijkste Bevindingen:

1. **`pilgrims.geslacht` is KRITIEK**
   - ✅ NOT NULL database constraint
   - ✅ Gebruikt door kamerindeling (harde constraint)
   - ✅ Moet exact `'man'` of `'vrouw'` zijn (lowercase)

2. **Geslacht wordt NIET gebruikt in groepsindeling**
   - ✅ Groepsindeling is gender-agnostic
   - ✅ Gebruikt alleen `booking_number` voor groepering

3. **Case Mismatch tussen Tabellen**
   - ⚠️ `pilgrims.geslacht` = lowercase (`'man'`, `'vrouw'`)
   - ⚠️ `room_availability.gender_type` = hoofdletters (`'Man'`, `'Vrouw'`, `'Gemengd'`)
   - ✅ Conversie gebeurt automatisch in kamerindeling code

4. **Normalisatie is Essentieel**
   - ✅ Gebruik `.toLowerCase()` voor input normalisatie
   - ✅ Valideer met Zod schema
   - ✅ Map alternatieven (`'m'`, `'male'`, `'v'`, `'female'`) naar standaard waarden

5. **Risico's zonder Geslacht**
   - 🔴 Database constraint error (booking-create faalt)
   - 🔴 Kamerindeling faalt (pelgrims blijven unassigned)
   - 🟠 Incorrecte room gender_type (verkeerde labels)

---

**Document gegenereerd:** 2025-02-24  
**Status:** Volledige analyse compleet - Klaar voor implementatie
