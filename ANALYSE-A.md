# ANALYSE-A: Volledige Laag-voor-Laag Analyse

**Datum:** 2025-02-24  
**Module:** Rihlaah Booking Module  
**Fase:** 2.9 - End-to-End Validatie & Hardening

---

## 📋 Inhoudsopgave

1. [Database Schema Analyse](#1-database-schema-analyse)
2. [Type Definitions Analyse](#2-type-definitions-analyse)
3. [Zod Schema Validatie Analyse](#3-zod-schema-validatie-analyse)
4. [Utility Functions Analyse](#4-utility-functions-analyse)
5. [Edge Functions Analyse](#5-edge-functions-analyse)
6. [Dependency Map](#6-dependency-map)
7. [Schema Inconsistenties](#7-schema-inconsistenties)
8. [Ontbrekende Validaties](#8-ontbrekende-validaties)

---

## 1. Database Schema Analyse

### 1.1 Nieuwe Tabellen (Booking Module)

#### `organization_booking_settings`

| Kolom                        | Type        | Nullable | Constraints                   | Opmerkingen                       |
| ---------------------------- | ----------- | -------- | ----------------------------- | --------------------------------- |
| `id`                         | UUID        | ❌       | PK, DEFAULT gen_random_uuid() | ✅                                |
| `organisatie_id`             | UUID        | ❌       | UNIQUE, FK → organisaties.id  | ✅                                |
| `branding_*`                 | TEXT        | ✅       | -                             | ✅                                |
| `persons_config`             | JSONB       | ✅       | -                             | ⚠️ Geen schema validatie          |
| `roomtypes_config`           | JSONB       | ✅       | -                             | ⚠️ Geen schema validatie          |
| `extras_config`              | JSONB       | ✅       | -                             | ⚠️ Geen schema validatie          |
| `deposit_enabled_default`    | BOOLEAN     | ❌       | DEFAULT false                 | ✅                                |
| `deposit_percentage_default` | INTEGER     | ✅       | -                             | ⚠️ Geen CHECK constraint (0-100?) |
| `payment_methods_default`    | JSONB       | ✅       | -                             | ⚠️ Geen schema validatie          |
| `created_at`                 | TIMESTAMPTZ | ❌       | DEFAULT now()                 | ✅                                |
| `updated_at`                 | TIMESTAMPTZ | ❌       | DEFAULT now()                 | ⚠️ Geen trigger voor auto-update  |

**Issues:**

- ❌ Geen CHECK constraint op `deposit_percentage_default` (moet 0-100 zijn)
- ❌ Geen trigger voor `updated_at` auto-update
- ⚠️ JSONB kolommen hebben geen database-level validatie

#### `trip_booking_settings`

| Kolom                | Type        | Nullable | Constraints                   | Opmerkingen              |
| -------------------- | ----------- | -------- | ----------------------------- | ------------------------ |
| `id`                 | UUID        | ❌       | PK, DEFAULT gen_random_uuid() | ✅                       |
| `trip_id`            | UUID        | ❌       | UNIQUE, FK → trips.id         | ✅                       |
| `enable_booking_url` | BOOLEAN     | ❌       | DEFAULT false                 | ✅                       |
| `trip_is_bookable`   | BOOLEAN     | ❌       | DEFAULT true                  | ✅                       |
| `is_sold_out`        | BOOLEAN     | ❌       | DEFAULT false                 | ✅                       |
| `deposit_percentage` | INTEGER     | ✅       | -                             | ⚠️ Geen CHECK constraint |
| `created_at`         | TIMESTAMPTZ | ❌       | DEFAULT now()                 | ✅                       |
| `updated_at`         | TIMESTAMPTZ | ❌       | DEFAULT now()                 | ⚠️ Geen trigger          |

**Issues:**

- ❌ Geen CHECK constraint op `deposit_percentage` (moet 0-100 zijn)
- ❌ Geen trigger voor `updated_at` auto-update

#### `bookings`

| Kolom              | Type        | Nullable | Constraints                   | Opmerkingen                      |
| ------------------ | ----------- | -------- | ----------------------------- | -------------------------------- |
| `id`               | UUID        | ❌       | PK, DEFAULT gen_random_uuid() | ✅                               |
| `booking_number`   | TEXT        | ❌       | UNIQUE                        | ✅                               |
| `organisation_id`  | UUID        | ❌       | FK → organisaties.id          | ✅                               |
| `trip_id`          | UUID        | ❌       | FK → trips.id                 | ✅                               |
| `main_pilgrim_id`  | UUID        | ✅       | FK → pilgrims.id              | ✅                               |
| `pilgrims_count`   | INTEGER     | ❌       | -                             | ⚠️ Geen CHECK constraint (> 0?)  |
| `total_amount`     | NUMERIC     | ❌       | -                             | ⚠️ Geen CHECK constraint (>= 0?) |
| `rooms_amount`     | NUMERIC     | ❌       | -                             | ⚠️ Geen CHECK constraint (>= 0?) |
| `extras_amount`    | NUMERIC     | ❌       | -                             | ⚠️ Geen CHECK constraint (>= 0?) |
| `room_selection`   | JSONB       | ❌       | -                             | ⚠️ Geen schema validatie         |
| `extras_selection` | JSONB       | ✅       | -                             | ⚠️ Geen schema validatie         |
| `payment_method`   | TEXT        | ❌       | -                             | ⚠️ Geen CHECK constraint         |
| `booking_status`   | TEXT        | ❌       | -                             | ⚠️ Geen CHECK constraint         |
| `payment_status`   | TEXT        | ❌       | -                             | ⚠️ Geen CHECK constraint         |
| `created_at`       | TIMESTAMPTZ | ❌       | DEFAULT now()                 | ✅                               |
| `updated_at`       | TIMESTAMPTZ | ❌       | DEFAULT now()                 | ⚠️ Geen trigger                  |

**Issues:**

- ❌ Geen CHECK constraints op `payment_method` (moet "full" of "deposit" zijn)
- ❌ Geen CHECK constraints op `booking_status` (moet "pending", "confirmed", "cancelled" zijn)
- ❌ Geen CHECK constraints op `payment_status` (moet "unpaid", "awaiting_payment", "deposit_paid", "paid", "failed" zijn)
- ❌ Geen CHECK constraints op `pilgrims_count` (moet > 0 zijn)
- ❌ Geen CHECK constraints op amount kolommen (moet >= 0 zijn)
- ❌ Geen trigger voor `updated_at` auto-update
- ⚠️ JSONB kolommen hebben geen database-level validatie

#### `booking_pilgrims`

| Kolom                | Type        | Nullable | Constraints                            | Opmerkingen              |
| -------------------- | ----------- | -------- | -------------------------------------- | ------------------------ |
| `id`                 | UUID        | ❌       | PK, DEFAULT gen_random_uuid()          | ✅                       |
| `booking_id`         | UUID        | ❌       | FK → bookings.id                       | ✅                       |
| `pilgrim_id`         | UUID        | ✅       | FK → pilgrims.id                       | ✅                       |
| `type`               | TEXT        | ❌       | CHECK (type IN ('main', 'additional')) | ✅                       |
| `first_name`         | TEXT        | ❌       | -                                      | ✅                       |
| `last_name`          | TEXT        | ❌       | -                                      | ✅                       |
| `birthdate`          | DATE        | ✅       | -                                      | ✅                       |
| `gender`             | TEXT        | ✅       | -                                      | ⚠️ Geen CHECK constraint |
| `email`              | TEXT        | ✅       | -                                      | ⚠️ Geen email validatie  |
| `phone`              | TEXT        | ✅       | -                                      | ✅                       |
| `preferred_roomtype` | TEXT        | ✅       | -                                      | ⚠️ Geen CHECK constraint |
| `created_at`         | TIMESTAMPTZ | ❌       | DEFAULT now()                          | ✅                       |
| `updated_at`         | TIMESTAMPTZ | ❌       | DEFAULT now()                          | ⚠️ Geen trigger          |

**Issues:**

- ❌ Geen CHECK constraint op `gender` (moet "man" of "vrouw" zijn, of NULL)
- ❌ Geen CHECK constraint op `preferred_roomtype` (moet "1-persoons", "2-persoons", etc. zijn)
- ❌ Geen trigger voor `updated_at` auto-update
- ⚠️ Geen UNIQUE constraint op `(booking_id, type)` voor main booker (kan meerdere main bookers?)

#### `booking_payments`

| Kolom                        | Type        | Nullable | Constraints                                 | Opmerkingen                      |
| ---------------------------- | ----------- | -------- | ------------------------------------------- | -------------------------------- |
| `id`                         | UUID        | ❌       | PK, DEFAULT gen_random_uuid()               | ✅                               |
| `booking_id`                 | UUID        | ❌       | FK → bookings.id                            | ✅                               |
| `amount`                     | NUMERIC     | ❌       | -                                           | ⚠️ Geen CHECK constraint (>= 0?) |
| `currency`                   | TEXT        | ❌       | DEFAULT 'EUR'                               | ⚠️ Geen CHECK constraint         |
| `payment_type`               | TEXT        | ❌       | CHECK (IN ('full', 'deposit', 'remainder')) | ✅                               |
| `stripe_payment_intent_id`   | TEXT        | ✅       | -                                           | ⚠️ Geen UNIQUE constraint        |
| `stripe_checkout_session_id` | TEXT        | ✅       | -                                           | ⚠️ Geen UNIQUE constraint        |
| `stripe_charge_id`           | TEXT        | ✅       | -                                           | ⚠️ Geen UNIQUE constraint        |
| `stripe_status`              | TEXT        | ✅       | -                                           | ⚠️ Geen CHECK constraint         |
| `application_fee_amount`     | NUMERIC     | ✅       | -                                           | ⚠️ Geen CHECK constraint (>= 0?) |
| `created_at`                 | TIMESTAMPTZ | ❌       | DEFAULT now()                               | ✅                               |

**Issues:**

- ❌ Geen CHECK constraint op `amount` (moet >= 0 zijn)
- ❌ Geen CHECK constraint op `currency` (moet ISO 4217 zijn)
- ❌ Geen CHECK constraint op `stripe_status` (moet "initiated", "paid", "failed", etc. zijn)
- ❌ Geen UNIQUE constraint op Stripe IDs (voorkomt duplicate payments)
- ⚠️ Geen `updated_at` kolom (maar wel nodig voor tracking)

#### `booking_notes`

| Kolom        | Type        | Nullable | Constraints                   | Opmerkingen     |
| ------------ | ----------- | -------- | ----------------------------- | --------------- |
| `id`         | UUID        | ❌       | PK, DEFAULT gen_random_uuid() | ✅              |
| `booking_id` | UUID        | ❌       | FK → bookings.id              | ✅              |
| `user_id`    | UUID        | ❌       | FK → users.id                 | ✅              |
| `note_text`  | TEXT        | ❌       | -                             | ✅              |
| `created_at` | TIMESTAMPTZ | ❌       | DEFAULT now()                 | ✅              |
| `updated_at` | TIMESTAMPTZ | ❌       | DEFAULT now()                 | ⚠️ Geen trigger |

**Issues:**

- ❌ Geen trigger voor `updated_at` auto-update

#### `organisation_sequences`

| Kolom                    | Type        | Nullable | Constraints              | Opmerkingen                      |
| ------------------------ | ----------- | -------- | ------------------------ | -------------------------------- |
| `organisatie_id`         | UUID        | ❌       | PK, FK → organisaties.id | ✅                               |
| `current_booking_number` | INTEGER     | ❌       | DEFAULT 0                | ⚠️ Geen CHECK constraint (>= 0?) |
| `created_at`             | TIMESTAMPTZ | ❌       | DEFAULT now()            | ✅                               |
| `updated_at`             | TIMESTAMPTZ | ❌       | DEFAULT now()            | ✅ Trigger aanwezig              |

**Issues:**

- ⚠️ Geen CHECK constraint op `current_booking_number` (moet >= 0 zijn)

### 1.2 Ontbrekende Tabel: `booking_completion_tokens`

**⚠️ KRITIEK:** Deze tabel wordt gebruikt in code maar bestaat NIET in migraties!

**Gebruikt in:**

- `booking-checkout/index.ts` (regel 214-221)
- `booking-complete/index.ts` (regel 49-83)
- `webhook-stripe/index.ts` (regel 203-229)

**Vereist Schema:**

```sql
CREATE TABLE IF NOT EXISTS booking_completion_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    token TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE INDEX idx_booking_completion_tokens_token ON booking_completion_tokens(token);
CREATE INDEX idx_booking_completion_tokens_booking_id ON booking_completion_tokens(booking_id);
```

### 1.3 Aangepaste Bestaande Tabellen

#### `organisaties`

- ✅ `stripe_account_id` (TEXT, nullable)
- ✅ `application_fee_percentage` (NUMERIC?, nullable) - **⚠️ Type niet duidelijk in migratie**

#### `room_type_counts`

- ✅ `price_per_person` (NUMERIC, nullable)
- ✅ `is_bookable` (BOOLEAN, DEFAULT true)
- ✅ `price_label` (TEXT, nullable)

#### `pilgrims`

- ✅ Meerdere kolommen nullable gemaakt (correct voor booking flow)

---

## 2. Type Definitions Analyse

### 2.1 `booking.types.ts`

#### Booking Status Types

```typescript
export type BookingStatus = 'pending' | 'confirmed' | 'cancelled';
export type PaymentStatus = 'unpaid' | 'awaiting_payment' | 'deposit_paid' | 'paid' | 'failed';
```

**Issues:**

- ⚠️ Database heeft geen CHECK constraints die deze types afdwingen
- ⚠️ Type mismatch: `PaymentStatus` heeft "deposit_paid" maar database `booking_status` heeft dit niet

#### Room Selection Types

```typescript
export interface BookingRoomSelectionItem {
  room_type_count_id: string;
  room_type_label: string;
  quantity: number;
  occupancy: number;
}
```

**Issues:**

- ⚠️ `occupancy` wordt gebruikt in price calculation maar komt uit `room_availability.max_occupancy`
- ⚠️ Type mismatch: `room_type_count_id` is UUID in schema, maar wordt als string gebruikt

#### Gender Types

```typescript
export type BookingGender = 'man' | 'vrouw';
```

**Issues:**

- ⚠️ Database `booking_pilgrims.gender` heeft geen CHECK constraint
- ⚠️ Database `pilgrims.geslacht` heeft waarschijnlijk CHECK constraint, maar moet gecontroleerd worden

### 2.2 Type Consistency Issues

| Type                 | Database                     | TypeScript | Consistent?                    |
| -------------------- | ---------------------------- | ---------- | ------------------------------ |
| `BookingStatus`      | TEXT (geen CHECK)            | Union type | ❌ Nee                         |
| `PaymentStatus`      | TEXT (geen CHECK)            | Union type | ❌ Nee                         |
| `BookingGender`      | TEXT (geen CHECK)            | Union type | ❌ Nee                         |
| `room_type_count_id` | UUID                         | string     | ⚠️ Acceptabel (UUID is string) |
| `occupancy`          | NUMERIC in room_availability | number     | ✅ Ja                          |

---

## 3. Zod Schema Validatie Analyse

### 3.1 `booking.schemas.ts`

#### BookingRoomSelectionItemSchema

```typescript
z.object({
  room_type_count_id: z.string().uuid(),
  room_type_label: z.string().min(1),
  quantity: z.number().int().positive(),
  occupancy: z.number().int().positive(),
});
```

**Issues:**

- ✅ UUID validatie aanwezig
- ✅ Positive number validatie aanwezig
- ⚠️ `occupancy` wordt niet gevalideerd tegen `room_availability.max_occupancy`

#### MainBookerSchema

```typescript
z.object({
  gender: z.string().min(1, 'Gender is required'),
  first_name: z.string().min(1),
  last_name: z.string().min(1),
  email: z.string().email(),
  // ...
});
```

**Issues:**

- ✅ Gender is required (correct)
- ⚠️ Gender wordt niet gevalideerd tegen "man" | "vrouw" (alleen `.min(1)`)
- ✅ Email validatie aanwezig

#### BookingCreateInputSchema

```typescript
z.object({
  trip_id: z.string().uuid(),
  organisation_id: z.string().uuid(),
  room_selection: BookingRoomSelectionSchema,
  extras_selection: BookingExtraSelectionSchema.optional(),
  pilgrims_count: z.number().int().positive(),
  payment_method: z.enum(['full', 'deposit']),
  main_booker: MainBookerSchema,
});
```

**Issues:**

- ✅ UUID validaties aanwezig
- ⚠️ Geen validatie dat `pilgrims_count` overeenkomt met som van `room_selection.quantity`
- ⚠️ Geen validatie dat `trip_id` en `organisation_id` bij elkaar horen
- ⚠️ Geen validatie dat room types bestaan en bookable zijn

#### BookingCompleteInputSchema

```typescript
z.object({
  token: z.string().min(1),
  pilgrims: z.array(PilgrimDataSchema),
});
```

**Issues:**

- ⚠️ Token wordt alleen op lengte gecontroleerd, niet op format
- ⚠️ Geen validatie dat aantal pilgrims overeenkomt met `booking.pilgrims_count`

### 3.2 Ontbrekende Validaties

1. ❌ Cross-field validatie: `pilgrims_count` vs `room_selection` quantities
2. ❌ Cross-table validatie: `trip_id` vs `organisation_id` relatie
3. ❌ Business rule validatie: room types moeten bookable zijn
4. ❌ Token format validatie (moet base64url zijn)
5. ❌ Gender enum validatie (moet "man" of "vrouw" zijn)

---

## 4. Utility Functions Analyse

### 4.1 `price.utils.ts`

#### `calculatePrice()`

- ✅ Pure function (geen side effects)
- ✅ Correcte afronding (2 decimalen)
- ⚠️ Geen validatie dat `roomSelection` niet leeg is
- ⚠️ Geen validatie dat `depositPercentage` tussen 0-100 is

**Issues:**

- ❌ Geen validatie op input parameters
- ❌ Geen error handling voor edge cases (bijv. negatieve prijzen)

### 4.2 `config.utils.ts`

#### `mergeBookingSettings()`

- ✅ Correcte override logica
- ⚠️ Gebruikt `any` types (geen type safety)
- ⚠️ Geen validatie dat input objecten geldig zijn

**Issues:**

- ❌ Geen type safety (gebruikt `any`)
- ❌ Geen validatie dat settings objecten geldig zijn

### 4.3 `bookingNumber.utils.ts`

#### `generateBookingNumberForOrganisation()`

- ✅ Atomische increment via RPC
- ✅ Retry logica voor sequence creation
- ✅ Input validatie aanwezig
- ⚠️ Geen validatie dat `tripCode` bestaat in database

**Issues:**

- ⚠️ Geen validatie dat trip bestaat
- ⚠️ Geen rate limiting (kan misbruikt worden)

### 4.4 `gender.utils.ts`

#### `normalizeGender()`

- ✅ Correcte normalisatie
- ✅ Error handling
- ⚠️ Geen validatie dat input niet null/undefined is (wordt wel gegooid)

**Issues:**

- ✅ Goed geïmplementeerd

### 4.5 `token.utils.ts`

#### `generateBookingCompletionToken()`

- ✅ Secure random generation
- ✅ URL-safe base64
- ✅ 32+ characters

**Issues:**

- ✅ Goed geïmplementeerd

#### `getBookingCompletionExpiryDate()`

- ✅ 14 dagen expiry (zoals gespecificeerd)

**Issues:**

- ✅ Goed geïmplementeerd

### 4.6 `stripeFees.ts`

#### `calculateApplicationFee()`

- ✅ Correcte berekening
- ✅ Cents conversie
- ⚠️ Geen validatie dat percentage tussen 0-100 is

**Issues:**

- ⚠️ Geen input validatie

### 4.7 `stripeClient.ts`

#### `getStripeClient()`

- ✅ Environment variable check
- ✅ Correcte API version

**Issues:**

- ✅ Goed geïmplementeerd

#### `createCheckoutSession()`

- ✅ Correcte Stripe Connect implementatie
- ✅ Application fee handling
- ⚠️ Geen validatie dat `connectedAccountId` bestaat

**Issues:**

- ⚠️ Geen validatie dat connected account bestaat

### 4.8 `booking.queries.ts`

**Issues:**

- ⚠️ Alle functies gebruiken `any` types (geen type safety)
- ⚠️ Geen transaction support voor multi-step operations
- ⚠️ Geen error recovery mechanismen

---

## 5. Edge Functions Analyse

### 5.1 `booking-public-config`

**Endpoint:** `GET /api/booking/public/[org-slug]/[trip-slug]`

**Functionaliteit:**

- ✅ Slug parsing
- ✅ Organisation lookup (fallback naar bedrijfsnaam)
- ✅ Trip lookup (fallback naar reiscode/reisnaam)
- ✅ Settings merging
- ✅ Room types ophalen
- ✅ Occupancy uit `room_availability` (correct!)

**Issues:**

- ⚠️ Geen caching (kan performance issues geven)
- ⚠️ Geen rate limiting
- ⚠️ Geen validatie dat slug uniek is (kan meerdere matches geven)
- ❌ Geen validatie dat trip bij organisatie hoort (wordt wel gecheckt, maar kan beter)

### 5.2 `booking-calculate`

**Endpoint:** `POST /api/booking/calculate`

**Status:** ❌ **NIET GEÏMPLEMENTEERD** (alleen skeleton)

**Issues:**

- ❌ Volledige implementatie ontbreekt
- ❌ Alle TODO's zijn nog aanwezig

### 5.3 `booking-create`

**Endpoint:** `POST /api/booking/create`

**Functionaliteit:**

- ✅ Input validatie
- ✅ Trip validatie
- ✅ Organisation validatie
- ✅ Booking number generatie
- ✅ Booking_pilgrims aanmaken
- ✅ Correcte quantity berekening (som, niet occupancy × quantity)

**Issues:**

- ⚠️ Geen validatie dat room types bookable zijn
- ⚠️ Geen validatie dat trip bookable is (flags check)
- ⚠️ Geen transaction (kan partial state achterlaten)
- ⚠️ Geen idempotency key
- ❌ Prijsberekening gebruikt tijdelijke waarden (0)

### 5.4 `booking-checkout`

**Endpoint:** `POST /api/booking/[booking_id]/checkout`

**Functionaliteit:**

- ✅ Booking status validatie
- ✅ Payment status validatie
- ✅ Trip flags validatie (enableBookingUrl, tripIsBookable, isSoldOut)
- ✅ Prijsherberekening
- ✅ Application fee berekening
- ✅ Stripe Checkout Session
- ✅ Completion token generatie
- ✅ Afterfill invite email

**Issues:**

- ⚠️ Geen idempotency check (kan dubbele checkout sessions maken)
- ⚠️ Geen validatie dat booking niet al betaald is (wordt wel gecheckt, maar kan race condition zijn)
- ⚠️ Geen transaction (kan partial state achterlaten)
- ⚠️ Token wordt aangemaakt vóór betaling (moet na betaling?)

### 5.5 `webhook-stripe`

**Endpoint:** `POST /api/webhooks/stripe`

**Functionaliteit:**

- ✅ Signature verificatie
- ✅ Event handling (completed, failed)
- ✅ Idempotency check (payment_status check)
- ✅ Booking status updates
- ✅ Payment record updates
- ✅ Completion token generatie
- ✅ Confirmation email

**Issues:**

- ⚠️ Geen transaction (kan partial state achterlaten)
- ⚠️ Geen retry mechanisme voor failed operations
- ⚠️ Geen logging van webhook events voor audit trail
- ⚠️ Geen validatie dat booking bestaat voordat updates worden gedaan

### 5.6 `booking-complete`

**Endpoint:** `POST /api/booking/[booking_id]/complete`

**Functionaliteit:**

- ✅ Token validatie (exists, not expired, not used)
- ✅ Booking validatie
- ✅ Pilgrims validatie
- ✅ Gender normalisatie
- ✅ Pilgrims aanmaken/updaten
- ✅ Trip_pilgrims aanmaken
- ✅ Token markeren als gebruikt

**Issues:**

- ⚠️ Geen transaction (kan partial state achterlaten)
- ⚠️ Geen validatie dat booking confirmed is (kan incomplete booking completeren?)
- ⚠️ Geen validatie dat aantal pilgrims overeenkomt
- ⚠️ Geen idempotency check (kan dubbele trip_pilgrims maken bij retry)
- ⚠️ Email ophalen logica is complex (meerdere queries)

---

## 6. Dependency Map

### 6.1 Flow Dependencies

```
booking-public-config
  ├─> organization_booking_settings
  ├─> trip_booking_settings
  ├─> trips
  ├─> organisaties
  ├─> trip_accommodations
  ├─> room_type_counts
  ├─> room_availability
  └─> mergeBookingSettings()

booking-calculate
  └─> ❌ NIET GEÏMPLEMENTEERD

booking-create
  ├─> trips (reiscode)
  ├─> organisaties
  ├─> bookings (INSERT)
  ├─> booking_pilgrims (INSERT)
  ├─> organisation_sequences (via RPC)
  ├─> generateBookingNumberForOrganisation()
  └─> normalizeGender()

booking-checkout
  ├─> bookings (SELECT, UPDATE)
  ├─> booking_payments (INSERT)
  ├─> booking_completion_tokens (INSERT)
  ├─> booking_pilgrims (SELECT)
  ├─> organization_booking_settings
  ├─> trip_booking_settings
  ├─> organisaties (stripe_account_id)
  ├─> calculatePrice()
  ├─> mergeBookingSettings()
  ├─> generateBookingCompletionToken()
  ├─> createCheckoutSession()
  └─> sendBookingEmail()

webhook-stripe
  ├─> bookings (SELECT, UPDATE)
  ├─> booking_payments (SELECT, INSERT, UPDATE)
  ├─> booking_completion_tokens (SELECT, INSERT)
  ├─> booking_pilgrims (SELECT)
  ├─> verifyWebhookSignature()
  ├─> updateBookingPaymentStatus()
  ├─> updateBookingStatus()
  └─> sendBookingEmail()

booking-complete
  ├─> booking_completion_tokens (SELECT, UPDATE)
  ├─> bookings (SELECT, UPDATE)
  ├─> booking_pilgrims (SELECT, UPDATE)
  ├─> pilgrims (INSERT, UPDATE)
  ├─> trip_pilgrims (INSERT)
  └─> normalizeGender()
```

### 6.2 Cross-Dependencies

**Kritieke Dependencies:**

1. `booking_completion_tokens` wordt gebruikt maar bestaat niet in database
2. `booking-calculate` is niet geïmplementeerd maar wordt mogelijk gebruikt door frontend
3. `booking-create` maakt geen gebruik van `calculatePrice()` (gebruikt tijdelijke waarden)
4. `booking-checkout` herberekent prijs, maar `booking-create` slaat 0 op

---

## 7. Schema Inconsistenties

### 7.1 Database vs TypeScript

| Item                 | Database             | TypeScript     | Consistent?         |
| -------------------- | -------------------- | -------------- | ------------------- |
| `BookingStatus`      | TEXT (geen CHECK)    | Union type     | ❌                  |
| `PaymentStatus`      | TEXT (geen CHECK)    | Union type     | ❌                  |
| `BookingGender`      | TEXT (geen CHECK)    | Union type     | ❌                  |
| `payment_method`     | TEXT (geen CHECK)    | Enum           | ❌                  |
| `deposit_percentage` | INTEGER (geen CHECK) | number \| null | ⚠️ Geen range check |

### 7.2 Missing Constraints

1. ❌ `bookings.booking_status` heeft geen CHECK constraint
2. ❌ `bookings.payment_status` heeft geen CHECK constraint
3. ❌ `bookings.payment_method` heeft geen CHECK constraint
4. ❌ `booking_pilgrims.gender` heeft geen CHECK constraint
5. ❌ `booking_payments.stripe_status` heeft geen CHECK constraint
6. ❌ `booking_payments.currency` heeft geen CHECK constraint
7. ❌ Alle amount kolommen hebben geen CHECK constraint (>= 0)
8. ❌ `deposit_percentage` kolommen hebben geen CHECK constraint (0-100)

### 7.3 Missing Indexes

1. ⚠️ `bookings.booking_number` heeft index (✅)
2. ⚠️ `booking_pilgrims.booking_id` heeft index (✅)
3. ⚠️ `booking_payments.booking_id` heeft index (✅)
4. ❌ `booking_completion_tokens.token` heeft geen index (tabel bestaat niet)
5. ❌ `booking_completion_tokens.booking_id` heeft geen index (tabel bestaat niet)
6. ❌ `bookings.trip_id` + `bookings.organisation_id` composite index ontbreekt

### 7.4 Missing Triggers

1. ❌ `organization_booking_settings.updated_at` auto-update trigger
2. ❌ `trip_booking_settings.updated_at` auto-update trigger
3. ❌ `bookings.updated_at` auto-update trigger
4. ❌ `booking_pilgrims.updated_at` auto-update trigger
5. ❌ `booking_notes.updated_at` auto-update trigger

---

## 8. Ontbrekende Validaties

### 8.1 Input Validatie

1. ❌ Cross-field validatie: `pilgrims_count` vs `room_selection` quantities
2. ❌ Cross-table validatie: `trip_id` vs `organisation_id` relatie
3. ❌ Business rule: room types moeten bookable zijn
4. ❌ Business rule: trip moet bookable zijn (flags)
5. ❌ Token format validatie
6. ❌ Gender enum validatie

### 8.2 Business Logic Validatie

1. ❌ Booking status transitions (state machine)
2. ❌ Payment status transitions
3. ❌ Idempotency checks (meerdere endpoints)
4. ❌ Race condition preventie
5. ❌ Duplicate payment preventie

### 8.3 Data Integriteit

1. ❌ `booking_pilgrims` count moet overeenkomen met `bookings.pilgrims_count`
2. ❌ `trip_pilgrims` count moet overeenkomen met `bookings.pilgrims_count`
3. ❌ `booking_payments` som moet overeenkomen met `bookings.total_amount`
4. ❌ `booking_number` moet uniek zijn (heeft UNIQUE constraint ✅)

---

## 9. Samenvatting Kritieke Issues

### 🔴 Kritiek (Moet gefixt worden)

1. **`booking_completion_tokens` tabel ontbreekt** - Code gebruikt deze tabel maar migratie bestaat niet
2. **`booking-calculate` niet geïmplementeerd** - Skeleton alleen, alle TODO's aanwezig
3. **Geen CHECK constraints op status kolommen** - Database accepteert ongeldige waarden
4. **Geen transaction support** - Multi-step operations kunnen partial state achterlaten
5. **Geen idempotency** - Meerdere endpoints kunnen dubbele acties uitvoeren

### 🟡 Hoog (Moet gecontroleerd worden)

1. **Type safety issues** - Veel `any` types in queries
2. **Missing validaties** - Cross-field en cross-table validaties ontbreken
3. **Missing triggers** - `updated_at` kolommen worden niet automatisch geüpdatet
4. **Missing indexes** - Sommige queries kunnen traag zijn
5. **Race conditions** - Geen locking mechanismen

### 🟢 Medium (Kan later gefixt worden)

1. **Geen caching** - Performance optimalisatie
2. **Geen rate limiting** - Security optimalisatie
3. **Geen audit logging** - Compliance optimalisatie
4. **Geen retry mechanismen** - Reliability optimalisatie

---

**Einde ANALYSE-A**
