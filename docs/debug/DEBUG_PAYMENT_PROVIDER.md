# Debug Guide: payment_provider niet opgeslagen

## Probleem

`payment_provider` wordt niet opgeslagen in de database bij het aanmaken van een boeking.

## Flow Overzicht

1. **Frontend** (`TabNavigation.tsx`)
   - ✅ Verstuurt `payment_provider: paymentProvider` in de payload

2. **Next.js API Route** (`/api/booking/create/route.ts`)
   - ✅ Haalt `payment_provider` uit de body
   - ✅ Geeft `p_payment_provider` door aan RPC functie

3. **RPC Functie** (`rpc_create_booking_with_pilgrims`)
   - ✅ Accepteert `p_payment_provider TEXT` parameter
   - ✅ Slaat `payment_provider` op in `bookings` tabel

4. **Database** (`bookings` tabel)
   - ✅ Heeft `payment_provider TEXT` kolom

## Debug Stappen

### Stap 1: Verifieer Database Kolom

```sql
-- Run: migrations/202502_debug_payment_provider.sql
-- Of direct:
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_name = 'bookings'
  AND column_name = 'payment_provider';
```

**Verwacht resultaat:** `payment_provider | text`

### Stap 2: Verifieer RPC Functie Signature

```sql
SELECT pg_get_function_arguments(oid) AS arguments
FROM pg_proc
WHERE proname = 'rpc_create_booking_with_pilgrims';
```

**Verwacht resultaat:** Moet `p_payment_provider TEXT` bevatten

### Stap 3: Test RPC Functie Direct

```sql
-- Test met dummy data (vervang UUIDs met echte waarden)
SELECT * FROM rpc_create_booking_with_pilgrims(
    'your-org-id'::UUID,
    'your-trip-id'::UUID,
    'TEST-CODE',
    '{"first_name": "Test", "last_name": "User", "email": "test@example.com", "gender": "man"}'::JSONB,
    '[{"quantity": 1, "room_type": "2-persoons", "room_type_label": "2-persoons"}]'::JSONB,
    1,
    'full',
    '{"total_amount": 1000, "rooms_amount": 1000, "extras_amount": 0}'::JSONB,
    NULL::JSONB,
    'ideal'::TEXT  -- <-- payment_provider parameter
);
```

### Stap 4: Check Console Logs

Bij het aanmaken van een boeking, check de Next.js console logs:

```
[booking/create] Calling RPC with params: {
  ...
  p_payment_provider: 'ideal'  // <-- Moet de waarde tonen
}
```

### Stap 5: Verifieer Database Record

```sql
SELECT
    id,
    booking_number,
    payment_method,
    payment_provider,  -- <-- Moet gevuld zijn
    created_at
FROM bookings
ORDER BY created_at DESC
LIMIT 1;
```

## Mogelijke Oorzaken

### 1. Migratie niet uitgevoerd

**Oplossing:** Run beide migraties:

- `migrations/202502_add_payment_provider_to_bookings.sql`
- `migrations/202502_add_payment_provider_to_rpc.sql`

### 2. RPC Functie heeft oude signature

**Oplossing:** Drop en recreate de functie:

```sql
DROP FUNCTION IF EXISTS public.rpc_create_booking_with_pilgrims(...) CASCADE;
-- Run: migrations/202502_add_payment_provider_to_rpc.sql
```

### 3. Frontend verstuurt payment_provider niet

**Check:** Open browser DevTools → Network → Zoek `/api/booking/create` → Check Request Payload

### 4. RPC Functie INSERT statement mist payment_provider

**Check:** Open `migrations/202502_add_payment_provider_to_rpc.sql` → Zoek `INSERT INTO public.bookings` → Moet `payment_provider` bevatten

## Quick Fix Commands

```bash
# 1. Run database migrations
# In Supabase SQL Editor, run:
# - migrations/202502_add_payment_provider_to_bookings.sql
# - migrations/202502_add_payment_provider_to_rpc.sql

# 2. Verify column exists
psql -h your-db-host -U postgres -d postgres -c "
SELECT column_name FROM information_schema.columns
WHERE table_name = 'bookings' AND column_name = 'payment_provider';
"

# 3. Test booking creation
# Maak een test boeking via de frontend en check de database
```

## Test Checklist

- [ ] Database kolom `payment_provider` bestaat
- [ ] RPC functie accepteert `p_payment_provider` parameter
- [ ] RPC functie INSERT statement bevat `payment_provider`
- [ ] Frontend verstuurt `payment_provider` in payload
- [ ] Next.js API route haalt `payment_provider` uit body
- [ ] Next.js API route geeft `p_payment_provider` door aan RPC
- [ ] Console logs tonen `p_payment_provider` waarde
- [ ] Database record heeft `payment_provider` waarde
