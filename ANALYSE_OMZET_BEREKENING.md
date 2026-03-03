# Analyse: Omzet Berekening Verschil tussen Admin en Organizer

## Probleem

De aantallen boekingen zijn nu gelijk (beide filteren op `confirmed`), maar de **Totale Omzet** verschilt nog steeds tussen Admin en Organizer dashboards.

---

## 1. Data Bron Analyse

### Admin Route (`app/api/admin/statistieken/route.ts`)

**Huidige implementatie:**

```typescript
const totalRevenue = validBookings.reduce((sum, b) => sum + (Number(b.total_amount) || 0), 0);
const roomsRevenue = validBookings.reduce((sum, b) => sum + (Number(b.rooms_amount) || 0), 0);
const extrasRevenue = validBookings.reduce((sum, b) => sum + (Number(b.extras_amount) || 0), 0);
```

**Problemen:**

1. **JavaScript Floating Point Arithmetic:** `Number()` conversie en optelling in JavaScript kan floating point errors veroorzaken
2. **Client-side berekening:** Alle data wordt opgehaald en in JavaScript opgeteld
3. **Geen database aggregatie:** De database doet het rekenwerk niet

### Organizer Route (RPC Functie)

**Implementatie:**

```sql
SELECT COALESCE(SUM(total_amount), 0)
INTO v_total_revenue
FROM public.bookings
WHERE organisation_id = p_org_id
  AND booking_status = 'confirmed'
  AND created_at >= p_start_date
  AND created_at <= p_end_date;
```

**Voordelen:**

1. **Database aggregatie:** PostgreSQL `SUM()` is precies voor DECIMAL/NUMERIC types
2. **Geen floating point errors:** Database handelt precisie af
3. **Efficiënter:** Geen data transfer voor alle records, alleen het resultaat

---

## 2. Floating Point Errors (JS vs SQL)

### JavaScript Probleem

- JavaScript gebruikt IEEE 754 floating point (64-bit)
- Bij grote optelsommen kunnen afrondingsfouten optreden
- `Number()` conversie kan precisie verliezen

**Voorbeeld:**

```javascript
0.1 + 0.2 === 0.3; // false in JavaScript!
// Result: 0.30000000000000004
```

### PostgreSQL Voordeel

- PostgreSQL `NUMERIC`/`DECIMAL` types zijn exact
- `SUM()` aggregatie behoudt precisie
- Geen floating point errors

**Conclusie:** Database aggregatie is betrouwbaarder voor financiële berekeningen.

---

## 3. Data Integriteit Check

**SQL Query:** Zie `check_booking_amount_integrity.sql`

**Mogelijke problemen:**

1. **total_amount !== (rooms_amount + extras_amount)**
   - Kan voorkomen door afrondingen
   - Kan voorkomen door handmatige correcties
   - Kan voorkomen door andere business logic

2. **NULL waarden**
   - Als `total_amount` NULL is, wordt het `0` in JavaScript
   - Als `rooms_amount` of `extras_amount` NULL is, wordt het `0` in JavaScript
   - Maar in SQL `SUM()` worden NULL waarden genegeerd (niet opgeteld)

3. **Precisie verschil**
   - JavaScript: `Number('123.45')` → `123.45` (floating point)
   - PostgreSQL: `NUMERIC(10,2)` → exact `123.45`

---

## 4. Aanbevolen Oplossing

### Optie A: Database Aggregatie (Aanbevolen)

Gebruik Supabase aggregatie functies of een RPC call:

```typescript
// Optie 1: Supabase aggregatie (als ondersteund)
const { data: revenueData, error } = await supabaseAdmin
  .from('bookings')
  .select('total_amount, rooms_amount, extras_amount')
  .eq('booking_status', 'confirmed')
  .not('organisation_id', 'is', null)
  .gte('created_at', startDate)
  .lte('created_at', endDate);
// .sum('total_amount') // Als Supabase dit ondersteunt
```

**Probleem:** Supabase client ondersteunt geen `.sum()` aggregatie direct.

### Optie B: RPC Functie (Zoals Organizer)

Maak een RPC functie `rpc_get_admin_stats` die de aggregaties in SQL doet.

**Voordeel:** Exact dezelfde logica als Organizer route.

### Optie C: Verbeterde JavaScript Berekening

Gebruik `BigDecimal`-achtige logica of vermenigvuldig met 100 (centen):

```typescript
// Converteer naar centen (integers) voor precisie
const totalRevenueCents = validBookings.reduce((sum, b) => {
  const amount = Number(b.total_amount) || 0;
  return sum + Math.round(amount * 100); // Converteer naar centen
}, 0);
const totalRevenue = totalRevenueCents / 100; // Terug naar euros
```

**Nadeel:** Nog steeds client-side, minder efficiënt.

---

## 5. Aanbevolen Implementatie

**Beste oplossing:** Gebruik Supabase RPC functie of directe SQL aggregatie via `.rpc()`.

**Alternatief:** Als we JavaScript moeten gebruiken, gebruik dan een precisie-bewuste optelling.

---

## 6. Specifieke Code Fix

### Optie 1: Database Aggregatie via RPC (Aanbevolen)

Maak een RPC functie `rpc_get_admin_stats` die exact dezelfde SQL logica gebruikt als `rpc_get_organizer_stats`, maar dan zonder `organisation_id` filter.

**Voordeel:** Exact dezelfde berekening als Organizer, geen floating point errors.

### Optie 2: Directe SQL Aggregatie Queries

Gebruik aparte queries voor elke aggregatie:

```typescript
// Query 1: Total revenue
const { data: revenueResult, error: revenueError } = await supabaseAdmin.rpc('sum_total_revenue', {
  p_start_date: startDate,
  p_end_date: endDate,
});
```

**Nadeel:** Vereist nieuwe RPC functies of directe SQL.

### Optie 3: Verbeterde JavaScript Berekening (Tijdelijke Fix)

Gebruik precisie-bewuste optelling met centen:

```typescript
// Helper functie voor precisie-bewuste optelling
function sumAmounts(
  bookings: any[],
  field: 'total_amount' | 'rooms_amount' | 'extras_amount',
): number {
  // Converteer naar centen (integers) voor precisie
  const totalCents = bookings.reduce((sum, b) => {
    const amount = Number(b[field]) || 0;
    // Rond af naar 2 decimalen, dan naar centen
    const cents = Math.round(amount * 100);
    return sum + cents;
  }, 0);
  // Terug naar euros
  return totalCents / 100;
}

const totalRevenue = sumAmounts(validBookings, 'total_amount');
const roomsRevenue = sumAmounts(validBookings, 'rooms_amount');
const extrasRevenue = sumAmounts(validBookings, 'extras_amount');
```

**Nadeel:** Nog steeds client-side, kan kleine afwijkingen hebben.

### Optie 4: Gebruik total_amount Expliciet (Huidige Fix)

Zorg dat we altijd `total_amount` gebruiken, niet `rooms_amount + extras_amount`:

```typescript
// FIX: Gebruik expliciet total_amount (niet rooms + extras)
const totalRevenue = validBookings.reduce((sum, b) => {
  const amount = Number(b.total_amount) || 0;
  // Rond af naar 2 decimalen om floating point errors te minimaliseren
  return sum + Math.round(amount * 100) / 100;
}, 0);
```

**Nadeel:** Kan nog steeds kleine afwijkingen hebben door JavaScript floating point.

---

## 7. Aanbeveling

**Beste oplossing:** Optie 1 - Maak een RPC functie `rpc_get_admin_stats` die:

- Exact dezelfde SQL logica gebruikt als `rpc_get_organizer_stats`
- Maar zonder `organisation_id` filter (global scope)
- Gebruikt `SUM(total_amount)` in SQL (geen JavaScript berekening)

**Tijdelijke fix:** Optie 4 - Gebruik expliciet `total_amount` met afronding naar 2 decimalen.

---

## 8. SQL Query voor Data Integriteit

Zie `check_booking_amount_integrity.sql` voor:

- Check op `total_amount !== (rooms_amount + extras_amount)`
- Check op NULL waarden
- Check op negatieve waarden
- Vergelijking per organisatie

**Gebruik:** Run deze query in je database editor om te controleren of er data integriteit problemen zijn.

---

## 9. Voorstel: RPC Functie voor Admin Stats (Langetermijn Oplossing)

Voor de beste precisie en consistentie, maak een RPC functie `rpc_get_admin_stats`:

```sql
CREATE OR REPLACE FUNCTION public.rpc_get_admin_stats(
    p_start_date TIMESTAMPTZ,
    p_end_date TIMESTAMPTZ
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_total_revenue NUMERIC;
    v_rooms_revenue NUMERIC;
    v_extras_revenue NUMERIC;
    v_total_bookings INTEGER;
BEGIN
    -- Total revenue (exact zoals Organizer route)
    SELECT COALESCE(SUM(total_amount), 0)
    INTO v_total_revenue
    FROM public.bookings
    WHERE booking_status = 'confirmed'
      AND organisation_id IS NOT NULL
      AND created_at >= p_start_date
      AND created_at <= p_end_date;

    -- Rooms revenue
    SELECT COALESCE(SUM(rooms_amount), 0)
    INTO v_rooms_revenue
    FROM public.bookings
    WHERE booking_status = 'confirmed'
      AND organisation_id IS NOT NULL
      AND created_at >= p_start_date
      AND created_at <= p_end_date;

    -- Extras revenue
    SELECT COALESCE(SUM(extras_amount), 0)
    INTO v_extras_revenue
    FROM public.bookings
    WHERE booking_status = 'confirmed'
      AND organisation_id IS NOT NULL
      AND created_at >= p_start_date
      AND created_at <= p_end_date;

    -- Total bookings
    SELECT COUNT(*)
    INTO v_total_bookings
    FROM public.bookings
    WHERE booking_status = 'confirmed'
      AND organisation_id IS NOT NULL
      AND created_at >= p_start_date
      AND created_at <= p_end_date;

    RETURN jsonb_build_object(
        'total_revenue', v_total_revenue,
        'rooms_revenue', v_rooms_revenue,
        'extras_revenue', v_extras_revenue,
        'total_bookings', v_total_bookings
    );
END;
$$;
```

**Voordeel:** Exact dezelfde SQL logica als Organizer route, geen JavaScript floating point errors.
