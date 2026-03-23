# Analyse: Preferred Roomtype Data Flow Probleem

## Probleem

De gebruiker vult het formulier in (inclusief `preferred_roomtype` via `assignedRoom`), submit het formulier, en krijgt een succesmelding. Echter, de tabel `booking_pilgrims` wordt **niet** geüpdatet met de nieuwe waarde. De data blijft NULL of ongewijzigd.

## Data Flow Analyse

### Stap 1: Frontend Formulier (`CompleteProfileForm.tsx`)

**Locatie:** `app/booking/complete-profile/CompleteProfileForm.tsx`

**State:**

- Formulier gebruikt `assignedRoom` in de state (regel 103, 207)
- Gebruiker selecteert kamer via dropdown (regel 1490-1501)
- Waarde wordt opgeslagen in `formData[pilgrimId].assignedRoom`

**Probleem Gevonden:**
In `handleSubmit` (regel 367-478), bij het opbouwen van `cleanedPilgrims` (regel 398-431), wordt **`assignedRoom` NIET meegenomen** in het object dat naar de API wordt gestuurd!

```typescript
// Regel 406-428: cleanedPilgrims object
const cleaned = {
  booking_pilgrim_id: bookingPilgrim.id,
  first_name: cleanValue(pilgrimFormData.firstName) || null,
  last_name: cleanValue(pilgrimFormData.lastName) || null,
  // ... andere velden ...
  // ❌ MISSING: preferred_roomtype of assignedRoom
};
```

**Conclusie Stap 1:** Het formulier stuurt `assignedRoom` **niet mee** in de payload naar `/api/booking/process-completion`.

---

### Stap 2: API Route (`route.ts`)

**Locatie:** `app/api/booking/process-completion/route.ts`

**Data Ontvangst:**

- Route ontvangt `body.pilgrims` (regel 259)
- Elke pilgrim in de array heeft een `booking_pilgrim_id` en andere velden

**Enrichment Loop (regel 319-459):**

- `enrichedPilgrims` wordt opgebouwd door `{ ...pilgrim }` te doen (regel 321)
- Er worden extra velden toegevoegd (`auth_user_id`, `medical_conditions`, `wheelchair_usage`)
- **Maar:** Als `preferred_roomtype` of `assignedRoom` niet in de originele `pilgrim` object zit, wordt het ook niet toegevoegd

**RPC Call (regel 464-468):**

```typescript
const { data: rpcResult, error: rpcError } = await supabaseAdmin.rpc(
  'rpc_complete_booking_with_pilgrims',
  {
    p_token: token,
    p_pilgrims_data: enrichedPilgrims, // ← Hier zit preferred_roomtype NIET in
    p_expected_version: bookingVersion || null,
  },
);
```

**Conclusie Stap 2:** De route stuurt door wat het ontvangt. Als `preferred_roomtype` niet in de payload zit, komt het ook niet in de RPC call.

---

### Stap 3: RPC Functie (`rpc_complete_booking_with_pilgrims`)

**Locatie:** `migrations/20250225_rpc_complete_booking_with_pilgrims.sql`

**Data Extractie (regel 133-174):**

- RPC loopt door `p_pilgrims_data` (regel 133)
- Haalt `booking_pilgrim_id` op uit JSON (regel 135)
- **Haalt `preferred_roomtype` op uit DATABASE** (regel 137-138):
  ```sql
  SELECT type, preferred_roomtype, pilgrim_id
  INTO v_booking_pilgrim_type, v_booking_pilgrim_preferred_roomtype, v_booking_pilgrim_existing_pilgrim_id
  FROM public.booking_pilgrims
  WHERE id = v_booking_pilgrim_id AND booking_id = v_booking_id;
  ```

**Update Logic (regel 310-317):**

- Update van `booking_pilgrims` bevat **GEEN** `preferred_roomtype`:
  ```sql
  UPDATE public.booking_pilgrims
  SET
      pilgrim_id = v_pilgrim_id,
      first_name = NULLIF(TRIM(v_pilgrim->>'first_name'), ''),
      last_name = NULLIF(TRIM(v_pilgrim->>'last_name'), ''),
      birthdate = v_birthdate,
      gender = NULLIF(TRIM(v_pilgrim->>'gender'), '')
      -- ❌ MISSING: preferred_roomtype = ...
  WHERE id = v_booking_pilgrim_id;
  ```

**Gebruik van preferred_roomtype:**

- `v_booking_pilgrim_preferred_roomtype` wordt gebruikt voor `trip_pilgrims.room_type_booked` (regel 353)
- Maar dit is de **oude waarde uit de database**, niet de nieuwe waarde uit de input!

**Conclusie Stap 3:** De RPC functie:

1. Leest `preferred_roomtype` uit de database (oude waarde)
2. Update `booking_pilgrims` **zonder** `preferred_roomtype` te updaten
3. Gebruikt de oude waarde voor `trip_pilgrims.room_type_booked`

---

## Root Cause

**Twee problemen:**

1. **Frontend:** `assignedRoom` wordt niet meegenomen in de payload naar de API
2. **RPC:** Zelfs als `preferred_roomtype` in de payload zou zitten, wordt het niet geëxtraheerd uit de JSON en niet geüpdatet in `booking_pilgrims`

---

## Oplossing

### Fix 1: Frontend - Voeg `preferred_roomtype` toe aan payload

**Bestand:** `app/booking/complete-profile/CompleteProfileForm.tsx`

**Wijziging in `handleSubmit` (rond regel 406-428):**

```typescript
const cleaned = {
  booking_pilgrim_id: bookingPilgrim.id,
  first_name: cleanValue(pilgrimFormData.firstName) || null,
  last_name: cleanValue(pilgrimFormData.lastName) || null,
  // ... andere velden ...
  preferred_roomtype: cleanValue(pilgrimFormData.assignedRoom) || null, // ← TOEVOEGEN
  // ... rest van velden ...
};
```

### Fix 2: RPC - Extract en Update `preferred_roomtype` uit JSON

**Bestand:** `migrations/20250225_rpc_complete_booking_with_pilgrims.sql`

**Wijziging 1: Extract uit JSON (na regel 174):**

```sql
-- Preferred Roomtype: Haal uit JSON, fallback naar database waarde
v_booking_pilgrim_preferred_roomtype := COALESCE(
    NULLIF(TRIM(v_pilgrim->>'preferred_roomtype'), ''),
    NULLIF(TRIM(v_pilgrim->>'assignedRoom'), ''),  -- Fallback voor oude naam
    v_booking_pilgrim_preferred_roomtype  -- Fallback naar database waarde
);
```

**Wijziging 2: Update booking_pilgrims (rond regel 310-317):**

```sql
UPDATE public.booking_pilgrims
SET
    pilgrim_id = v_pilgrim_id,
    first_name = NULLIF(TRIM(v_pilgrim->>'first_name'), ''),
    last_name = NULLIF(TRIM(v_pilgrim->>'last_name'), ''),
    birthdate = v_birthdate,
    gender = NULLIF(TRIM(v_pilgrim->>'gender'), ''),
    preferred_roomtype = v_booking_pilgrim_preferred_roomtype,  -- ← TOEVOEGEN
    updated_at = now()  -- ← TOEVOEGEN (optioneel, maar goed voor audit)
WHERE id = v_booking_pilgrim_id;
```

---

## Debug Stappen

### Stap A: Verifieer Payload

1. Open browser DevTools → Network tab
2. Submit het formulier
3. Check de request naar `/api/booking/process-completion`
4. Inspect de `pilgrims` array in de request body
5. **Verwacht:** `preferred_roomtype` of `assignedRoom` moet aanwezig zijn

### Stap B: Check Server Logs

Na toevoegen van debug logging in `route.ts`:

1. Check console logs voor `[process-completion] DEBUG: Full enrichedPilgrims payload`
2. Verifieer dat `preferred_roomtype` in de JSON staat
3. Check of het correct wordt doorgegeven aan de RPC call

### Stap C: Database Check

Gebruik de SQL queries in `DEBUG_PREFERRED_ROOMTYPE_QUERIES.sql`:

1. Check huidige waarde in `booking_pilgrims.preferred_roomtype`
2. Check of er triggers zijn die updates blokkeren
3. Check of er constraints zijn die bepaalde waarden weigeren

---

## Test Plan

1. **Voor Fix:**
   - Vul formulier in met kamer selectie
   - Submit formulier
   - Check database: `booking_pilgrims.preferred_roomtype` moet NULL of oude waarde zijn

2. **Na Fix 1 (Frontend):**
   - Herhaal test
   - Check Network tab: `preferred_roomtype` moet in payload zitten
   - Check database: Nog steeds NULL (RPC moet nog gefixt worden)

3. **Na Fix 2 (RPC):**
   - Herhaal test
   - Check database: `booking_pilgrims.preferred_roomtype` moet nieuwe waarde hebben
   - Check `trip_pilgrims.room_type_booked` moet ook nieuwe waarde hebben

---

## Notities

- De RPC functie gebruikt momenteel `v_booking_pilgrim_preferred_roomtype` (uit database) voor `trip_pilgrims.room_type_booked`
- Na de fix moet dit de nieuwe waarde uit de input zijn
- Zorg dat de waarde valide is (moet bestaan in `booking.room_selection` - dit wordt al gecheckt in regel 319-335)
