# Supabase Migratie Instructies

**Datum:** 2025-02-25  
**Fases:** 2.10.1 (Transaction Framework) + 2.10.4 (Idempotency)

---

## 📋 Overzicht Migraties

Er zijn **8 nieuwe SQL migraties** die uitgevoerd moeten worden in Supabase.

**⚠️ BELANGRIJK:** Voer deze migraties uit in de exacte volgorde zoals hieronder beschreven.

---

## 🗄️ Database Migraties (SQL)

### Volgorde van Uitvoering

#### 1. `20250225_add_bookings_version.sql`

**Doel:** Voegt `version` kolom toe aan `bookings` tabel voor optimistic locking.

**Wat het doet:**

- Voegt `version INTEGER NOT NULL DEFAULT 1` toe
- Maakt index `idx_bookings_id_version`
- Voegt comment toe

**Hoe uitvoeren:**

```sql
-- Kopieer en plak de volledige inhoud van het bestand in Supabase SQL Editor
-- Of gebruik Supabase CLI: supabase db push
```

---

#### 2. `20250225_create_booking_completion_tokens.sql`

**Doel:** Maakt `booking_completion_tokens` tabel aan (ontbrak maar werd al gebruikt).

**Wat het doet:**

- Maakt tabel met `id`, `booking_id`, `token`, `expires_at`, `used_at`
- Maakt 4 indexes
- Schakelt RLS uit (service_role gebruikt)

**Hoe uitvoeren:**

```sql
-- Kopieer en plak de volledige inhoud van het bestand in Supabase SQL Editor
```

---

#### 3. `20250225_rpc_create_booking_with_pilgrims.sql`

**Doel:** Maakt RPC functie voor atomische booking creation.

**Wat het doet:**

- Maakt `rpc_create_booking_with_pilgrims()` functie
- Atomische booking number generatie
- Bulk insert van booking_pilgrims
- Alles in één transactie

**Hoe uitvoeren:**

```sql
-- Kopieer en plak de volledige inhoud van het bestand in Supabase SQL Editor
```

---

#### 4. `20250225_rpc_initiate_booking_checkout.sql`

**Doel:** Maakt RPC functie voor atomische checkout initiation.

**Wat het doet:**

- Maakt `rpc_initiate_booking_checkout()` functie
- Lock booking row
- Optimistic locking (version check)
- Insert payment + token in één transactie

**Hoe uitvoeren:**

```sql
-- Kopieer en plak de volledige inhoud van het bestand in Supabase SQL Editor
```

---

#### 5. `20250225_rpc_process_checkout_session_completed.sql`

**Doel:** Maakt RPC functie voor atomische webhook processing.

**Wat het doet:**

- Maakt `rpc_process_checkout_session_completed()` functie
- Idempotency check (als al "paid", skip)
- Update payment + booking statuses
- Create completion token (als niet bestaat)

**Hoe uitvoeren:**

```sql
-- Kopieer en plak de volledige inhoud van het bestand in Supabase SQL Editor
```

---

#### 6. `20250225_rpc_process_payment_failed.sql`

**Doel:** Maakt RPC functie voor atomische payment failure handling.

**Wat het doet:**

- Maakt `rpc_process_payment_failed()` functie
- Update payment status naar "failed"
- Update booking payment_status naar "failed"

**Hoe uitvoeren:**

```sql
-- Kopieer en plak de volledige inhoud van het bestand in Supabase SQL Editor
```

---

#### 7. `20250225_rpc_complete_booking_with_pilgrims.sql`

**Doel:** Maakt RPC functie voor atomische booking completion.

**Wat het doet:**

- Maakt `rpc_complete_booking_with_pilgrims()` functie
- Token validatie + lock
- Loop per pilgrim: INSERT/UPDATE pilgrims, booking_pilgrims, trip_pilgrims
- Alles in één transactie

**Hoe uitvoeren:**

```sql
-- Kopieer en plak de volledige inhoud van het bestand in Supabase SQL Editor
```

---

#### 8. `20250225_create_stripe_event_log.sql` ⭐ **NIEUW (Fase 2.10.4)**

**Doel:** Maakt `stripe_event_log` tabel voor webhook idempotency.

**Wat het doet:**

- Maakt tabel met `id` (PRIMARY KEY), `booking_id`, `event_type`, `received_at`, `processed_at`
- Maakt 3 indexes
- Schakelt RLS uit (service_role gebruikt)

**Hoe uitvoeren:**

```sql
-- Kopieer en plak de volledige inhoud van het bestand in Supabase SQL Editor
```

---

## ✅ Validatie Queries

Na het uitvoeren van alle migraties, voer deze queries uit om te valideren:

### 1. Check bookings.version kolom

```sql
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'bookings'
  AND column_name = 'version';
```

**Verwacht:** 1 row met `data_type = 'integer'`, `is_nullable = 'NO'`

---

### 2. Check booking_completion_tokens tabel

```sql
SELECT table_name, column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'booking_completion_tokens'
ORDER BY ordinal_position;
```

**Verwacht:** 6 kolommen (id, booking_id, token, expires_at, used_at, created_at)

---

### 3. Check stripe_event_log tabel

```sql
SELECT table_name, column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'stripe_event_log'
ORDER BY ordinal_position;
```

**Verwacht:** 5 kolommen (id, booking_id, event_type, received_at, processed_at)

---

### 4. Check RPC functies

```sql
SELECT routine_name, routine_type
FROM information_schema.routines
WHERE routine_schema = 'public'
  AND routine_name IN (
    'rpc_create_booking_with_pilgrims',
    'rpc_initiate_booking_checkout',
    'rpc_process_checkout_session_completed',
    'rpc_process_payment_failed',
    'rpc_complete_booking_with_pilgrims'
  )
ORDER BY routine_name;
```

**Verwacht:** 5 rows (alle functies moeten bestaan)

---

### 5. Check indexes

```sql
SELECT indexname, tablename
FROM pg_indexes
WHERE schemaname = 'public'
  AND (
    indexname LIKE '%bookings%version%' OR
    indexname LIKE '%booking_completion_tokens%' OR
    indexname LIKE '%stripe_event_log%'
  )
ORDER BY tablename, indexname;
```

**Verwacht:** Meerdere indexes (minimaal 1 voor bookings.version, 4 voor booking_completion_tokens, 3 voor stripe_event_log)

---

## 🚀 Supabase CLI (Alternatief)

Als je Supabase CLI gebruikt, kun je alle migraties in één keer uitvoeren:

```bash
# Navigeer naar project root
cd /Users/anassazzouz/rihlaah-mvp

# Push alle migraties naar Supabase
supabase db push

# Of specifieke migraties
supabase migration up
```

---

## ⚠️ Belangrijke Opmerkingen

### 1. Volgorde is Kritiek

- Migratie 1 (bookings.version) moet vóór RPC functies die version gebruiken
- Migratie 2 (booking_completion_tokens) moet vóór RPC functies die deze tabel gebruiken
- Migratie 8 (stripe_event_log) kan op elk moment, maar moet vóór webhook-stripe deployment

### 2. Backward Compatibility

- Oude bookings records krijgen automatisch `version = 1` (DEFAULT)
- Helper functions hebben fallbacks voor missing version

### 3. RLS Policies

- `booking_completion_tokens` heeft RLS uitgeschakeld (service_role gebruikt)
- `stripe_event_log` heeft RLS uitgeschakeld (service_role gebruikt)
- Dit is correct voor webhook flows

### 4. Testing na Migraties

- Test RPC functies handmatig met test queries
- Test Edge Functions met test HTTP requests
- Valideer idempotency met duplicate webhook calls

---

## 📝 Checklist

- [ ] Migratie 1 uitgevoerd: `20250225_add_bookings_version.sql`
- [ ] Migratie 2 uitgevoerd: `20250225_create_booking_completion_tokens.sql`
- [ ] Migratie 3 uitgevoerd: `20250225_rpc_create_booking_with_pilgrims.sql`
- [ ] Migratie 4 uitgevoerd: `20250225_rpc_initiate_booking_checkout.sql`
- [ ] Migratie 5 uitgevoerd: `20250225_rpc_process_checkout_session_completed.sql`
- [ ] Migratie 6 uitgevoerd: `20250225_rpc_process_payment_failed.sql`
- [ ] Migratie 7 uitgevoerd: `20250225_rpc_complete_booking_with_pilgrims.sql`
- [ ] Migratie 8 uitgevoerd: `20250225_create_stripe_event_log.sql`
- [ ] Validatie queries uitgevoerd (alle checks passen)
- [ ] Edge Functions gedeployed (indien nodig)

---

## 🔍 Troubleshooting

### Error: "column version does not exist"

**Oplossing:** Migratie 1 niet uitgevoerd. Voer eerst `20250225_add_bookings_version.sql` uit.

### Error: "relation booking_completion_tokens does not exist"

**Oplossing:** Migratie 2 niet uitgevoerd. Voer eerst `20250225_create_booking_completion_tokens.sql` uit.

### Error: "function rpc_create_booking_with_pilgrims does not exist"

**Oplossing:** Migratie 3 niet uitgevoerd. Voer eerst `20250225_rpc_create_booking_with_pilgrims.sql` uit.

### Error: "relation stripe_event_log does not exist"

**Oplossing:** Migratie 8 niet uitgevoerd. Voer eerst `20250225_create_stripe_event_log.sql` uit.

### Error: "duplicate key value violates unique constraint"

**Oplossing:** Migratie al uitgevoerd. Check of tabel/functie al bestaat. Gebruik `CREATE OR REPLACE` statements zijn veilig om opnieuw uit te voeren.

---

**Einde SUPABASE_MIGRATIE_INSTRUCTIES**
