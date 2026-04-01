# Analyse: Verschillen tussen Admin en Organizer Statistieken

## Samenvatting

Er zijn **kritieke verschillen** tussen de Admin en Organizer statistieken die leiden tot inconsistente data.

---

## 1. Scope (Organisatie Filter)

### Admin Route (`app/api/admin/statistieken/route.ts`)

- **Scope:** **GLOBAL** - Haalt data op van **alle organisaties**
- **Query:** Geen filter op `organisation_id`
  ```typescript
  .from('bookings')
  .select('...')
  .gte('created_at', startDate)
  .lte('created_at', endDate)
  ```
- **Potentieel probleem:** Telt mogelijk "orphan" bookings mee (bookings zonder linked organisation)

### Organizer Route (`app/api/organizer/statistieken/route.ts`)

- **Scope:** **ORGANISATIE-SPECIFIEK** - Filtert op `organisation_id`
- **Query:** Gebruikt RPC functie `rpc_get_organizer_stats` met `p_org_id` parameter
- **Filter:** Alle queries in de RPC functie hebben `WHERE organisation_id = p_org_id`

**Verschil:** Admin telt alle organisaties, Organizer alleen de eigen organisatie.

---

## 2. Status Filters (Cancelled) - **KRITIEK VERSCHIL**

### Admin Route

- **Filter:** `booking_status !== 'cancelled'`
- **Betekenis:** Telt **alle** boekingen behalve cancelled (inclusief `'pending'` en `'confirmed'`)
- **Code:**
  ```typescript
  const validBookings = bookingsData?.filter((b) => b.booking_status !== 'cancelled') || [];
  ```

### Organizer Route (RPC Functie)

- **Filter:** `booking_status = 'confirmed'`
- **Betekenis:** Telt **alleen** bevestigde boekingen (exclusief `'pending'` en `'cancelled'`)
- **Code (in RPC):**
  ```sql
  WHERE organisation_id = p_org_id
    AND booking_status = 'confirmed'
    AND created_at >= p_start_date
    AND created_at <= p_end_date
  ```

**KRITIEK VERSCHIL:**

- **Admin:** Telt `'pending'` + `'confirmed'` boekingen
- **Organizer:** Telt **alleen** `'confirmed'` boekingen

Dit verklaart waarom Admin hogere cijfers kan tonen!

---

## 3. Datum Grenzen

### Admin Route

- **Methode:** `.gte('created_at', startDate)` en `.lte('created_at', endDate)`
- **Tijdzone:** ISO strings (waarschijnlijk UTC)
- **Code:**
  ```typescript
  .gte('created_at', startDate)
  .lte('created_at', endDate)
  ```

### Organizer Route (RPC Functie)

- **Methode:** `created_at >= p_start_date` en `created_at <= p_end_date`
- **Tijdzone:** TIMESTAMPTZ (PostgreSQL timezone handling)
- **Code:**
  ```sql
  AND created_at >= p_start_date
  AND created_at <= p_end_date
  ```

**Verschil:** Beide gebruiken dezelfde logica, maar Admin gebruikt Supabase client filters, Organizer gebruikt SQL operators. Dit zou hetzelfde resultaat moeten geven, maar er kan een subtiel verschil zijn in timezone handling.

---

## 4. Berekening (Rooms & Extras)

### Admin Route

- **Methode:** JavaScript reduce in TypeScript
- **Code:**
  ```typescript
  const roomsRevenue = validBookings.reduce((sum, b) => sum + (Number(b.rooms_amount) || 0), 0);
  const extrasRevenue = validBookings.reduce((sum, b) => sum + (Number(b.extras_amount) || 0), 0);
  ```

### Organizer Route (RPC Functie)

- **Methode:** SQL SUM aggregatie
- **Code:**
  ```sql
  SELECT COALESCE(SUM(total_amount), 0)
  FROM public.bookings
  WHERE organisation_id = p_org_id
    AND booking_status = 'confirmed'
  ```
- **Opmerking:** De RPC functie berekent alleen `total_amount`, niet apart `rooms_amount` en `extras_amount`

**Verschil:** Admin berekent rooms en extras apart, Organizer alleen totaal.

---

## 5. Top Organisaties

### Admin Route

- **Filter:** Filtert cancelled bookings **na** het ophalen van data
- **Code:**
  ```typescript
  const validBookingsByOrg = bookingsByOrg?.filter((b) => b.booking_status !== 'cancelled') || [];
  ```

### Organizer Route

- **Filter:** Filtert op `booking_status = 'confirmed'` in de SQL query zelf
- **Code:**
  ```sql
  WHERE b.organisation_id = p_org_id
    AND b.booking_status = 'confirmed'
  ```

**Verschil:** Zelfde status filter verschil als hierboven.

---

## 6. Timeline Data

### Admin Route

- **Filter:** Gebruikt `validBookings` (exclusief cancelled)
- **Groepering:** Per dag (JavaScript)
- **Code:**
  ```typescript
  validBookings.forEach((booking: any) => {
    const date = new Date(booking.created_at).toISOString().split('T')[0];
    // ...
  });
  ```

### Organizer Route (RPC Functie)

- **Filter:** `booking_status = 'confirmed'` in SQL
- **Groepering:** Per dag of week (afhankelijk van periode lengte)
- **Code:**
  ```sql
  WHERE b.organisation_id = p_org_id
    AND b.created_at >= p_start_date
    AND b.created_at <= p_end_date
    AND b.booking_status = 'confirmed'
  ```

**Verschil:** Zelfde status filter verschil + Organizer kan per week groeperen voor lange periodes.

---

## 7. Betalingsstatus

### Admin Route

- **Filter:** Gebruikt `validBookings` (exclusief cancelled)
- **Code:**
  ```typescript
  paid: validBookings.filter((b) => b.payment_status === 'paid').length;
  ```

### Organizer Route (RPC Functie)

- **Filter:** `booking_status = 'confirmed'` in SQL
- **Code:**
  ```sql
  WHERE organisation_id = p_org_id
    AND booking_status = 'confirmed'
  ```

**Verschil:** Zelfde status filter verschil.

---

## Conclusie: Belangrijkste Verschillen

### 1. **Status Filter (MEEST KRITIEK)**

- **Admin:** `booking_status !== 'cancelled'` → Telt `'pending'` + `'confirmed'`
- **Organizer:** `booking_status = 'confirmed'` → Telt **alleen** `'confirmed'`

**Impact:** Admin dashboard toont hogere cijfers omdat pending boekingen worden meegerekend.

### 2. **Scope**

- **Admin:** Alle organisaties (global)
- **Organizer:** Alleen eigen organisatie

**Impact:** Admin toont platform-brede cijfers, Organizer alleen eigen cijfers.

### 3. **Orphan Bookings**

- **Admin:** Mogelijk bookings zonder `organisation_id` worden meegerekend
- **Organizer:** Alleen bookings met gekoppelde organisatie

**Impact:** Admin kan "orphan" bookings meetellen.

---

## Aanbevolen Fixes

### Fix 1: Status Filter Consistentie

**Optie A (Aanbevolen):** Update Admin route om alleen `'confirmed'` boekingen te tellen (match Organizer)

```typescript
const validBookings = bookingsData?.filter((b) => b.booking_status === 'confirmed') || [];
```

**Optie B:** Update Organizer RPC om `'pending'` + `'confirmed'` te tellen (match Admin)

```sql
AND booking_status IN ('pending', 'confirmed')
```

**Aanbeveling:** Kies Optie A - alleen confirmed boekingen tellen, want:

- Pending boekingen zijn nog niet definitief
- Organizer logica is al geïmplementeerd en getest
- Consistentie met bestaande business logic

### Fix 2: Orphan Bookings Filter

**Update Admin route:**

```typescript
const { data: bookingsData, error: bookingsError } = await supabaseAdmin
  .from('bookings')
  .select('...')
  .not('organisation_id', 'is', null) // Filter orphan bookings
  .gte('created_at', startDate)
  .lte('created_at', endDate);
```

### Fix 3: Datum Filter Consistentie

Beide routes gebruiken al `.gte()` en `.lte()`, maar zorg dat de timezone handling consistent is.

---

## Implementatie Prioriteit

1. **HOOG:** Fix status filter (Optie A - alleen confirmed)
2. **MEDIUM:** Filter orphan bookings in Admin route
3. **LAAG:** Verifieer timezone handling (waarschijnlijk al correct)
