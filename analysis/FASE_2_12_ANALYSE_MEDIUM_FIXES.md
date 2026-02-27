# Fase 2.12 – Medium Fixes (Analyse)

**Datum:** 2025-02-25  
**Status:** Analyse voltooid, wachtend op review  
**Doel:** Performance indexes, updated_at triggers, uniform validation model

---

## 📋 Inhoudsopgave

1. [Performance Indexes Analyse](#1-performance-indexes-analyse)
2. [Updated_at Triggers Analyse](#2-updated_at-triggers-analyse)
3. [Uniform Validation Model Analyse](#3-uniform-validation-model-analyse)
4. [Samenvatting & Aanbevelingen](#4-samenvatting--aanbevelingen)

---

## 1. Performance Indexes Analyse

### 1.1 Huidige Indexes (Overzicht)

**Bestaande indexes uit `create-booking-module-tables.sql`:**

- ✅ `idx_organization_booking_settings_organisatie_id` (organisatie_id)
- ✅ `idx_trip_booking_settings_trip_id` (trip_id)
- ✅ `idx_bookings_organisation_id` (organisation_id)
- ✅ `idx_bookings_trip_id` (trip_id)
- ✅ `idx_bookings_main_pilgrim_id` (main_pilgrim_id)
- ✅ `idx_bookings_booking_status` (booking_status)
- ✅ `idx_bookings_payment_status` (payment_status)
- ✅ `idx_bookings_booking_number` (booking_number) - UNIQUE
- ✅ `idx_booking_pilgrims_booking_id` (booking_id)
- ✅ `idx_booking_pilgrims_pilgrim_id` (pilgrim_id)
- ✅ `idx_booking_payments_booking_id` (booking_id)
- ✅ `idx_booking_payments_stripe_payment_intent_id` (stripe_payment_intent_id)
- ✅ `idx_booking_notes_booking_id` (booking_id)
- ✅ `idx_booking_notes_user_id` (user_id)

**Bestaande indexes uit latere migraties:**

- ✅ `idx_bookings_id_version` (id, version) - composite voor optimistic locking
- ✅ `idx_booking_completion_tokens_token` (token) - UNIQUE
- ✅ `idx_booking_completion_tokens_booking_id` (booking_id)
- ✅ `idx_booking_completion_tokens_expires_at` (expires_at)
- ✅ `idx_booking_completion_tokens_used_at` (used_at) - partial WHERE used_at IS NULL
- ✅ `idx_stripe_event_log_booking_id` (booking_id)
- ✅ `idx_stripe_event_log_event_type` (event_type)
- ✅ `idx_stripe_event_log_received_at` (received_at)
- ✅ `idx_organisation_sequences_organisatie_id` (organisatie_id)

### 1.2 Query Analyse (Slow Paths Identificatie)

#### A. `booking-public-config` (GET /api/booking/public/[org-slug]/[trip-slug])

**Queries:**

1. `organisaties` lookup:
   - `.eq("slug", orgSlug).eq("status", "actief")` → **MISSING: composite index op (slug, status)**
   - Fallback: `.ilike("bedrijfsnaam", orgSlug).eq("status", "actief")` → **MISSING: index op bedrijfsnaam + status**

2. `trips` lookup:
   - `.eq("slug", tripSlug).eq("organisatie_id", organisation.id)` → **MISSING: composite index op (slug, organisatie_id)**
   - Fallback: `.eq("reiscode", tripSlug).eq("organisatie_id", organisation.id)` → **MISSING: composite index op (reiscode, organisatie_id)**
   - Fallback: `.ilike("reisnaam", ...).eq("organisatie_id", organisation.id)` → **MISSING: index op reisnaam (text search)**

3. `trip_accommodations`:
   - `.eq("trip_id", trip.id)` → **MISSING: index op trip_id** (als deze tabel bestaat)

4. `room_type_counts`:
   - `.in("accommodation_id", accommodationIds).eq("is_bookable", true)` → **MISSING: composite index op (accommodation_id, is_bookable)**

5. `room_availability`:
   - `.in("accommodation_id", accommodationIds).eq("is_available", true)` → **MISSING: composite index op (accommodation_id, is_available)**

**Impact:** 🔴 **HIGH** - Deze endpoint wordt vaak aangeroepen (publieke booking pagina)

---

#### B. `booking-calculate` & `booking-create` (POST /api/booking/calculate, POST /api/booking/create)

**Queries:**

1. `trips` validation:
   - `.eq("id", tripId).eq("organisatie_id", organisationId)` → **MISSING: composite index op (id, organisatie_id)** (id is PK, maar composite helpt bij JOINs)

2. `room_type_counts`:
   - `.in("id", roomTypeCountIds)` → ✅ Index op `id` bestaat (PK)
   - Maar: `.in("accommodation_id", ...).eq("is_bookable", true)` → **MISSING: composite index op (accommodation_id, is_bookable)**

3. `trip_accommodations`:
   - `.eq("trip_id", tripId)` → **MISSING: index op trip_id**

**Impact:** 🟠 **MEDIUM** - Wordt vaak aangeroepen tijdens booking flow

---

#### C. `booking-checkout` (POST /api/booking/[booking_id]/checkout)

**Queries:**

1. `bookings`:
   - `.eq("id", bookingId)` → ✅ Index op `id` bestaat (PK)

2. `booking_pilgrims`:
   - `.eq("booking_id", booking.id).eq("type", "main")` → **MISSING: composite index op (booking_id, type)**

3. `organization_booking_settings`:
   - `.eq("organisatie_id", organisationId)` → ✅ Index bestaat

4. `trip_booking_settings`:
   - `.eq("trip_id", tripId)` → ✅ Index bestaat

**Impact:** 🟠 **MEDIUM** - Wordt 1x per booking aangeroepen

---

#### D. `booking-complete` (POST /api/booking/[booking_id]/complete)

**Queries:**

1. `booking_completion_tokens`:
   - `.eq("token", token)` → ✅ Index bestaat (UNIQUE)

2. `bookings`:
   - `.eq("id", bookingId)` → ✅ Index bestaat (PK)

3. `booking_pilgrims`:
   - `.eq("booking_id", bookingId).eq("pilgrim_id", NULL)` → **MISSING: partial index op (booking_id) WHERE pilgrim_id IS NULL**

4. `pilgrims`:
   - `.eq("organisatie_id", ...).eq("email", ...)` → **MISSING: composite index op (organisatie_id, email)** (voor ON CONFLICT check)

5. `trip_pilgrims`:
   - `.eq("trip_id", ...).eq("pilgrim_id", ...)` → **MISSING: composite index op (trip_id, pilgrim_id)** (voor ON CONFLICT check)

**Impact:** 🟠 **MEDIUM** - Wordt 1x per booking aangeroepen

---

#### E. `webhook-stripe` (POST /api/webhooks/stripe)

**Queries:**

1. `stripe_event_log`:
   - `.eq("id", eventId)` → ✅ Index bestaat (PK)

2. `booking_payments`:
   - `.eq("stripe_payment_intent_id", paymentIntentId)` → ✅ Index bestaat

3. `booking_pilgrims`:
   - `.eq("booking_id", bookingId).eq("type", "main")` → **MISSING: composite index op (booking_id, type)**

**Impact:** 🟠 **MEDIUM** - Wordt vaak aangeroepen (webhook events)

---

#### F. `organizer-bookings-list` (GET /api/organizer/bookings) - **Nog niet geïmplementeerd**

**Verwachte queries:**

1. `bookings`:
   - `.eq("organisation_id", orgId)` → ✅ Index bestaat
   - Filters: `.eq("booking_status", ...).eq("payment_status", ...).eq("trip_id", ...).gte("created_at", ...).lte("created_at", ...)` → **MISSING: composite indexes voor filters**

**Impact:** 🟡 **LOW** (nog niet geïmplementeerd, maar belangrijk voor toekomst)

---

#### G. RPC Functions (Database-level queries)

**`rpc_create_booking_with_pilgrims`:**

- `SELECT ... FOR UPDATE` op `room_type_counts`:
  - `.eq("id", roomTypeCountId)` → ✅ Index bestaat (PK)
  - Maar: `UPDATE ... SET count = count - ... WHERE id = ...` → **MISSING: index op count** (voor WHERE count > 0 checks)

**`rpc_process_checkout_session_completed`:**

- `booking_payments` lookup:
  - `.eq("stripe_checkout_session_id", sessionId)` → **MISSING: index op stripe_checkout_session_id**

**`rpc_process_payment_failed`:**

- `booking_payments` lookup:
  - `.eq("stripe_payment_intent_id", paymentIntentId)` → ✅ Index bestaat

---

### 1.3 Aanbevolen Indexes (Prioriteit)

#### 🔴 **HIGH PRIORITY** (Direct implementeren)

1. **`bookings` tabel:**

   ```sql
   -- Composite index voor status filters (organizer bookings list)
   CREATE INDEX idx_bookings_org_status_composite
   ON bookings(organisation_id, booking_status, payment_status, created_at DESC);

   -- Composite index voor trip + status filters
   CREATE INDEX idx_bookings_trip_status_composite
   ON bookings(trip_id, booking_status, payment_status);
   ```

2. **`booking_pilgrims` tabel:**

   ```sql
   -- Composite index voor type lookups
   CREATE INDEX idx_booking_pilgrims_booking_id_type
   ON booking_pilgrims(booking_id, type);

   -- Partial index voor open pilgrims (booking-complete flow)
   CREATE INDEX idx_booking_pilgrims_booking_id_null_pilgrim
   ON booking_pilgrims(booking_id) WHERE pilgrim_id IS NULL;
   ```

3. **`booking_payments` tabel:**

   ```sql
   -- Index voor checkout session lookups
   CREATE INDEX idx_booking_payments_stripe_checkout_session_id
   ON booking_payments(stripe_checkout_session_id);
   ```

4. **`organisaties` tabel:**

   ```sql
   -- Composite index voor slug + status lookup
   CREATE INDEX idx_organisaties_slug_status
   ON organisaties(slug, status) WHERE status = 'actief';

   -- Index voor bedrijfsnaam fallback (case-insensitive)
   CREATE INDEX idx_organisaties_bedrijfsnaam_status
   ON organisaties(lower(bedrijfsnaam), status) WHERE status = 'actief';
   ```

5. **`trips` tabel:**

   ```sql
   -- Composite index voor slug + organisatie lookup
   CREATE INDEX idx_trips_slug_organisatie
   ON trips(slug, organisatie_id);

   -- Composite index voor reiscode + organisatie lookup
   CREATE INDEX idx_trips_reiscode_organisatie
   ON trips(reiscode, organisatie_id);
   ```

6. **`trip_accommodations` tabel:**

   ```sql
   -- Index voor trip_id lookups
   CREATE INDEX idx_trip_accommodations_trip_id
   ON trip_accommodations(trip_id);
   ```

7. **`room_type_counts` tabel:**

   ```sql
   -- Composite index voor accommodation + bookable filter
   CREATE INDEX idx_room_type_counts_accommodation_bookable
   ON room_type_counts(accommodation_id, is_bookable) WHERE is_bookable = true;
   ```

8. **`room_availability` tabel:**

   ```sql
   -- Composite index voor accommodation + available filter
   CREATE INDEX idx_room_availability_accommodation_available
   ON room_availability(accommodation_id, is_available) WHERE is_available = true;
   ```

9. **`pilgrims` tabel:**

   ```sql
   -- Composite index voor unique constraint check (ON CONFLICT)
   CREATE INDEX idx_pilgrims_organisatie_email
   ON pilgrims(organisatie_id, lower(email));
   ```

10. **`trip_pilgrims` tabel:**
    ```sql
    -- Composite index voor unique constraint check (ON CONFLICT)
    CREATE INDEX idx_trip_pilgrims_trip_pilgrim
    ON trip_pilgrims(trip_id, pilgrim_id);
    ```

#### 🟠 **MEDIUM PRIORITY** (Implementeren na HIGH)

11. **`bookings` tabel:**

    ```sql
    -- Index voor created_at sorting (organizer bookings list)
    CREATE INDEX idx_bookings_created_at_desc
    ON bookings(created_at DESC);
    ```

12. **`room_type_counts` tabel:**
    ```sql
    -- Index voor count > 0 checks (room availability)
    CREATE INDEX idx_room_type_counts_count_positive
    ON room_type_counts(count) WHERE count > 0;
    ```

#### 🟡 **LOW PRIORITY** (Optioneel, voor toekomstige features)

13. **`bookings` tabel:**
    ```sql
    -- Index voor date range filters (organizer bookings list)
    CREATE INDEX idx_bookings_created_at_range
    ON bookings(created_at) WHERE created_at >= CURRENT_DATE - INTERVAL '1 year';
    ```

---

### 1.4 Index Size vs Query Benefit Analyse

**Grote tabellen (verwacht > 10k rijen):**

- `bookings` - Indexes zijn essentieel voor organizer views
- `booking_pilgrims` - Indexes zijn essentieel voor JOINs
- `trip_pilgrims` - Indexes zijn essentieel voor conflict checks
- `pilgrims` - Indexes zijn essentieel voor conflict checks

**Kleine tabellen (< 1k rijen):**

- `organization_booking_settings` - Indexes minder kritiek, maar helpen bij JOINs
- `trip_booking_settings` - Indexes minder kritiek, maar helpen bij JOINs
- `booking_completion_tokens` - Indexes al aanwezig ✅

**Aanbeveling:** Focus op HIGH PRIORITY indexes eerst. Deze hebben de grootste impact op query performance.

---

## 2. Updated_at Triggers Analyse

### 2.1 Huidige Status

**Tabellen met `updated_at` kolom:**

- ✅ `organization_booking_settings` - heeft `updated_at`, **GEEN trigger**
- ✅ `trip_booking_settings` - heeft `updated_at`, **GEEN trigger**
- ✅ `bookings` - heeft `updated_at`, **GEEN trigger** (wordt handmatig gezet in RPC's)
- ✅ `booking_pilgrims` - heeft `updated_at`, **GEEN trigger**
- ✅ `booking_notes` - heeft `updated_at`, **GEEN trigger**
- ✅ `booking_completion_tokens` - heeft `updated_at`, **GEEN trigger** (wordt handmatig gezet in RPC's)

**Tabellen ZONDER `updated_at` kolom:**

- ❌ `booking_payments` - **MISSING: updated_at kolom + trigger**
- ❌ `room_type_counts` - **MISSING: updated_at kolom + trigger** (wordt geüpdatet in RPC)
- ❌ `room_availability` - **MISSING: updated_at kolom + trigger**
- ❌ `trip_accommodations` - **MISSING: updated_at kolom + trigger**

**Voorbeeld trigger (uit `202502_organisation_sequences.sql`):**

```sql
CREATE OR REPLACE FUNCTION public.update_organisation_sequences_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_organisation_sequences_updated_at
BEFORE UPDATE ON public.organisation_sequences
FOR EACH ROW
EXECUTE FUNCTION public.update_organisation_sequences_updated_at();
```

### 2.2 Tabellen die Triggers Nodig Hebben

#### A. Tabellen met `updated_at` maar ZONDER trigger:

1. **`organization_booking_settings`**
   - **Locatie:** `migrations/create-booking-module-tables.sql:42`
   - **Trigger nodig:** ✅

2. **`trip_booking_settings`**
   - **Locatie:** `migrations/create-booking-module-tables.sql:66`
   - **Trigger nodig:** ✅

3. **`bookings`**
   - **Locatie:** `migrations/create-booking-module-tables.sql:87`
   - **Trigger nodig:** ⚠️ **OPMERKING:** RPC's zetten `updated_at` handmatig. Trigger zou redundant zijn, maar zorgt voor consistentie.
   - **Aanbeveling:** Trigger toevoegen, RPC's kunnen `updated_at` overschrijven als nodig.

4. **`booking_pilgrims`**
   - **Locatie:** `migrations/create-booking-module-tables.sql:105`
   - **Trigger nodig:** ✅

5. **`booking_notes`**
   - **Locatie:** `migrations/create-booking-module-tables.sql:132`
   - **Trigger nodig:** ✅

6. **`booking_completion_tokens`**
   - **Locatie:** `migrations/20250225_create_booking_completion_tokens.sql`
   - **Trigger nodig:** ⚠️ **OPMERKING:** RPC's zetten `updated_at` handmatig. Trigger zou redundant zijn.
   - **Aanbeveling:** Trigger toevoegen voor consistentie.

#### B. Tabellen ZONDER `updated_at` kolom:

7. **`booking_payments`**
   - **Locatie:** `migrations/create-booking-module-tables.sql:110-122`
   - **Kolom + trigger nodig:** ✅
   - **Reden:** Wordt geüpdatet in webhook flows

8. **`room_type_counts`**
   - **Locatie:** Bestaande tabel (niet in booking module migrations)
   - **Kolom + trigger nodig:** ✅
   - **Reden:** Wordt geüpdatet in `rpc_create_booking_with_pilgrims` (count decrement)

9. **`room_availability`**
   - **Locatie:** Bestaande tabel (niet in booking module migrations)
   - **Kolom + trigger nodig:** ✅
   - **Reden:** Wordt mogelijk geüpdatet in automatische room assignment

10. **`trip_accommodations`**
    - **Locatie:** Bestaande tabel (niet in booking module migrations)
    - **Kolom + trigger nodig:** ✅
    - **Reden:** Wordt mogelijk geüpdatet

### 2.3 Uniform Trigger Function

**Aanbeveling:** Maak één generieke trigger function die herbruikbaar is:

```sql
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
```

**Voordelen:**

- Eén function voor alle tabellen
- Minder code duplication
- Makkelijker te onderhouden

---

## 3. Uniform Validation Model Analyse

### 3.1 Edge Functions Overzicht

**Totaal: 12 Edge Functions**

1. ✅ `booking-public-config` - GET, publiek
2. ✅ `booking-calculate` - POST, publiek
3. ✅ `booking-create` - POST, publiek
4. ✅ `booking-checkout` - POST, publiek
5. ✅ `booking-complete` - POST, publiek (met token)
6. ✅ `webhook-stripe` - POST, Stripe webhook
7. ⚠️ `organizer-bookings-list` - GET, authenticated (niet geïmplementeerd)
8. ⚠️ `organizer-booking-detail` - GET, authenticated (niet geïmplementeerd)
9. ⚠️ `organizer-booking-notes` - POST, authenticated (niet geïmplementeerd)
10. ⚠️ `organizer-booking-note-delete` - DELETE, authenticated (niet geïmplementeerd)
11. ⚠️ `organizer-settings-booking` - POST, authenticated (niet geïmplementeerd)
12. ⚠️ `organizer-trip-booking-settings` - POST, authenticated (niet geïmplementeerd)

### 3.2 Inconsistenties Geïdentificeerd

#### A. Input Validatie

**✅ Consistente implementatie:**

- `booking-calculate`: Gebruikt `BookingCalculateInputSchema` (Zod)
- `booking-create`: Gebruikt `BookingCreateInputSchema` (Zod)
- `booking-checkout`: Gebruikt `BookingCheckoutInputSchema` (Zod)
- `booking-complete`: Gebruikt `BookingCompleteInputSchema` (Zod)
- `organizer-booking-notes`: Gebruikt lokale `BookingNoteInputSchema` (Zod) - **INCONSISTENTIE: moet shared schema gebruiken**

**❌ Inconsistente implementatie:**

- `booking-public-config`: **GEEN input validatie** (alleen URL parsing)
- `webhook-stripe`: **GEEN Zod schema** (alleen Stripe signature verification)
- `organizer-*` functions: **GEEN input validatie** (nog niet geïmplementeerd)

**Aanbeveling:**

- Maak shared Zod schemas voor alle inputs
- Valideer URL parameters in `booking-public-config`
- Valideer webhook payload structure (na signature verification)

---

#### B. Error Response Format

**✅ Consistente format (meeste functions):**

```json
{
  "error": {
    "message": "..."
  }
}
```

**❌ Inconsistente formats:**

1. **`booking-public-config`:**

   ```json
   {
     "ok": false,
     "error": "ORGANISATION_NOT_FOUND"
   }
   ```

   **Probleem:** Error is string, niet object

2. **`booking-create`:**

   ```json
   {
     "ok": false,
     "code": "ROOM_CAPACITY_EXCEEDED",
     "error": {
       "message": "..."
     }
   }
   ```

   **Probleem:** Extra `ok` en `code` velden

3. **`booking-checkout`:**

   ```json
   {
     "ok": false,
     "code": "PRICE_MISMATCH",
     "error": {
       "message": "...",
       "details": {...}
     }
   }
   ```

   **Probleem:** Extra `ok` en `code` velden, `details` veld

4. **`booking-complete`:**

   ```json
   {
     "ok": false,
     "code": "BOOKING_PILGRIM_COUNT_MISMATCH",
     "error": {
       "message": "..."
     }
   }
   ```

   **Probleem:** Extra `ok` en `code` velden

5. **`webhook-stripe`:**
   ```json
   {
     "ok": true,
     "received": true,
     "idempotent": true
   }
   ```
   **Probleem:** Verschillende response format voor success

**Aanbeveling:**

- **Uniform error format:**

  ```json
  {
    "ok": false,
    "error": {
      "code": "ERROR_CODE",
      "message": "Human-readable message",
      "details": {} // Optional, voor extra context
    }
  }
  ```

- **Uniform success format:**
  ```json
  {
    "ok": true,
    "data": {...} // Response data
  }
  ```

---

#### C. Error Handling & Logging

**✅ Consistente implementatie:**

- Alle functions gebruiken `try/catch`
- Alle functions loggen errors met `console.error`

**❌ Inconsistente implementatie:**

1. **Error logging detail:**
   - `booking-public-config`: Logt alleen error object
   - `booking-create`: Logt error + context
   - `booking-checkout`: Logt error + context
   - `booking-complete`: Logt error + context
   - `webhook-stripe`: Logt error + event details

2. **Error context:**
   - Sommige functions loggen request context (booking_id, user_id, etc.)
   - Andere functions loggen alleen error message

**Aanbeveling:**

- **Uniform logging format:**
  ```typescript
  console.error("[FUNCTION_NAME]", {
    error: error.message,
    context: {
      booking_id: ...,
      user_id: ...,
      request_id: ..., // Optional: voor tracing
    },
    stack: error.stack, // Alleen in development
  });
  ```

---

#### D. CORS Headers

**✅ Consistente implementatie:**

- Alle functions gebruiken dezelfde `corsHeaders`:
  ```typescript
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  };
  ```

**✅ Geen inconsistenties gevonden**

---

#### E. HTTP Status Codes

**✅ Consistente implementatie:**

- `200` - Success
- `201` - Created (booking-create)
- `400` - Bad Request (validation errors)
- `404` - Not Found
- `405` - Method Not Allowed
- `409` - Conflict (version mismatch, capacity exceeded, price mismatch)
- `410` - Gone (expired token)
- `500` - Internal Server Error

**✅ Geen inconsistenties gevonden**

---

#### F. Early Return Patterns

**✅ Consistente implementatie:**

- Alle functions gebruiken early returns voor error cases
- CORS preflight wordt early returned

**✅ Geen inconsistenties gevonden**

---

#### G. Authentication / Authorization Checks

**❌ Inconsistente implementatie:**

1. **Publieke functions (geen auth nodig):**
   - `booking-public-config` - ✅ Geen auth check
   - `booking-calculate` - ✅ Geen auth check
   - `booking-create` - ✅ Geen auth check
   - `booking-checkout` - ✅ Geen auth check
   - `booking-complete` - ✅ Geen auth check (token-based)
   - `webhook-stripe` - ✅ Geen auth check (signature-based)

2. **Authenticated functions (auth nodig, maar niet geïmplementeerd):**
   - `organizer-bookings-list` - ❌ **TODO: Validate authentication**
   - `organizer-booking-detail` - ❌ **TODO: Validate authentication**
   - `organizer-booking-notes` - ❌ **TODO: Validate authentication**
   - `organizer-booking-note-delete` - ❌ **TODO: Validate authentication**
   - `organizer-settings-booking` - ❌ **TODO: Validate authentication**
   - `organizer-trip-booking-settings` - ❌ **TODO: Validate authentication**

**Aanbeveling:**

- Maak shared auth utility:
  ```typescript
  export async function validateAuth(
    supabase: any,
    req: Request,
  ): Promise<{ userId: string; organisationId: string }> {
    // Extract token from Authorization header
    // Validate token
    // Get user + organisation_id
    // Return user info
  }
  ```

---

#### H. Response Headers

**✅ Consistente implementatie:**

- Alle functions gebruiken `corsHeaders` + `Content-Type: application/json`

**✅ Geen inconsistenties gevonden**

---

### 3.3 Uniform Validation Model Voorstel

#### A. Shared Error Types

**Bestand:** `supabase/functions/_shared/errors/error.types.ts`

```typescript
export type ErrorCode =
  | "VALIDATION_ERROR"
  | "NOT_FOUND"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "CONFLICT"
  | "INTERNAL_SERVER_ERROR"
  | "ROOM_CAPACITY_EXCEEDED"
  | "PRICE_MISMATCH"
  | "TOKEN_EXPIRED"
  | "TOKEN_ALREADY_USED"
  | "BOOKING_PILGRIM_COUNT_MISMATCH"
  | "ROOM_TYPE_BOOKED_MISMATCH"
  | ...;

export interface ErrorResponse {
  ok: false;
  error: {
    code: ErrorCode;
    message: string;
    details?: Record<string, any>;
  };
}

export interface SuccessResponse<T = any> {
  ok: true;
  data: T;
}
```

---

#### B. Shared Error Utilities

**Bestand:** `supabase/functions/_shared/errors/error.utils.ts`

```typescript
export function createErrorResponse(
  code: ErrorCode,
  message: string,
  details?: Record<string, any>,
  status: number = 400,
): Response {
  return new Response(
    JSON.stringify({
      ok: false,
      error: {
        code,
        message,
        ...(details && { details }),
      },
    }),
    {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status,
    },
  );
}

export function createSuccessResponse<T>(data: T, status: number = 200): Response {
  return new Response(
    JSON.stringify({
      ok: true,
      data,
    }),
    {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status,
    },
  );
}
```

---

#### C. Shared Logging Utility

**Bestand:** `supabase/functions/_shared/logging/logger.ts`

```typescript
export function logError(functionName: string, error: Error, context?: Record<string, any>): void {
  console.error(`[${functionName}]`, {
    error: error.message,
    stack: Deno.env.get('ENVIRONMENT') === 'development' ? error.stack : undefined,
    context,
    timestamp: new Date().toISOString(),
  });
}

export function logInfo(
  functionName: string,
  message: string,
  context?: Record<string, any>,
): void {
  console.log(`[${functionName}]`, {
    message,
    context,
    timestamp: new Date().toISOString(),
  });
}
```

---

#### D. Shared Auth Utility

**Bestand:** `supabase/functions/_shared/auth/auth.utils.ts`

```typescript
export async function validateAuth(
  supabase: any,
  req: Request,
): Promise<{ userId: string; organisationId: string }> {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    throw new Error('Missing Authorization header');
  }

  // Extract token
  const token = authHeader.replace('Bearer ', '');

  // Validate token and get user
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser(token);
  if (error || !user) {
    throw new Error('Invalid or expired token');
  }

  // Get user's organisation_id
  const { data: userData, error: userError } = await supabase
    .from('users')
    .select('id, organisatie_id')
    .eq('auth_user_id', user.id)
    .single();

  if (userError || !userData) {
    throw new Error('User not found');
  }

  return {
    userId: userData.id,
    organisationId: userData.organisatie_id,
  };
}
```

---

#### E. Uniform Function Template

**Template voor alle Edge Functions:**

```typescript
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { InputSchema } from '../_shared/booking/booking.schemas.ts';
import { createErrorResponse, createSuccessResponse } from '../_shared/errors/error.utils.ts';
import { logError, logInfo } from '../_shared/logging/logger.ts';
import { validateAuth } from '../_shared/auth/auth.utils.ts'; // Als auth nodig is

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const FUNCTION_NAME = 'booking-function-name';

serve(async (req) => {
  // CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  // Method validation
  if (req.method !== 'POST') {
    // Of GET, DELETE, etc.
    return createErrorResponse('METHOD_NOT_ALLOWED', 'Method not allowed', {}, 405);
  }

  try {
    // Initialize Supabase
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    // Auth validation (als nodig)
    // const { userId, organisationId } = await validateAuth(supabase, req);

    // Input validation
    const body = await req.json();
    const validated = InputSchema.parse(body);

    // Business logic
    // ...

    // Success response
    return createSuccessResponse({
      // Response data
    });
  } catch (error) {
    // Handle Zod validation errors
    if (error.name === 'ZodError') {
      logError(FUNCTION_NAME, error, { input: error.errors });
      return createErrorResponse(
        'VALIDATION_ERROR',
        'Validation failed',
        { errors: error.errors },
        400,
      );
    }

    // Handle other errors
    logError(FUNCTION_NAME, error);
    return createErrorResponse(
      'INTERNAL_SERVER_ERROR',
      error.message || 'Internal server error',
      {},
      500,
    );
  }
});
```

---

### 3.4 Concrete Wijzigingen per Function

#### `booking-public-config/index.ts`

**Wijzigingen:**

1. ✅ Gebruik `createErrorResponse` en `createSuccessResponse`
2. ✅ Gebruik `logError` en `logInfo`
3. ⚠️ Valideer URL parameters (org-slug, trip-slug format)

**Lijnen:** 1-312

---

#### `booking-calculate/index.ts`

**Wijzigingen:**

1. ✅ Gebruik `createErrorResponse` en `createSuccessResponse`
2. ✅ Gebruik `logError` en `logInfo`
3. ✅ Error format is al redelijk consistent

**Lijnen:** 1-369

---

#### `booking-create/index.ts`

**Wijzigingen:**

1. ✅ Gebruik `createErrorResponse` en `createSuccessResponse`
2. ✅ Gebruik `logError` en `logInfo`
3. ⚠️ Standaardiseer error codes (gebruik ErrorCode type)

**Lijnen:** 1-468

---

#### `booking-checkout/index.ts`

**Wijzigingen:**

1. ✅ Gebruik `createErrorResponse` en `createSuccessResponse`
2. ✅ Gebruik `logError` en `logInfo`
3. ⚠️ Standaardiseer error codes

**Lijnen:** 1-369

---

#### `booking-complete/index.ts`

**Wijzigingen:**

1. ✅ Gebruik `createErrorResponse` en `createSuccessResponse`
2. ✅ Gebruik `logError` en `logInfo`
3. ⚠️ Standaardiseer error codes

**Lijnen:** 1-234

---

#### `webhook-stripe/index.ts`

**Wijzigingen:**

1. ✅ Gebruik `createErrorResponse` en `createSuccessResponse`
2. ✅ Gebruik `logError` en `logInfo`
3. ⚠️ Valideer webhook payload structure (na signature verification)

**Lijnen:** 1-356

---

#### `organizer-*` functions (6 functions)

**Wijzigingen:**

1. ✅ Implementeer volledige functionaliteit
2. ✅ Gebruik `validateAuth` utility
3. ✅ Gebruik `createErrorResponse` en `createSuccessResponse`
4. ✅ Gebruik `logError` en `logInfo`
5. ✅ Maak shared Zod schemas voor inputs

**Lijnen:** Alle functions zijn nog niet geïmplementeerd

---

## 4. Samenvatting & Aanbevelingen

### 4.1 Performance Indexes

**Totaal aanbevolen indexes:** 13 (10 HIGH, 2 MEDIUM, 1 LOW)

**Impact:**

- 🔴 **HIGH:** 10 indexes voor kritieke query paths
- 🟠 **MEDIUM:** 2 indexes voor secundaire query paths
- 🟡 **LOW:** 1 index voor toekomstige features

**Prioriteit:** Implementeer HIGH PRIORITY indexes eerst.

---

### 4.2 Updated_at Triggers

**Totaal triggers nodig:** 10

**Tabellen met `updated_at` maar zonder trigger:** 6

- `organization_booking_settings`
- `trip_booking_settings`
- `bookings` (opmerking: RPC's zetten handmatig)
- `booking_pilgrims`
- `booking_notes`
- `booking_completion_tokens` (opmerking: RPC's zetten handmatig)

**Tabellen zonder `updated_at` kolom:** 4

- `booking_payments` (kolom + trigger)
- `room_type_counts` (kolom + trigger)
- `room_availability` (kolom + trigger)
- `trip_accommodations` (kolom + trigger)

**Aanbeveling:** Maak één generieke trigger function (`update_updated_at_column`) en pas toe op alle tabellen.

---

### 4.3 Uniform Validation Model

**Inconsistenties gevonden:** 8 categorieën

1. **Input validatie:** 3 functions missen Zod schemas
2. **Error response format:** 5 verschillende formats
3. **Error logging:** Verschillende detail levels
4. **Authentication:** 6 functions missen auth checks (niet geïmplementeerd)
5. **Error codes:** Geen gecentraliseerde error code types
6. **Response utilities:** Geen shared error/success response helpers
7. **Logging utilities:** Geen shared logging helpers
8. **Auth utilities:** Geen shared auth validation helpers

**Aanbeveling:**

- Maak shared utilities voor errors, logging, en auth
- Refactor alle functions om deze utilities te gebruiken
- Standaardiseer error codes en response formats

---

### 4.4 Implementatie Volgorde

**Fase 2.12.1 - Performance Indexes:**

1. Implementeer HIGH PRIORITY indexes (10 indexes)
2. Test query performance met EXPLAIN
3. Implementeer MEDIUM PRIORITY indexes (2 indexes)
4. Valideer index sizes

**Fase 2.12.2 - Updated_at Triggers:**

1. Maak generieke trigger function
2. Voeg `updated_at` kolommen toe aan tabellen die deze missen
3. Voeg triggers toe aan alle tabellen
4. Valideer triggers werken correct

**Fase 2.12.3 - Uniform Validation Model:**

1. Maak shared utilities (errors, logging, auth)
2. Refactor bestaande functions (6 functions)
3. Implementeer organizer functions (6 functions) met uniform model
4. Valideer alle functions gebruiken uniform model

---

## 5. Bestanden die Gewijzigd Moeten Worden

### 5.1 Nieuwe Bestanden (te maken)

**Performance Indexes:**

- `migrations/20250225_booking_performance_indexes.sql`

**Updated_at Triggers:**

- `migrations/20250225_booking_updated_at_triggers.sql`

**Uniform Validation Model:**

- `supabase/functions/_shared/errors/error.types.ts`
- `supabase/functions/_shared/errors/error.utils.ts`
- `supabase/functions/_shared/logging/logger.ts`
- `supabase/functions/_shared/auth/auth.utils.ts`

### 5.2 Bestaande Bestanden (te wijzigen)

**Edge Functions (refactoring):**

- `supabase/functions/booking-public-config/index.ts`
- `supabase/functions/booking-calculate/index.ts`
- `supabase/functions/booking-create/index.ts`
- `supabase/functions/booking-checkout/index.ts`
- `supabase/functions/booking-complete/index.ts`
- `supabase/functions/webhook-stripe/index.ts`
- `supabase/functions/organizer-bookings-list/index.ts` (implementatie)
- `supabase/functions/organizer-booking-detail/index.ts` (implementatie)
- `supabase/functions/organizer-booking-notes/index.ts` (implementatie)
- `supabase/functions/organizer-booking-note-delete/index.ts` (implementatie)
- `supabase/functions/organizer-settings-booking/index.ts` (implementatie)
- `supabase/functions/organizer-trip-booking-settings/index.ts` (implementatie)

**Schemas (nieuwe schemas):**

- `supabase/functions/_shared/booking/booking.schemas.ts` (toevoegen organizer schemas)

---

## 6. Definition of Done

Fase 2.12 is voltooid als:

1. ✅ **Performance Indexes:**
   - Alle HIGH PRIORITY indexes zijn geïmplementeerd
   - Query performance is verbeterd (EXPLAIN plans tonen index usage)
   - Index sizes zijn acceptabel

2. ✅ **Updated_at Triggers:**
   - Alle tabellen hebben `updated_at` kolom (waar nodig)
   - Alle tabellen hebben triggers (waar nodig)
   - Triggers werken correct (validatie tests)

3. ✅ **Uniform Validation Model:**
   - Alle Edge Functions gebruiken shared utilities
   - Alle error responses volgen uniform format
   - Alle logging volgt uniform format
   - Alle auth checks gebruiken shared utility (waar nodig)
   - Geen linter errors

---

**Einde Analyse** ✅
