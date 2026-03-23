# Migraties per Fase - Overzicht

## 📊 Overzicht

### Fase 2.10.1 — Transaction Framework

**7 database migraties** (allemaal met prefix `20250225_`)

### Fase 2.10.2 — Real Price Calculation Engine

**0 database migraties** (alleen code wijzigingen)

### Fase 2.10.3 — Integratie Prijsberekening in booking-create

**0 database migraties** (alleen code wijzigingen)

### Fase 2.10.4 — Idempotency voor Stripe Webhooks

**1 database migratie** (met prefix `20250225_`)

---

## ✅ Fase 2.10.1 — Transaction Framework (7 migraties)

Deze migraties zijn **al uitgevoerd** (zoals je aangaf):

1. ✅ `20250225_add_bookings_version.sql`
   - Voegt `version` kolom toe aan `bookings` tabel

2. ✅ `20250225_create_booking_completion_tokens.sql`
   - Maakt `booking_completion_tokens` tabel aan

3. ✅ `20250225_rpc_create_booking_with_pilgrims.sql`
   - Maakt RPC functie `rpc_create_booking_with_pilgrims()`

4. ✅ `20250225_rpc_initiate_booking_checkout.sql`
   - Maakt RPC functie `rpc_initiate_booking_checkout()`

5. ✅ `20250225_rpc_process_checkout_session_completed.sql`
   - Maakt RPC functie `rpc_process_checkout_session_completed()`

6. ✅ `20250225_rpc_process_payment_failed.sql`
   - Maakt RPC functie `rpc_process_payment_failed()`

7. ✅ `20250225_rpc_complete_booking_with_pilgrims.sql`
   - Maakt RPC functie `rpc_complete_booking_with_pilgrims()`

---

## ✅ Fase 2.10.2 — Real Price Calculation Engine (0 migraties)

**Geen database migraties** — alleen code wijzigingen:

- `supabase/functions/_shared/booking/price.utils.ts`
- `supabase/functions/_shared/db/booking.queries.ts`
- `supabase/functions/_shared/booking/booking.schemas.ts`
- `supabase/functions/_shared/booking/booking.types.ts`
- `supabase/functions/booking-calculate/index.ts`

---

## ✅ Fase 2.10.3 — Integratie Prijsberekening (0 migraties)

**Geen database migraties** — alleen code wijzigingen:

- `supabase/functions/booking-create/index.ts`

---

## ⚠️ Fase 2.10.4 — Idempotency (1 migratie) — **NOG UIT TE VOEREN**

**1 database migratie** die je nog moet uitvoeren:

### `20250225_create_stripe_event_log.sql`

**Wat het doet:**

- Maakt `stripe_event_log` tabel aan
- Voor idempotency van Stripe webhooks
- Voorkomt dubbele verwerking van dezelfde webhook events

**Hoe uitvoeren:**

1. Open Supabase Dashboard → SQL Editor
2. Kopieer en plak de volledige inhoud van `migrations/20250225_create_stripe_event_log.sql`
3. Klik "Run"

**Validatie na uitvoering:**

```sql
-- Check of tabel bestaat
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name = 'stripe_event_log';

-- Check kolommen
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'stripe_event_log'
ORDER BY ordinal_position;
```

**Verwacht resultaat:**

- 1 row in eerste query (tabel bestaat)
- 5 kolommen in tweede query (id, booking_id, event_type, received_at, processed_at)

---

## 📝 Samenvatting

| Fase   | Database Migraties | Status                   |
| ------ | ------------------ | ------------------------ |
| 2.10.1 | 7 migraties        | ✅ Al uitgevoerd         |
| 2.10.2 | 0 migraties        | ✅ Geen migraties nodig  |
| 2.10.3 | 0 migraties        | ✅ Geen migraties nodig  |
| 2.10.4 | 1 migratie         | ⚠️ **Nog uit te voeren** |

---

## 🎯 Wat je nu moet doen

**Alleen deze 1 migratie uitvoeren:**

- `migrations/20250225_create_stripe_event_log.sql`

Dat is alles! 🎉
