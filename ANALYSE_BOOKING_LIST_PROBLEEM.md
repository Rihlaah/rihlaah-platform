# Analyse: Boekingen Lijst Toont Geen Resultaten

## Probleem

De pagina `/dashboard/organisator/boekingen/overzicht` toont geen boekingen, terwijl er wel boekingen in de database staan met `organisation_id: "5a415c4b-e327-4056-a504-7f3e55c7e19c"`.

## Database Structuur

### Bookings Tabel

- Kolom: `organisation_id` (Engels, UUID)
- Voorbeeld booking:
  ```json
  {
    "id": "4ce2236d-c787-4c94-ab0e-2ff2c1a9e662",
    "booking_number": "umrahtravel-2025435",
    "organisation_id": "5a415c4b-e327-4056-a504-7f3e55c7e19c",
    "trip_id": "b80ff3a5-575b-46ee-8406-98cc8b93350e",
    "main_pilgrim_id": null,
    "booking_status": "pending",
    "payment_status": "unpaid"
  }
  ```

### Users Tabel

- Kolom: `organisatie_id` (Nederlands, UUID)
- Kolom: `auth_user_id` (UUID, verwijst naar `auth.users.id`)

## Edge Function: `organizer-bookings-list`

**Locatie:** `supabase/functions/organizer-bookings-list/index.ts`

### Authenticatie Flow

1. Haalt `Authorization` header op
2. Verifieert JWT token via `supabase.auth.getUser(accessToken)`
3. Haalt `users` record op via `auth_user_id`
4. Controleert of `dbUser.organisatie_id` bestaat

### Query Logica

```typescript
// Stap 1: Haal organisatie_id op uit users tabel
const { data: dbUser } = await supabase
  .from('users')
  .select('id, organisatie_id, role')
  .eq('auth_user_id', user.id)
  .single();

// Stap 2: Query bookings met filter
let query = supabase
  .from('bookings')
  .select(
    `
    id,
    booking_number,
    booking_status,
    payment_status,
    created_at,
    total_amount,
    deposit_amount,
    trip:trips(
      id,
      reisnaam
    ),
    main_pilgrim:pilgrims(
      voornaam,
      achternaam
    )
  `,
  )
  .eq('organisation_id', dbUser.organisatie_id) // <-- KRITIEK PUNT
  .order('created_at', { ascending: false });
```

### Belangrijke Details

- **Supabase Client:** Gebruikt `SUPABASE_SERVICE_ROLE_KEY` (bypass RLS)
- **Filter:** `.eq("organisation_id", dbUser.organisatie_id)`
- **Joins:**
  - `trip:trips(reisnaam)` - Left join
  - `main_pilgrim:pilgrims(voornaam, achternaam)` - Left join (kan NULL zijn)
- **Debug Logging:**
  - `console.log` voor `organisation_id` die wordt gebruikt
  - `console.log` voor aantal gevonden bookings

### RLS Policies

De `bookings` tabel heeft RLS enabled met:

- **SELECT policy voor authenticated:** Controleert of `users.organisatie_id = bookings.organisation_id`
- **SELECT policy voor service_role:** `USING (true)` - volledige toegang

**BELANGRIJK:** De Edge Function gebruikt `SERVICE_ROLE_KEY`, dus RLS zou geen probleem moeten zijn.

## Frontend: `app/dashboard/organisator/boekingen/overzicht/page.tsx`

### API Call

```typescript
const response = await fetch(
  `${cleanUrl}/functions/v1/organizer-bookings-list?${params.toString()}`,
  {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      'Content-Type': 'application/json',
    },
  },
);

const data = await response.json();
setBookings(data.bookings || []);
```

### Error Handling

- Toont error message als `response.ok === false`
- Toont "Geen boekingen gevonden" als `bookings.length === 0`
- Console logs errors

## Mogelijke Oorzaken

### 1. Kolomnaam Mismatch (VERMOEDELIJK)

- **Users tabel:** `organisatie_id` (Nederlands)
- **Bookings tabel:** `organisation_id` (Engels)
- **Query:** `.eq("organisation_id", dbUser.organisatie_id)`

**Vraag:** Is `dbUser.organisatie_id` gelijk aan `bookings.organisation_id`?

### 2. NULL Waarden

- `main_pilgrim_id` is `NULL` in de voorbeeld booking
- Join met `pilgrims` tabel zou geen probleem moeten zijn (left join)

### 3. RLS Policy Conflict

- Edge Function gebruikt `SERVICE_ROLE_KEY`, dus RLS zou geen probleem moeten zijn
- Maar misschien is er een policy die de join blokkeert?

### 4. Query Syntax

- Supabase PostgREST syntax voor joins zou correct moeten zijn
- Misschien is er een probleem met de nested select syntax?

## Debug Stappen

### 1. Controleer Edge Function Logs

In Supabase Dashboard → Edge Functions → `organizer-bookings-list` → Logs:

- Zoek naar: `[organizer-bookings-list] Fetching bookings for organisation_id: ...`
- Zoek naar: `[organizer-bookings-list] Found X bookings`
- Zoek naar errors

### 2. Test Query Direct in Supabase SQL Editor

```sql
-- Test 1: Check of organisatie_id overeenkomt
SELECT
  u.id as user_id,
  u.organisatie_id,
  b.id as booking_id,
  b.organisation_id as booking_organisation_id,
  b.booking_number
FROM users u
LEFT JOIN bookings b ON b.organisation_id = u.organisatie_id
WHERE u.auth_user_id = 'USER_AUTH_ID_HIER'
LIMIT 10;

-- Test 2: Direct query bookings
SELECT * FROM bookings
WHERE organisation_id = '5a415c4b-e327-4056-a504-7f3e55c7e19c'
LIMIT 10;
```

### 3. Test Edge Function Direct

```bash
curl -X GET \
  "https://YOUR_PROJECT.supabase.co/functions/v1/organizer-bookings-list" \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -H "Content-Type: application/json"
```

## Code Snippets

### Edge Function Query (Regel 108-128)

```typescript
let query = supabase
  .from('bookings')
  .select(
    `
    id,
    booking_number,
    booking_status,
    payment_status,
    created_at,
    total_amount,
    deposit_amount,
    trip:trips(
      id,
      reisnaam
    ),
    main_pilgrim:pilgrims(
      voornaam,
      achternaam
    )
  `,
  )
  .eq('organisation_id', dbUser.organisatie_id)
  .order('created_at', { ascending: false });
```

### Frontend API Call (Regel 94-114)

```typescript
const response = await fetch(
  `${cleanUrl}/functions/v1/organizer-bookings-list?${params.toString()}`,
  {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      'Content-Type': 'application/json',
    },
  },
);

if (!response.ok) {
  let errorMessage = 'Failed to load bookings';
  try {
    const errorData = await response.json();
    errorMessage = errorData.error?.message || errorMessage;
  } catch (e) {
    errorMessage = `HTTP ${response.status}: ${response.statusText}`;
  }
  throw new Error(errorMessage);
}

const data = await response.json();
setBookings(data.bookings || []);
```

## Wat We Weten

1. ✅ Edge Function is geïmplementeerd
2. ✅ Frontend pagina is geïmplementeerd
3. ✅ Authenticatie flow werkt (geen 401 errors)
4. ✅ Database bevat boekingen met `organisation_id: "5a415c4b-e327-4056-a504-7f3e55c7e19c"`
5. ❓ **ONBEKEND:** Wat logt de Edge Function?
6. ❓ **ONBEKEND:** Wat is de waarde van `dbUser.organisatie_id`?
7. ❓ **ONBEKEND:** Komt de query überhaupt aan bij de database?
8. ❓ **ONBEKEND:** Is er een error in de Edge Function logs?

## Volgende Stappen

1. **Check Supabase Edge Function Logs** voor:
   - `[organizer-bookings-list] Fetching bookings for organisation_id: ...`
   - `[organizer-bookings-list] Found X bookings`
   - Eventuele errors

2. **Test SQL Query Direct** in Supabase SQL Editor:

   ```sql
   SELECT * FROM bookings
   WHERE organisation_id = '5a415c4b-e327-4056-a504-7f3e55c7e19c';
   ```

3. **Check Browser Console** voor:
   - Network requests naar Edge Function
   - Response body
   - Error messages

4. **Verify User Data:**
   ```sql
   SELECT id, organisatie_id, auth_user_id
   FROM users
   WHERE auth_user_id = 'CURRENT_USER_AUTH_ID';
   ```

## Belangrijkste Vraag

**Is `users.organisatie_id` gelijk aan `bookings.organisation_id` voor dezelfde organisatie?**

Als de waarden niet overeenkomen, zal de query geen resultaten retourneren.
