# ANALYSE-C: Risico's & Fix-Plan (Hardening)

**Datum:** 2025-02-24  
**Module:** Rihlaah Booking Module  
**Fase:** 2.9 - End-to-End Validatie & Hardening, Stap C

---

## 📌 Sectie 1 — BEVESTIGING

### 1.1 Begrip van Flows

Ik begrijp alle 6 flows volledig:

1. **FLOW 1 (Public Config):** Publieke boekingspagina configuratie ophalen via slugs
2. **FLOW 2 (Calculate):** Server-side prijsberekening (NIET GEÏMPLEMENTEERD)
3. **FLOW 3 (Create):** Boeking aanmaken met booking_number generatie
4. **FLOW 4 (Checkout):** Stripe Checkout Session aanmaken + completion token
5. **FLOW 5 (Webhook):** Stripe webhook events verwerken (completed, failed)
6. **FLOW 6 (Complete):** After-booking flow: pilgrims data invullen + trip_pilgrims aanmaken

### 1.2 Begrip van Risico's

**Kritieke Risico's:**

- ❌ Geen database transacties → partial state bij failures
- ❌ `booking_completion_tokens` tabel ontbreekt → runtime errors
- ❌ Geen idempotency → dubbele verwerking (webhooks, complete)
- ❌ `booking-calculate` niet geïmplementeerd → prijzen zijn 0 in create
- ❌ Geen optimistic locking → race conditions

**Hoge Risico's:**

- ⚠️ Geen cross-field validaties → inconsistenties
- ⚠️ Geen uniform validation model → verschillende logica per flow
- ⚠️ Geen database constraints → invalid data mogelijk
- ⚠️ Geen retry mechanisme → failed operations blijven failed

**Middel Risico's:**

- ⚠️ Geen caching → performance issues
- ⚠️ Geen rate limiting → brute force mogelijk
- ⚠️ Geen UNIQUE constraints op slugs → onvoorspelbare matches

### 1.3 Systeem Model

**Data Flow:**

```
Public Config → Calculate → Create → Checkout → Webhook → Complete
```

**State Transitions:**

- `booking_status`: `pending` → `confirmed` → `cancelled`
- `payment_status`: `unpaid` → `awaiting_payment` → `paid` / `failed` / `deposit_paid`

**Critical Paths:**

- Booking creation (multi-table inserts)
- Checkout (Stripe integration + token generation)
- Webhook processing (idempotency required)
- Complete flow (multi-table updates, no rollback)

---

## 📌 Sectie 2 — RISICO OVERZICHT

### 2.1 CRITICAL Risico's

#### RISICO #1: Geen Database Transacties

**Waarom kritiek:**

- Multi-table operations kunnen partial state achterlaten
- Bij failure blijven orphan records staan
- Data inconsistentie tussen gerelateerde tabellen

**Impact:**

- ❌ Booking zonder pilgrims
- ❌ Payment zonder booking update
- ❌ Pilgrims zonder trip_pilgrims
- ❌ Token zonder booking

**Urgentie:** 🔴 **CRITICAL** - Moet direct gefixt worden

**Betrokken Flows:**

- `booking-create` (booking + booking_pilgrims)
- `booking-checkout` (payment + token + booking update)
- `webhook-stripe` (payment + booking updates)
- `booking-complete` (pilgrims + booking_pilgrims + trip_pilgrims + booking)

---

#### RISICO #2: booking_completion_tokens Tabel Ontbreekt

**Waarom kritiek:**

- Code probeert INSERT/SELECT op niet-bestaande tabel
- Runtime errors bij checkout, webhook, complete flows
- Geen token validatie mogelijk

**Impact:**

- ❌ Checkout flow crasht
- ❌ Webhook flow crasht
- ❌ Complete flow crasht
- ❌ Geen after-booking flow mogelijk

**Urgentie:** 🔴 **CRITICAL** - Blokkeert 3 flows volledig

**Betrokken Flows:**

- `booking-checkout` (token INSERT)
- `webhook-stripe` (token SELECT/INSERT)
- `booking-complete` (token SELECT/UPDATE)

---

#### RISICO #3: Geen Idempotency

**Waarom kritiek:**

- Stripe webhooks kunnen meerdere keren worden afgevuurd
- Gebruikers kunnen complete flow meerdere keren aanroepen
- Checkout kan meerdere keren worden gestart

**Impact:**

- ❌ Dubbele betalingen
- ❌ Dubbele pilgrims records
- ❌ Dubbele trip_pilgrims entries
- ❌ Inconsistente booking status

**Urgentie:** 🔴 **CRITICAL** - Kan leiden tot data corruptie

**Betrokken Flows:**

- `webhook-stripe` (checkout.session.completed)
- `booking-complete` (token usage)
- `booking-checkout` (optional, maar aangeraden)

---

#### RISICO #4: booking-calculate Niet Geïmplementeerd

**Waarom kritiek:**

- Prijzen worden niet berekend in create flow
- Geen server-side price validation
- Client kan verkeerde prijzen sturen

**Impact:**

- ❌ Prijzen zijn 0 in bookings tabel
- ❌ Geen validatie dat client prijzen correct zijn
- ❌ Mogelijkheid tot price manipulation

**Urgentie:** 🔴 **CRITICAL** - Blokkeert correcte prijsafhandeling

**Betrokken Flows:**

- `booking-create` (prijzen zijn 0)
- `booking-checkout` (herberekent, maar create heeft al 0 opgeslagen)

---

### 2.2 HIGH Risico's

#### RISICO #5: Geen Optimistic Locking

**Waarom hoog:**

- Race conditions bij status updates
- Dubbele checkout sessions mogelijk
- Token kan meerdere keren gebruikt worden

**Impact:**

- ⚠️ Dubbele checkout sessions
- ⚠️ Token race condition
- ⚠️ Status update conflicts

**Urgentie:** 🟠 **HIGH** - Kan leiden tot inconsistenties

**Betrokken Flows:**

- `booking-checkout` (status check → update)
- `booking-complete` (token check → update)
- `webhook-stripe` (status updates)

---

#### RISICO #6: Geen Cross-Field Validaties

**Waarom hoog:**

- `pilgrims_count` vs `room_selection` quantities
- `booking_status` vs `payment_status` consistency
- `room_type_booked` vs `room_selection` consistency

**Impact:**

- ⚠️ Inconsistente data tussen velden
- ⚠️ Booking met verkeerd aantal pilgrims
- ⚠️ Room type mismatch

**Urgentie:** 🟠 **HIGH** - Data integriteit risico

**Betrokken Flows:**

- `booking-create` (pilgrims_count validatie)
- `booking-complete` (room_type_booked validatie)
- `booking-checkout` (flags vs booking status)

---

#### RISICO #7: Geen Database Constraints

**Waarom hoog:**

- Invalid enum values kunnen worden opgeslagen
- Negatieve bedragen mogelijk
- Null values waar niet toegestaan

**Impact:**

- ⚠️ Invalid booking_status values
- ⚠️ Negatieve prijzen
- ⚠️ Data corruptie

**Urgentie:** 🟠 **HIGH** - Data integriteit risico

**Betrokken Tabellen:**

- `bookings` (status, payment_status, amounts)
- `booking_payments` (amount, payment_type)
- `trip_booking_settings` (deposit_percentage)

---

#### RISICO #8: Geen Uniform Validation Model

**Waarom hoog:**

- Elke flow heeft eigen validatie logica
- Inconsistente error messages
- Moeilijk te onderhouden

**Impact:**

- ⚠️ Inconsistente validatie tussen flows
- ⚠️ Moeilijk te debuggen
- ⚠️ Maintenance overhead

**Urgentie:** 🟠 **HIGH** - Code kwaliteit risico

**Betrokken Flows:**

- Alle flows gebruiken verschillende validatie

---

### 2.3 MEDIUM Risico's

#### RISICO #9: Geen Caching

**Waarom medium:**

- Public config wordt elke request opnieuw opgehaald
- Settings queries worden herhaald
- Performance impact bij hoge load

**Impact:**

- ⚠️ Trage response times
- ⚠️ Hoge database load
- ⚠️ Kosten verhoging

**Urgentie:** 🟡 **MEDIUM** - Performance optimalisatie

**Betrokken Flows:**

- `booking-public-config` (settings queries)
- `booking-checkout` (settings queries)

---

#### RISICO #10: Geen Rate Limiting

**Waarom medium:**

- Brute force mogelijk op public endpoints
- DDoS risico
- Resource exhaustion

**Impact:**

- ⚠️ Service degradation
- ⚠️ Security risico
- ⚠️ Kosten verhoging

**Urgentie:** 🟡 **MEDIUM** - Security optimalisatie

**Betrokken Flows:**

- `booking-public-config` (public endpoint)
- `booking-calculate` (public endpoint)

---

#### RISICO #11: Geen Retry Mechanisme

**Waarom medium:**

- Failed operations blijven failed
- Geen automatische recovery
- Manual intervention vereist

**Impact:**

- ⚠️ Failed bookings blijven failed
- ⚠️ Manual cleanup vereist
- ⚠️ Gebruikerservaring

**Urgentie:** 🟡 **MEDIUM** - Reliability optimalisatie

**Betrokken Flows:**

- `webhook-stripe` (Stripe API calls)
- `booking-checkout` (Stripe API calls)

---

### 2.4 LOW Risico's

#### RISICO #12: Geen UNIQUE Constraints op Slugs

**Waarom laag:**

- Kan meerdere matches geven
- Onvoorspelbaar gedrag
- Maar wordt afgehandeld met `.maybeSingle()`

**Impact:**

- ⚠️ Onvoorspelbare matches
- ⚠️ Maar niet kritiek (wordt afgehandeld)

**Urgentie:** 🟢 **LOW** - Nice to have

**Betrokken Flows:**

- `booking-public-config` (slug resolution)

---

## 📌 Sectie 3 — FIX-PLAN (GENUMMERD)

### FIX #1 (CRITICAL) — booking_completion_tokens Tabel Aanmaken

**Prioriteit:** 🔴 **CRITICAL**

**Beschrijving:**
Maak de ontbrekende `booking_completion_tokens` tabel aan met correcte constraints en indexes.

**Bestanden:**

- `migrations/202502_booking_completion_tokens.sql` (nieuw)

**Database Wijzigingen:**

```sql
CREATE TABLE IF NOT EXISTS public.booking_completion_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
    token TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE INDEX idx_booking_completion_tokens_token ON public.booking_completion_tokens(token);
CREATE INDEX idx_booking_completion_tokens_booking_id ON public.booking_completion_tokens(booking_id);
CREATE INDEX idx_booking_completion_tokens_expires_at ON public.booking_completion_tokens(expires_at);
CREATE INDEX idx_booking_completion_tokens_used_at ON public.booking_completion_tokens(used_at) WHERE used_at IS NULL;
```

**RLS Policies:**

- SELECT: service_role only
- INSERT: service_role only
- UPDATE: service_role only
- DELETE: service_role only

**Testen:**

- ✅ Tabel bestaat
- ✅ UNIQUE constraint op token
- ✅ Indexes bestaan
- ✅ RLS policies correct
- ✅ Foreign key constraint werkt

**Betrokken Flows:**

- `booking-checkout` (token INSERT)
- `webhook-stripe` (token SELECT/INSERT)
- `booking-complete` (token SELECT/UPDATE)

---

### FIX #2 (CRITICAL) — Transaction Wrapper Utility

**Prioriteit:** 🔴 **CRITICAL**

**Beschrijving:**
Maak een transaction wrapper utility voor Supabase Edge Functions die transacties ondersteunt.

**Bestanden:**

- `supabase/functions/_shared/db/transaction.utils.ts` (nieuw)

**Implementatie:**

```typescript
export async function withTransaction<T>(
  supabase: SupabaseClient,
  callback: (client: SupabaseClient) => Promise<T>,
): Promise<T> {
  // Supabase ondersteunt geen native transactions in Edge Functions
  // We moeten een workaround gebruiken:
  // 1. Gebruik RPC functie die transactie uitvoert
  // 2. Of gebruik optimistic locking met version column
  // 3. Of gebruik PostgreSQL stored procedure
  // Voor nu: implementeer via RPC functie
  // TODO: Implementeer transaction wrapper
}
```

**Alternatief (PostgreSQL Stored Procedure):**
Maak stored procedures voor complexe multi-table operations.

**Testen:**

- ✅ Transaction rollback bij error
- ✅ Transaction commit bij success
- ✅ Partial state wordt voorkomen

**Betrokken Flows:**

- `booking-create` (booking + booking_pilgrims)
- `booking-checkout` (payment + token + booking)
- `webhook-stripe` (payment + booking updates)
- `booking-complete` (pilgrims + booking_pilgrims + trip_pilgrims)

---

### FIX #3 (CRITICAL) — Idempotency Layer voor Webhooks

**Prioriteit:** 🔴 **CRITICAL**

**Beschrijving:**
Implementeer idempotency checks voor Stripe webhook events om dubbele verwerking te voorkomen.

**Bestanden:**

- `supabase/functions/_shared/db/idempotency.utils.ts` (nieuw)
- `supabase/functions/webhook-stripe/index.ts` (aanpassen)

**Strategie:**

1. Gebruik `stripe_event_id` als idempotency key
2. Check of event al verwerkt is
3. Store event ID na verwerking

**Database Wijzigingen:**

```sql
CREATE TABLE IF NOT EXISTS public.stripe_webhook_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stripe_event_id TEXT NOT NULL UNIQUE,
    event_type TEXT NOT NULL,
    booking_id UUID REFERENCES public.bookings(id),
    processed_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE INDEX idx_stripe_webhook_events_stripe_event_id ON public.stripe_webhook_events(stripe_event_id);
CREATE INDEX idx_stripe_webhook_events_booking_id ON public.stripe_webhook_events(booking_id);
```

**Implementatie:**

```typescript
export async function isEventProcessed(
  supabase: SupabaseClient,
  stripeEventId: string,
): Promise<boolean> {
  const { data } = await supabase
    .from('stripe_webhook_events')
    .select('id')
    .eq('stripe_event_id', stripeEventId)
    .maybeSingle();

  return !!data;
}

export async function markEventProcessed(
  supabase: SupabaseClient,
  stripeEventId: string,
  eventType: string,
  bookingId?: string,
): Promise<void> {
  await supabase.from('stripe_webhook_events').insert({
    stripe_event_id: stripeEventId,
    event_type: eventType,
    booking_id: bookingId,
  });
}
```

**Testen:**

- ✅ Dubbele webhook wordt genegeerd
- ✅ Event ID wordt opgeslagen
- ✅ Idempotency check werkt correct

**Betrokken Flows:**

- `webhook-stripe` (alle event types)

---

### FIX #4 (CRITICAL) — booking-calculate Volledig Implementeren

**Prioriteit:** 🔴 **CRITICAL**

**Beschrijving:**
Implementeer volledige prijsberekening logica in `booking-calculate` endpoint.

**Bestanden:**

- `supabase/functions/booking-calculate/index.ts` (aanpassen)

**Functionaliteit:**

1. Valideer trip en organisation
2. Haal room prices op uit database
3. Haal extras config op
4. Bereken prijzen via `calculatePrice()`
5. Valideer deposit settings
6. Return price calculation result

**Implementatie Stappen:**

1. Trip/Organisation verificatie
2. Settings ophalen (org + trip)
3. Room prices ophalen uit `room_type_counts`
4. Extras config ophalen uit merged settings
5. `calculatePrice()` aanroepen
6. Deposit berekening
7. Response returnen

**Testen:**

- ✅ Prijzen worden correct berekend
- ✅ Deposit wordt correct toegepast
- ✅ Room prices worden uit database gehaald
- ✅ Extras worden correct meegenomen
- ✅ Error handling werkt

**Betrokken Flows:**

- `booking-create` (moet calculate aanroepen)
- `booking-checkout` (herberekent als safeguard)

---

### FIX #5 (CRITICAL) — Prijsberekening in booking-create

**Prioriteit:** 🔴 **CRITICAL**

**Beschrijving:**
Integreer prijsberekening in `booking-create` flow zodat prijzen niet 0 zijn.

**Bestanden:**

- `supabase/functions/booking-create/index.ts` (aanpassen)
- `supabase/functions/_shared/booking/price.utils.ts` (gebruiken)

**Implementatie:**

1. Na trip verificatie: haal settings op
2. Bereken prijzen via `calculatePrice()` (of interne call)
3. Gebruik berekende prijzen in booking INSERT
4. Valideer dat prijzen > 0

**Testen:**

- ✅ Prijzen zijn niet 0
- ✅ Prijzen komen overeen met room_selection
- ✅ Deposit wordt correct berekend
- ✅ Extras worden meegenomen

**Betrokken Flows:**

- `booking-create` (prijzen opslaan)

---

### FIX #6 (HIGH) — Optimistic Locking voor Status Updates

**Prioriteit:** 🟠 **HIGH**

**Beschrijving:**
Voeg version column toe aan `bookings` tabel en gebruik optimistic locking voor status updates.

**Bestanden:**

- `migrations/202502_booking_version_column.sql` (nieuw)
- `supabase/functions/booking-checkout/index.ts` (aanpassen)
- `supabase/functions/webhook-stripe/index.ts` (aanpassen)
- `supabase/functions/booking-complete/index.ts` (aanpassen)

**Database Wijzigingen:**

```sql
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;

CREATE INDEX idx_bookings_version ON public.bookings(id, version);
```

**Implementatie:**

```typescript
export async function updateBookingStatusWithLock(
  supabase: SupabaseClient,
  bookingId: string,
  newStatus: string,
  expectedVersion: number,
): Promise<boolean> {
  const { data, error } = await supabase
    .from('bookings')
    .update({
      booking_status: newStatus,
      version: expectedVersion + 1,
    })
    .eq('id', bookingId)
    .eq('version', expectedVersion)
    .select('id')
    .single();

  if (error || !data) {
    return false; // Version mismatch or error
  }

  return true;
}
```

**Testen:**

- ✅ Concurrent updates worden gedetecteerd
- ✅ Version mismatch wordt afgehandeld
- ✅ Race conditions worden voorkomen

**Betrokken Flows:**

- `booking-checkout` (status updates)
- `webhook-stripe` (status updates)
- `booking-complete` (main_pilgrim_id update)

---

### FIX #7 (HIGH) — Database Constraints Toevoegen

**Prioriteit:** 🟠 **HIGH**

**Beschrijving:**
Voeg CHECK constraints toe aan database tabellen om data integriteit te garanderen.

**Bestanden:**

- `migrations/202502_booking_constraints.sql` (nieuw)

**Database Wijzigingen:**

```sql
-- bookings table
ALTER TABLE public.bookings
  ADD CONSTRAINT check_booking_status
    CHECK (booking_status IN ('pending', 'confirmed', 'cancelled')),
  ADD CONSTRAINT check_payment_status
    CHECK (payment_status IN ('unpaid', 'awaiting_payment', 'deposit_paid', 'paid', 'failed')),
  ADD CONSTRAINT check_payment_method
    CHECK (payment_method IN ('full', 'deposit')),
  ADD CONSTRAINT check_pilgrims_count_positive
    CHECK (pilgrims_count > 0),
  ADD CONSTRAINT check_total_amount_non_negative
    CHECK (total_amount >= 0),
  ADD CONSTRAINT check_rooms_amount_non_negative
    CHECK (rooms_amount >= 0),
  ADD CONSTRAINT check_extras_amount_non_negative
    CHECK (extras_amount >= 0);

-- booking_payments table
ALTER TABLE public.booking_payments
  ADD CONSTRAINT check_payment_type
    CHECK (payment_type IN ('full', 'deposit', 'remainder')),
  ADD CONSTRAINT check_amount_positive
    CHECK (amount > 0),
  ADD CONSTRAINT check_application_fee_non_negative
    CHECK (application_fee_amount >= 0);

-- trip_booking_settings table
ALTER TABLE public.trip_booking_settings
  ADD CONSTRAINT check_deposit_percentage_range
    CHECK (deposit_percentage IS NULL OR (deposit_percentage >= 0 AND deposit_percentage <= 100));

-- organization_booking_settings table
ALTER TABLE public.organization_booking_settings
  ADD CONSTRAINT check_deposit_percentage_default_range
    CHECK (deposit_percentage_default IS NULL OR (deposit_percentage_default >= 0 AND deposit_percentage_default <= 100));
```

**Testen:**

- ✅ Invalid enum values worden afgewezen
- ✅ Negatieve bedragen worden afgewezen
- ✅ Constraints werken correct

**Betrokken Tabellen:**

- `bookings`
- `booking_payments`
- `trip_booking_settings`
- `organization_booking_settings`

---

### FIX #8 (HIGH) — Cross-Field Validaties

**Prioriteit:** 🟠 **HIGH**

**Beschrijving:**
Voeg cross-field validaties toe om consistentie tussen gerelateerde velden te garanderen.

**Bestanden:**

- `supabase/functions/_shared/booking/validation.utils.ts` (nieuw)
- `supabase/functions/booking-create/index.ts` (aanpassen)
- `supabase/functions/booking-complete/index.ts` (aanpassen)
- `supabase/functions/booking-checkout/index.ts` (aanpassen)

**Validaties:**

1. `pilgrims_count` vs `room_selection` quantities sum
2. `booking_status` vs `payment_status` consistency
3. `room_type_booked` vs `room_selection` consistency
4. `total_amount` vs `rooms_amount + extras_amount`

**Implementatie:**

```typescript
export function validatePilgrimsCount(
  roomSelection: BookingRoomSelectionItem[],
  pilgrimsCount: number,
): boolean {
  const totalFromRooms = roomSelection.reduce((sum, room) => sum + room.quantity, 0);
  return totalFromRooms === pilgrimsCount;
}

export function validateBookingStatusTransition(
  currentStatus: BookingStatus,
  newStatus: BookingStatus,
): boolean {
  const validTransitions: Record<BookingStatus, BookingStatus[]> = {
    pending: ['confirmed', 'cancelled'],
    confirmed: ['cancelled'],
    cancelled: [], // No transitions from cancelled
  };

  return validTransitions[currentStatus]?.includes(newStatus) ?? false;
}

export function validateAmounts(
  totalAmount: number,
  roomsAmount: number,
  extrasAmount: number,
): boolean {
  const calculatedTotal = roomsAmount + extrasAmount;
  const tolerance = 0.01; // Allow small floating point differences
  return Math.abs(totalAmount - calculatedTotal) < tolerance;
}
```

**Testen:**

- ✅ Pilgrims count validatie werkt
- ✅ Status transition validatie werkt
- ✅ Amount validatie werkt
- ✅ Room type validatie werkt

**Betrokken Flows:**

- `booking-create` (pilgrims_count validatie)
- `booking-complete` (room_type_booked validatie)
- `booking-checkout` (amount validatie)

---

### FIX #9 (HIGH) — Uniform Validation Model

**Prioriteit:** 🟠 **HIGH**

**Beschrijving:**
Centraliseer validatie logica in een uniform validation model.

**Bestanden:**

- `supabase/functions/_shared/booking/booking.validators.ts` (nieuw)
- Alle Edge Functions (aanpassen om validators te gebruiken)

**Validators:**

1. `validateTripBookingSettings()` - Check flags, sold out, etc.
2. `validateRoomSelection()` - Check room types, quantities, prices
3. `validateExtrasSelection()` - Check extras, quantities, prices
4. `validatePaymentMethod()` - Check payment method compatibility
5. `validateBookingStatus()` - Check status transitions

**Implementatie:**

```typescript
export class BookingValidator {
  static async validateTripBookable(
    supabase: SupabaseClient,
    tripId: string,
  ): Promise<ValidationResult> {
    // Check trip_booking_settings flags
    // Return validation result
  }

  static async validateRoomSelection(
    supabase: SupabaseClient,
    tripId: string,
    roomSelection: BookingRoomSelectionItem[],
  ): Promise<ValidationResult> {
    // Check room types exist
    // Check room types are bookable
    // Check quantities are valid
    // Return validation result
  }

  // ... more validators
}
```

**Testen:**

- ✅ Validators werken consistent
- ✅ Error messages zijn uniform
- ✅ Alle flows gebruiken validators

**Betrokken Flows:**

- Alle flows (uniform validatie)

---

### FIX #10 (MEDIUM) — Caching voor Public Config

**Prioriteit:** 🟡 **MEDIUM**

**Beschrijving:**
Voeg caching toe aan `booking-public-config` endpoint om performance te verbeteren.

**Bestanden:**

- `supabase/functions/booking-public-config/index.ts` (aanpassen)

**Strategie:**

1. Cache key: `booking-config:${orgSlug}:${tripSlug}`
2. Cache TTL: 5 minuten
3. Cache invalidation: bij settings update

**Implementatie:**

```typescript
// Simple in-memory cache (voor Edge Functions)
const cache = new Map<string, { data: any; expires: number }>();

async function getCachedConfig(key: string): Promise<any | null> {
  const cached = cache.get(key);
  if (cached && cached.expires > Date.now()) {
    return cached.data;
  }
  cache.delete(key);
  return null;
}

async function setCachedConfig(key: string, data: any, ttl: number = 300000): Promise<void> {
  cache.set(key, {
    data,
    expires: Date.now() + ttl,
  });
}
```

**Testen:**

- ✅ Cache werkt correct
- ✅ TTL wordt gerespecteerd
- ✅ Cache invalidation werkt

**Betrokken Flows:**

- `booking-public-config` (performance optimalisatie)

---

### FIX #11 (MEDIUM) — Rate Limiting

**Prioriteit:** 🟡 **MEDIUM**

**Beschrijving:**
Voeg rate limiting toe aan public endpoints.

**Bestanden:**

- `supabase/functions/_shared/rateLimit.utils.ts` (nieuw)
- `supabase/functions/booking-public-config/index.ts` (aanpassen)
- `supabase/functions/booking-calculate/index.ts` (aanpassen)

**Strategie:**

1. Gebruik Supabase Edge Functions rate limiting (indien beschikbaar)
2. Of implementeer via database (rate limit table)
3. Of gebruik externe service (Cloudflare, etc.)

**Implementatie:**

```typescript
export async function checkRateLimit(
  supabase: SupabaseClient,
  identifier: string, // IP address or user ID
  limit: number = 100,
  window: number = 60000, // 1 minute
): Promise<boolean> {
  // Check rate limit
  // Return true if allowed, false if rate limited
}
```

**Testen:**

- ✅ Rate limiting werkt
- ✅ Limits worden gerespecteerd
- ✅ Error responses zijn correct

**Betrokken Flows:**

- `booking-public-config` (public endpoint)
- `booking-calculate` (public endpoint)

---

### FIX #12 (MEDIUM) — Retry Mechanisme voor Stripe

**Prioriteit:** 🟡 **MEDIUM**

**Beschrijving:**
Voeg retry mechanisme toe voor failed Stripe API calls.

**Bestanden:**

- `supabase/functions/_shared/stripe/retry.utils.ts` (nieuw)
- `supabase/functions/booking-checkout/index.ts` (aanpassen)
- `supabase/functions/webhook-stripe/index.ts` (aanpassen)

**Strategie:**

1. Exponential backoff
2. Max 3 retries
3. Log failed attempts
4. Store failed operations voor manual retry

**Implementatie:**

```typescript
export async function retryStripeOperation<T>(
  operation: () => Promise<T>,
  maxRetries: number = 3,
): Promise<T> {
  let lastError: Error;

  for (let i = 0; i < maxRetries; i++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (i < maxRetries - 1) {
        await sleep(Math.pow(2, i) * 1000); // Exponential backoff
      }
    }
  }

  throw lastError!;
}
```

**Testen:**

- ✅ Retry werkt bij transient errors
- ✅ Exponential backoff werkt
- ✅ Max retries wordt gerespecteerd

**Betrokken Flows:**

- `booking-checkout` (Stripe API calls)
- `webhook-stripe` (Stripe API calls)

---

### FIX #13 (LOW) — UNIQUE Constraints op Slugs

**Prioriteit:** 🟢 **LOW**

**Beschrijving:**
Voeg UNIQUE constraints toe aan slug kolommen.

**Bestanden:**

- `migrations/202502_slug_unique_constraints.sql` (nieuw)

**Database Wijzigingen:**

```sql
-- Als slugs al bestaan, eerst duplicates oplossen
-- Dan UNIQUE constraint toevoegen

ALTER TABLE public.organisaties
  ADD CONSTRAINT unique_organisatie_slug UNIQUE (slug);

ALTER TABLE public.trips
  ADD CONSTRAINT unique_trip_slug UNIQUE (slug);
```

**Testen:**

- ✅ UNIQUE constraints werken
- ✅ Duplicates worden afgewezen
- ✅ Bestaande data is consistent

**Betrokken Flows:**

- `booking-public-config` (slug resolution)

---

## 📌 Sectie 4 — VOLGORDE VAN IMPLEMENTATIE

### Fase 1: Critical Database Fixes (Dag 1)

**Doel:** Basis infrastructuur fixen

1. ✅ **FIX #1** - booking_completion_tokens tabel aanmaken
2. ✅ **FIX #7** - Database constraints toevoegen
3. ✅ **FIX #13** - UNIQUE constraints op slugs (optioneel, maar snel)

**Reden:** Deze fixes zijn database-only en blokkeren andere fixes niet.

---

### Fase 2: Critical Flow Fixes (Dag 2-3)

**Doel:** Kritieke flows werkend maken

4. ✅ **FIX #4** - booking-calculate volledig implementeren
5. ✅ **FIX #5** - Prijsberekening in booking-create
6. ✅ **FIX #3** - Idempotency layer voor webhooks

**Reden:** Deze fixes maken de core flows werkend.

---

### Fase 3: Transaction & Locking (Dag 4-5)

**Doel:** Data integriteit garanderen

7. ✅ **FIX #2** - Transaction wrapper utility
8. ✅ **FIX #6** - Optimistic locking voor status updates

**Reden:** Deze fixes voorkomen data corruptie en race conditions.

---

### Fase 4: Validation & Hardening (Dag 6-7)

**Doel:** Validatie en hardening

9. ✅ **FIX #8** - Cross-field validaties
10. ✅ **FIX #9** - Uniform validation model

**Reden:** Deze fixes verbeteren data kwaliteit en code maintainability.

---

### Fase 5: Performance & Reliability (Dag 8-9)

**Doel:** Optimalisatie

11. ✅ **FIX #10** - Caching voor public config
12. ✅ **FIX #11** - Rate limiting
13. ✅ **FIX #12** - Retry mechanisme voor Stripe

**Reden:** Deze fixes verbeteren performance en reliability.

---

### Fase 6: Testing & Validation (Dag 10)

**Doel:** Alles testen

14. ✅ End-to-end tests
15. ✅ Integration tests
16. ✅ Performance tests
17. ✅ Security tests

---

## 📌 Sectie 5 — READY FOR IMPLEMENTATION CHECKLIST

### Database Migrations

- [ ] FIX #1: `migrations/202502_booking_completion_tokens.sql`
- [ ] FIX #7: `migrations/202502_booking_constraints.sql`
- [ ] FIX #13: `migrations/202502_slug_unique_constraints.sql` (optioneel)

### Shared Utilities

- [ ] FIX #2: `supabase/functions/_shared/db/transaction.utils.ts`
- [ ] FIX #3: `supabase/functions/_shared/db/idempotency.utils.ts`
- [ ] FIX #8: `supabase/functions/_shared/booking/validation.utils.ts`
- [ ] FIX #9: `supabase/functions/_shared/booking/booking.validators.ts`
- [ ] FIX #10: `supabase/functions/_shared/cache.utils.ts` (optioneel)
- [ ] FIX #11: `supabase/functions/_shared/rateLimit.utils.ts` (optioneel)
- [ ] FIX #12: `supabase/functions/_shared/stripe/retry.utils.ts` (optioneel)

### Edge Functions

- [ ] FIX #4: `supabase/functions/booking-calculate/index.ts` (volledig implementeren)
- [ ] FIX #5: `supabase/functions/booking-create/index.ts` (prijsberekening toevoegen)
- [ ] FIX #3: `supabase/functions/webhook-stripe/index.ts` (idempotency toevoegen)
- [ ] FIX #6: `supabase/functions/booking-checkout/index.ts` (optimistic locking)
- [ ] FIX #6: `supabase/functions/webhook-stripe/index.ts` (optimistic locking)
- [ ] FIX #6: `supabase/functions/booking-complete/index.ts` (optimistic locking)
- [ ] FIX #8: `supabase/functions/booking-create/index.ts` (cross-field validaties)
- [ ] FIX #8: `supabase/functions/booking-complete/index.ts` (cross-field validaties)
- [ ] FIX #8: `supabase/functions/booking-checkout/index.ts` (cross-field validaties)
- [ ] FIX #9: Alle Edge Functions (uniform validation model)
- [ ] FIX #10: `supabase/functions/booking-public-config/index.ts` (caching)
- [ ] FIX #11: `supabase/functions/booking-public-config/index.ts` (rate limiting)
- [ ] FIX #11: `supabase/functions/booking-calculate/index.ts` (rate limiting)
- [ ] FIX #12: `supabase/functions/booking-checkout/index.ts` (retry mechanisme)
- [ ] FIX #12: `supabase/functions/webhook-stripe/index.ts` (retry mechanisme)

### Database Tables (nieuwe)

- [ ] `booking_completion_tokens` (FIX #1)
- [ ] `stripe_webhook_events` (FIX #3)

### Database Columns (nieuwe)

- [ ] `bookings.version` (FIX #6)

### Tests

- [ ] Unit tests voor alle nieuwe utilities
- [ ] Integration tests voor alle flows
- [ ] End-to-end tests voor complete booking flow
- [ ] Performance tests voor caching
- [ ] Security tests voor rate limiting

### Documentation

- [ ] Update API documentation
- [ ] Update database schema documentation
- [ ] Update deployment guide

---

**Einde ANALYSE-C-FIX-PLAN**
