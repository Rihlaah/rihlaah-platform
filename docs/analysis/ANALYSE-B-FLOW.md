# ANALYSE-B: End-to-End Flow Trace

**Datum:** 2025-02-24  
**Module:** Rihlaah Booking Module  
**Fase:** 2.9 - End-to-End Validatie & Hardening

---

## 📋 Inhoudsopgave

1. [FLOW 1 - Publieke boekingspagina laden](#flow-1---publieke-boekingspagina-laden)
2. [FLOW 2 - Prijs berekening](#flow-2---prijs-berekening)
3. [FLOW 3 - Boekingsaanmaak](#flow-3---boekingsaanmaak)
4. [FLOW 4 - Checkout en betaling starten](#flow-4---checkout-en-betaling-starten)
5. [FLOW 5 - Stripe webhook verwerking](#flow-5---stripe-webhook-verwerking)
6. [FLOW 6 - After-booking gegevens invullen](#flow-6---after-booking-gegevens-invullen)

---

## FLOW 1 - Publieke boekingspagina laden

**Endpoint:** `GET /api/booking/public/[org-slug]/[trip-slug]`  
**Handler:** `booking-public-config/index.ts`

### Stap-voor-stap trace

#### Stap 1: Request parsing

- **Input:** URL path segments
- **Actie:** Parse `orgSlug` en `tripSlug` uit pathname
- **Validatie:** Check of beide slugs aanwezig zijn
- **Risico:** ⚠️ Geen validatie op slug format (kan speciale karakters bevatten)

#### Stap 2: Organisation lookup

- **Query 1:** `SELECT * FROM organisaties WHERE slug = ? AND status = 'actief'`
- **Fallback:** `SELECT * FROM organisaties WHERE bedrijfsnaam ILIKE ? AND status = 'actief'`
- **Output:** `organisation.id`, `bedrijfsnaam`, `stripe_account_id`, `application_fee_percentage`
- **Risico's:**
  - ❌ Geen UNIQUE constraint op `slug` → kan meerdere matches geven
  - ⚠️ `ilike` kan meerdere organisaties matchen (gebruikt `.maybeSingle()` maar kan onvoorspelbaar zijn)
  - ⚠️ Geen rate limiting → kan brute force worden

#### Stap 3: Trip lookup

- **Query 1:** `SELECT * FROM trips WHERE slug = ? AND organisatie_id = ?`
- **Fallback 1:** `SELECT * FROM trips WHERE reiscode = ? AND organisatie_id = ?`
- **Fallback 2:** `SELECT * FROM trips WHERE reisnaam ILIKE ? AND organisatie_id = ?`
- **Output:** `trip.id`, `reisnaam`, `reiscode`, `startdatum`, `einddatum`, `beschrijving`
- **Risico's:**
  - ❌ `ilike` met `%${tripSlug}%` kan meerdere trips matchen
  - ⚠️ Geen validatie dat trip actief is
  - ⚠️ Geen validatie dat trip in de toekomst is

#### Stap 4: Settings ophalen

- **Query 1:** `SELECT * FROM organization_booking_settings WHERE organisatie_id = ?`
- **Query 2:** `SELECT * FROM trip_booking_settings WHERE trip_id = ?`
- **Validatie:** Minimaal één settings moet bestaan
- **Merging:** `mergeBookingSettings(orgSettings, tripSettings)`
- **Risico's:**
  - ⚠️ Geen validatie dat settings JSONB geldig is
  - ⚠️ Geen caching → elke request doet 2 queries

#### Stap 5: Flags check

- **Check:** `mergedSettings.flags.enableBookingUrl === false` → 404
- **Risico:** ⚠️ Flags worden pas NA settings merge gecheckt (inefficiënt)

#### Stap 6: Accommodations ophalen

- **Query:** `SELECT id FROM trip_accommodations WHERE trip_id = ?`
- **Risico:** ⚠️ Geen error handling als query faalt (alleen console.error)

#### Stap 7: Room types ophalen

- **Query:** `SELECT * FROM room_type_counts WHERE accommodation_id IN (...) AND is_bookable = true`
- **Output:** `id`, `room_type`, `price_per_person`, `is_bookable`, `price_label`, `count`
- **Risico's:**
  - ⚠️ Geen validatie dat `price_per_person` niet NULL is
  - ⚠️ Geen validatie dat `count` > 0 is

#### Stap 8: Occupancy ophalen

- **Query:** `SELECT room_type, max_occupancy FROM room_availability WHERE accommodation_id IN (...) AND is_available = true`
- **Mapping:** Build `Map<room_type, max_occupancy>`
- **Risico's:**
  - ⚠️ Gebruikt eerste occurrence per room_type (kan inconsistent zijn als verschillende accommodations verschillende max_occupancy hebben)
  - ⚠️ Geen validatie dat alle room_types een occupancy hebben
  - ⚠️ Warning wordt gelogd maar flow gaat door met `null`

#### Stap 9: Response bouwen

- **Output:** JSON met organisation, trip, roomtypes, extras, settings
- **Risico:** ⚠️ Geen validatie dat alle required fields aanwezig zijn

### Database Queries Overzicht

| Stap | Query                           | Type   | Performance                |
| ---- | ------------------------------- | ------ | -------------------------- |
| 2    | `organisaties` (slug)           | SELECT | ⚠️ Geen index op slug      |
| 2    | `organisaties` (bedrijfsnaam)   | SELECT | ⚠️ ILIKE is traag          |
| 3    | `trips` (slug)                  | SELECT | ⚠️ Geen index op slug      |
| 3    | `trips` (reiscode)              | SELECT | ✅ Index op reiscode       |
| 3    | `trips` (reisnaam)              | SELECT | ⚠️ ILIKE is traag          |
| 4    | `organization_booking_settings` | SELECT | ✅ Index op organisatie_id |
| 4    | `trip_booking_settings`         | SELECT | ✅ Index op trip_id        |
| 6    | `trip_accommodations`           | SELECT | ✅ Index op trip_id        |
| 7    | `room_type_counts`              | SELECT | ⚠️ IN query kan traag zijn |
| 8    | `room_availability`             | SELECT | ⚠️ IN query kan traag zijn |

**Totaal:** 10 queries per request (geen caching)

### Edge Cases

1. **Meerdere organisaties met zelfde slug** → Eerste match wordt gebruikt (onvoorspelbaar)
2. **Meerdere trips met zelfde slug** → Eerste match wordt gebruikt (onvoorspelbaar)
3. **Geen accommodations** → `roomTypes = []` (geen error)
4. **Geen room types** → `roomtypes = []` (geen error)
5. **Geen availability data** → `occupancy = null` (warning gelogd)
6. **Inconsistente occupancy** → Eerste waarde wordt gebruikt (kan incorrect zijn)

### Race Conditions

- ⚠️ Geen race conditions (read-only endpoint)

### Ontbrekende Validaties

1. ❌ Slug format validatie
2. ❌ UNIQUE constraint op slugs
3. ❌ Trip status validatie (actief/inactief)
4. ❌ Trip datum validatie (toekomst)
5. ❌ Room type price validatie (niet NULL, >= 0)
6. ❌ Occupancy consistency check

### Verbeterpunten

1. ✅ **Caching toevoegen** (Redis/Memory cache voor settings)
2. ✅ **UNIQUE constraints** op slugs
3. ✅ **Indexes** op slug kolommen
4. ✅ **Rate limiting** toevoegen
5. ✅ **Occupancy consistency** check (waarschuw als verschillende waarden)
6. ✅ **Error handling** verbeteren (niet alleen console.error)

---

## FLOW 2 - Prijs berekening

**Endpoint:** `POST /api/booking/calculate`  
**Handler:** `booking-calculate/index.ts`

### Status: ❌ **NIET GEÏMPLEMENTEERD**

**Alle TODO's zijn nog aanwezig:**

- ❌ Validate trip and organisation belong together
- ❌ Get room prices from room_type_counts
- ❌ Get applicable extras config
- ❌ Calculate rooms_amount
- ❌ Calculate extras_amount
- ❌ Calculate total_amount
- ❌ Get deposit settings
- ❌ Calculate deposit_amount

### Verwachte Flow (gebaseerd op booking-checkout)

#### Stap 1: Input validatie

- **Schema:** `BookingCalculateInputSchema`
- **Validatie:** UUID format, positive numbers, enum values

#### Stap 2: Trip/Organisation verificatie

- **Query:** `SELECT * FROM trips WHERE id = ? AND organisatie_id = ?`
- **Risico:** ⚠️ Moet geïmplementeerd worden

#### Stap 3: Settings ophalen

- **Queries:** Zelfde als FLOW 1 (stap 4)
- **Merging:** `mergeBookingSettings()`

#### Stap 4: Room prices ophalen

- **Query:** `SELECT * FROM room_type_counts WHERE id IN (room_type_count_ids)`
- **Mapping:** Build price map
- **Risico:** ⚠️ Geen validatie dat alle room types bestaan

#### Stap 5: Price calculation

- **Function:** `calculatePrice(roomSelection, extrasSelection, depositEnabled, depositPercentage)`
- **Formula:** `roomsAmount = Σ(quantity × unit_price_per_person × occupancy)`
- **Risico's:**
  - ⚠️ Geen validatie dat `unit_price_per_person` niet NULL is
  - ⚠️ Geen validatie dat `occupancy` niet NULL is
  - ⚠️ Geen validatie dat prijzen >= 0 zijn

#### Stap 6: Response

- **Output:** `{ roomsAmount, extrasAmount, totalAmount, depositAmount }`

### Kritieke Issues

1. ❌ **Volledige implementatie ontbreekt**
2. ❌ **Geen validatie dat trip bij organisatie hoort**
3. ❌ **Geen validatie dat room types bookable zijn**
4. ❌ **Geen validatie dat room types bestaan**
5. ❌ **Geen error handling**

### Verbeterpunten

1. ✅ **Implementeer volledige flow** (zie booking-checkout als referentie)
2. ✅ **Voeg trip/org verificatie toe**
3. ✅ **Voeg room type validatie toe**
4. ✅ **Voeg error handling toe**

---

## FLOW 3 - Boekingsaanmaak

**Endpoint:** `POST /api/booking/create`  
**Handler:** `booking-create/index.ts`

### Stap-voor-stap trace

#### Stap 1: Input validatie

- **Schema:** `BookingCreateInputSchema.parse(body)`
- **Validatie:**
  - ✅ UUID format
  - ✅ Positive numbers
  - ✅ Enum values
  - ✅ Email format
  - ✅ Gender required
- **Risico:** ⚠️ Geen validatie dat gender "man" of "vrouw" is (alleen `.min(1)`)

#### Stap 2: Gender normalisatie

- **Function:** `normalizeGender(validated.main_booker.gender)`
- **Output:** `"man"` of `"vrouw"`
- **Risico:** ⚠️ Error wordt gegooid maar niet specifiek afgehandeld

#### Stap 3: Trip verificatie

- **Query:** `SELECT id, reiscode, organisatie_id FROM trips WHERE id = ?`
- **Validatie:** Trip moet bestaan
- **Validatie:** `trip.organisatie_id === validated.organisation_id`
- **Risico:** ✅ Goed geïmplementeerd

#### Stap 4: Pilgrims count validatie

- **Berekening:** `totalPilgrimsFromRooms = Σ(room.quantity)`
- **Validatie:** `totalPilgrimsFromRooms === validated.pilgrims_count`
- **Validatie:** `totalPilgrimsFromRooms >= 1`
- **Risico:** ✅ Goed geïmplementeerd

#### Stap 5: Booking number generatie

- **Function:** `generateBookingNumberForOrganisation(supabase, organisationId, tripCode)`
- **RPC Call:** `increment_booking_number(p_organisatie_id)`
- **RPC Logic:**
  1. `SELECT current_booking_number FROM organisation_sequences WHERE organisatie_id = ? FOR UPDATE`
  2. `UPDATE organisation_sequences SET current_booking_number = current_booking_number + 1`
  3. Return new value
- **Format:** `BOOKING-{sanitizedTripCode}-{paddedIncrement}`
- **Risico's:**
  - ✅ Atomische increment (SELECT FOR UPDATE)
  - ⚠️ Retry logica voor sequence creation (kan race condition hebben)
  - ⚠️ Geen validatie dat tripCode bestaat

#### Stap 6: Booking INSERT

- **Query:** `INSERT INTO bookings (...) VALUES (...)`
- **Data:**
  - `booking_number`: gegenereerd
  - `booking_status`: "pending"
  - `payment_status`: "unpaid"
  - `total_amount`: **0** (tijdelijke waarde!)
  - `rooms_amount`: **0** (tijdelijke waarde!)
  - `extras_amount`: **0** (tijdelijke waarde!)
- **Risico's:**
  - ❌ **KRITIEK:** Prijzen zijn 0 (moet later berekend worden)
  - ⚠️ Geen transaction → als booking_pilgrims INSERT faalt, blijft booking staan
  - ⚠️ Geen idempotency check

#### Stap 7: Booking_pilgrims INSERT

- **Berekening:**
  - Main booker: 1 record
  - Additional: `Σ(room.quantity) - 1` records
- **Query:** `INSERT INTO booking_pilgrims (...) VALUES (...), (...), ...`
- **Data:**
  - Main booker: volledige data
  - Additional: lege data (wordt later ingevuld)
- **Risico's:**
  - ⚠️ Geen transaction → als dit faalt, blijft booking zonder pilgrims
  - ⚠️ Geen validatie dat aantal records overeenkomt met `pilgrims_count`

#### Stap 8: Response

- **Output:** `{ ok: true, booking: { id, booking_number, status, payment_status, created_at } }`

### Database Queries Overzicht

| Stap | Query                      | Type   | Transaction?  |
| ---- | -------------------------- | ------ | ------------- |
| 3    | `trips`                    | SELECT | ❌            |
| 5    | `increment_booking_number` | RPC    | ✅ (atomisch) |
| 6    | `bookings`                 | INSERT | ❌            |
| 7    | `booking_pilgrims`         | INSERT | ❌            |

**Totaal:** 4 database operaties (geen transaction wrapper)

### Edge Cases

1. **Trip bestaat niet** → 404 (goed afgehandeld)
2. **Trip hoort niet bij organisatie** → 400 (goed afgehandeld)
3. **Pilgrims count mismatch** → 400 (goed afgehandeld)
4. **Sequence bestaat niet** → Retry met INSERT (kan race condition hebben)
5. **Booking INSERT faalt** → 500 (goed afgehandeld)
6. **Booking_pilgrims INSERT faalt** → 500 (maar booking blijft staan!)

### Race Conditions

1. ⚠️ **Sequence creation race condition:**
   - Twee requests tegelijk → beide proberen sequence te maken
   - Eén faalt met 23505 (unique violation) → wordt genegeerd
   - Beide retry increment → beide krijgen zelfde nummer? (NEE, RPC is atomisch)
   - **Conclusie:** ✅ Veilig (RPC is atomisch)

2. ⚠️ **Booking number duplicate:**
   - Twee requests met zelfde tripCode → beide krijgen zelfde increment
   - Format: `BOOKING-{tripCode}-{increment}`
   - **Risico:** ⚠️ Als twee verschillende trips zelfde reiscode hebben → duplicate booking numbers
   - **Mitigatie:** ✅ `booking_number` heeft UNIQUE constraint

3. ⚠️ **Partial state bij failure:**
   - Booking INSERT succes → booking_pilgrims INSERT faalt
   - **Risico:** ❌ Booking blijft staan zonder pilgrims
   - **Mitigatie:** ❌ Geen transaction

### Ontbrekende Validaties

1. ❌ Room types bestaan en zijn bookable
2. ❌ Trip is bookable (flags check)
3. ❌ Trip is niet sold out
4. ❌ Gender enum validatie (alleen `.min(1)`)
5. ❌ Email uniekheid per organisatie
6. ❌ Prijsberekening (gebruikt 0)

### Verbeterpunten

1. ✅ **Transaction wrapper** toevoegen (BEGIN ... COMMIT)
2. ✅ **Prijsberekening** implementeren (niet 0)
3. ✅ **Room type validatie** toevoegen
4. ✅ **Trip flags check** toevoegen
5. ✅ **Idempotency key** toevoegen
6. ✅ **Gender enum validatie** in schema

---

## FLOW 4 - Checkout en betaling starten

**Endpoint:** `POST /api/booking/[booking_id]/checkout`  
**Handler:** `booking-checkout/index.ts`

### Stap-voor-stap trace

#### Stap 1: Input validatie

- **Schema:** `BookingCheckoutInputSchema.parse(body)`
- **Validatie:** UUID format, enum values

#### Stap 2: Booking ophalen

- **Query:** `SELECT * FROM bookings WHERE id = ?`
- **Function:** `getBookingById(supabase, booking_id)`
- **Risico:** ⚠️ Geen validatie dat booking bestaat (wordt gegooid als error)

#### Stap 3: Booking status validatie

- **Check:** `booking.booking_status === "pending"`
- **Check:** `booking.payment_status === "unpaid"`
- **Risico:** ⚠️ Race condition mogelijk (tussen check en update)

#### Stap 4: Settings ophalen

- **Queries:** Zelfde als FLOW 1 (stap 4)
- **Merging:** `mergeBookingSettings()`

#### Stap 5: Flags validatie

- **Check:** `enableBookingUrl === true` → 404
- **Check:** `tripIsBookable === true` → 409
- **Check:** `isSoldOut === false` → 409
- **Risico:** ✅ Goed geïmplementeerd

#### Stap 6: Prijsherberekening

- **Input:** `booking.room_selection`, `booking.extras_selection`
- **Function:** `calculatePrice(roomSelection, extrasSelection, depositEnabled, depositPercentage)`
- **Output:** `{ roomsAmount, extrasAmount, totalAmount, depositAmount }`
- **Risico's:**
  - ⚠️ Gebruikt `booking.room_selection` (kan verouderd zijn)
  - ⚠️ Geen validatie dat prijzen overeenkomen met `booking.total_amount`
  - ⚠️ Geen validatie dat room types nog bookable zijn

#### Stap 7: Payment amount bepalen

- **Logic:** `payment_method === "deposit" ? depositAmount : totalAmount`
- **Risico:** ⚠️ Geen validatie dat `depositAmount` niet NULL is als deposit gekozen is

#### Stap 8: Organisation Stripe account

- **Query:** `SELECT stripe_account_id, application_fee_percentage FROM organisaties WHERE id = ?`
- **Function:** `getOrganisationWithStripe()`
- **Validatie:** `stripe_account_id` moet bestaan
- **Risico:** ✅ Goed geïmplementeerd

#### Stap 9: Application fee berekening

- **Function:** `getOrganisationApplicationFeePercentage()`
- **Function:** `calculateApplicationFee({ totalAmount, applicationFeePercentage })`
- **Output:** Fee in cents
- **Risico:** ⚠️ Geen validatie dat percentage tussen 0-100 is

#### Stap 10: Main booker ophalen

- **Query:** `SELECT email, first_name, last_name FROM booking_pilgrims WHERE booking_id = ? AND type = 'main'`
- **Risico:** ⚠️ Geen validatie dat main booker bestaat

#### Stap 11: Completion token generatie

- **Function:** `generateBookingCompletionToken()` → 32 char base64url
- **Function:** `getBookingCompletionExpiryDate()` → +14 dagen
- **Risico:** ✅ Goed geïmplementeerd

#### Stap 12: Stripe Checkout Session

- **Function:** `createCheckoutSession(stripe, connectedAccountId, params)`
- **Stripe API:** `stripe.checkout.sessions.create()`
- **Metadata:** `{ booking_id, organisation_id, user_email }`
- **Risico's:**
  - ⚠️ Geen idempotency key → kan dubbele sessions maken
  - ⚠️ Geen validatie dat connected account bestaat
  - ⚠️ Geen error handling voor Stripe API failures

#### Stap 13: Booking_payment INSERT

- **Query:** `INSERT INTO booking_payments (...) VALUES (...)`
- **Data:**
  - `stripe_checkout_session_id`: session.id
  - `stripe_status`: "initiated"
  - `amount`: paymentAmount
  - `application_fee_amount`: fee in EUR
- **Risico's:**
  - ⚠️ Geen transaction → als token INSERT faalt, blijft payment staan
  - ⚠️ Geen UNIQUE constraint op `stripe_checkout_session_id` → kan duplicates

#### Stap 14: Completion token INSERT

- **Query:** `INSERT INTO booking_completion_tokens (...) VALUES (...)`
- **Data:**
  - `booking_id`: booking.id
  - `token`: completionToken
  - `expires_at`: expiryDate
  - `used_at`: null
- **Risico's:**
  - ❌ **KRITIEK:** Tabel bestaat niet in database!
  - ⚠️ Geen UNIQUE constraint op `token` → kan duplicates
  - ⚠️ Geen error handling (alleen console.error)

#### Stap 15: Booking status update

- **Query:** `UPDATE bookings SET payment_status = 'awaiting_payment' WHERE id = ?`
- **Function:** `updateBookingPaymentStatus()`
- **Risico:** ⚠️ Geen transaction → kan inconsistent zijn met payment record

#### Stap 16: Afterfill invite email

- **Function:** `sendBookingEmail({ type: "booking_afterfill_invite", ... })`
- **Risico:** ⚠️ Email failure breekt flow niet (goed)

#### Stap 17: Response

- **Output:** `{ ok: true, url: checkoutSession.url }`

### Database Queries Overzicht

| Stap | Query                           | Type   | Transaction?             |
| ---- | ------------------------------- | ------ | ------------------------ |
| 2    | `bookings`                      | SELECT | ❌                       |
| 4    | `organization_booking_settings` | SELECT | ❌                       |
| 4    | `trip_booking_settings`         | SELECT | ❌                       |
| 8    | `organisaties`                  | SELECT | ❌                       |
| 10   | `booking_pilgrims`              | SELECT | ❌                       |
| 13   | `booking_payments`              | INSERT | ❌                       |
| 14   | `booking_completion_tokens`     | INSERT | ❌ (tabel bestaat niet!) |
| 15   | `bookings`                      | UPDATE | ❌                       |

**Totaal:** 8 database operaties (geen transaction wrapper)

### Edge Cases

1. **Booking niet gevonden** → Error wordt gegooid
2. **Booking niet pending** → 409 (goed afgehandeld)
3. **Payment al initiated** → 409 (goed afgehandeld)
4. **Flags check faalt** → 404/409 (goed afgehandeld)
5. **Stripe account niet geconfigureerd** → 400 (goed afgehandeld)
6. **Stripe API failure** → Error wordt gegooid (geen retry)
7. **Token INSERT faalt** → Warning gelogd, flow gaat door (kan problemen geven)

### Race Conditions

1. ⚠️ **Status check race condition:**
   - Request 1: Check `payment_status === "unpaid"` → true
   - Request 2: Check `payment_status === "unpaid"` → true
   - Request 1: Update → "awaiting_payment"
   - Request 2: Update → "awaiting_payment" (duplicate checkout!)
   - **Mitigatie:** ❌ Geen locking mechanisme

2. ⚠️ **Flags check race condition:**
   - Request 1: Check `isSoldOut === false` → true
   - Organisator: Set `isSoldOut = true`
   - Request 2: Check `isSoldOut === false` → false (maar Request 1 gaat door)
   - **Mitigatie:** ❌ Geen locking mechanisme

3. ⚠️ **Token duplicate:**
   - Twee requests tegelijk → beide genereren token
   - Beide INSERT → één faalt (als UNIQUE constraint bestaat)
   - **Risico:** ⚠️ Tabel bestaat niet, dus geen constraint

### Ontbrekende Validaties

1. ❌ Booking bestaat (wordt gegooid als error)
2. ❌ Room types nog bookable
3. ❌ Prijzen overeenkomst met booking
4. ❌ Deposit amount niet NULL als deposit gekozen
5. ❌ Application fee percentage range (0-100)
6. ❌ Main booker bestaat
7. ❌ Connected account bestaat

### Verbeterpunten

1. ✅ **Transaction wrapper** toevoegen
2. ✅ **Idempotency key** toevoegen (voorkomt dubbele checkouts)
3. ✅ **Optimistic locking** toevoegen (version column)
4. ✅ **Room type validatie** toevoegen
5. ✅ **Prijzen validatie** toevoegen
6. ✅ **Token tabel** aanmaken in database
7. ✅ **UNIQUE constraint** op `stripe_checkout_session_id`

---

## FLOW 5 - Stripe webhook verwerking

**Endpoint:** `POST /api/webhooks/stripe`  
**Handler:** `webhook-stripe/index.ts`

### Stap-voor-stap trace

#### Stap 1: Signature verificatie

- **Input:** `stripe-signature` header, request body
- **Function:** `verifyWebhookSignature(body, signature, webhookSecret)`
- **Stripe API:** `stripe.webhooks.constructEvent()`
- **Risico:** ✅ Goed geïmplementeerd

#### Stap 2: Event routing

- **Switch:** `event.type`
- **Cases:**
  - `checkout.session.completed` → `handleCheckoutSessionCompleted()`
  - `payment_intent.payment_failed` → `handlePaymentFailed()`
  - `charge.refunded` → TODO (niet geïmplementeerd)
  - `charge.dispute.created` → TODO (niet geïmplementeerd)
- **Risico:** ⚠️ Unhandled events worden genegeerd (alleen gelogd)

#### Stap 3: Checkout Session Completed Handler

##### 3.1 Booking ID extractie

- **Source:** `session.metadata.booking_id`
- **Validatie:** Moet aanwezig zijn
- **Risico:** ⚠️ Geen validatie dat booking_id UUID format is

##### 3.2 Booking ophalen

- **Query:** `SELECT * FROM bookings WHERE id = ?`
- **Function:** `getBookingById()`
- **Risico:** ⚠️ Geen error handling als booking niet bestaat

##### 3.3 Idempotency check

- **Check:** `booking.payment_status === "paid"` → skip
- **Risico:** ✅ Goed geïmplementeerd

##### 3.4 Payment record vinden/aanmaken

- **Query:** `SELECT * FROM booking_payments WHERE stripe_checkout_session_id = ?`
- **Logic:**
  - Als bestaat → UPDATE
  - Als niet bestaat → INSERT
- **Risico's:**
  - ⚠️ Geen transaction → kan race condition hebben
  - ⚠️ Geen validatie dat amount overeenkomt

##### 3.5 Booking status updates

- **Query 1:** `UPDATE bookings SET payment_status = 'paid' WHERE id = ?`
- **Query 2:** `UPDATE bookings SET booking_status = 'confirmed' WHERE id = ?`
- **Risico's:**
  - ⚠️ Geen transaction → kan partial state hebben
  - ⚠️ Geen validatie dat status transition geldig is

##### 3.6 Completion token generatie

- **Query:** `SELECT token FROM booking_completion_tokens WHERE booking_id = ? AND used_at IS NULL`
- **Logic:**
  - Als bestaat → gebruik bestaande
  - Als niet bestaat → genereer nieuwe
- **Risico's:**
  - ❌ **KRITIEK:** Tabel bestaat niet!
  - ⚠️ Geen transaction → kan race condition hebben

##### 3.7 Confirmation email

- **Query:** `SELECT email, first_name, last_name FROM booking_pilgrims WHERE booking_id = ? AND type = 'main'`
- **Function:** `sendBookingEmail({ type: "booking_confirmation", ... })`
- **Risico:** ⚠️ Email failure breekt flow niet (goed)

#### Stap 4: Payment Failed Handler

##### 4.1 Payment record vinden

- **Query:** `SELECT booking_id FROM booking_payments WHERE stripe_payment_intent_id = ?`
- **Risico:** ⚠️ Geen error handling als payment niet bestaat

##### 4.2 Payment record update

- **Query:** `UPDATE booking_payments SET stripe_status = 'failed' WHERE id = ?`
- **Function:** `updateBookingPayment()`

##### 4.3 Booking status update

- **Query:** `UPDATE bookings SET payment_status = 'failed' WHERE id = ?`
- **Function:** `updateBookingPaymentStatus()`
- **Risico:** ⚠️ Geen transaction

##### 4.4 Payment failed email

- **Query:** Zelfde als 3.7
- **Function:** `sendBookingEmail({ type: "booking_payment_failed", ... })`

### Database Queries Overzicht

**Checkout Session Completed:**
| Stap | Query | Type | Transaction? |
|------|-------|------|---------------|
| 3.2 | `bookings` | SELECT | ❌ |
| 3.4 | `booking_payments` | SELECT | ❌ |
| 3.4 | `booking_payments` | INSERT/UPDATE | ❌ |
| 3.5 | `bookings` | UPDATE (2x) | ❌ |
| 3.6 | `booking_completion_tokens` | SELECT | ❌ (tabel bestaat niet!) |
| 3.6 | `booking_completion_tokens` | INSERT | ❌ (tabel bestaat niet!) |
| 3.7 | `booking_pilgrims` | SELECT | ❌ |

**Payment Failed:**
| Stap | Query | Type | Transaction? |
|------|-------|------|---------------|
| 4.1 | `booking_payments` | SELECT | ❌ |
| 4.2 | `booking_payments` | UPDATE | ❌ |
| 4.3 | `bookings` | UPDATE | ❌ |
| 4.4 | `booking_pilgrims` | SELECT | ❌ |

### Edge Cases

1. **Invalid signature** → 400 (goed afgehandeld)
2. **Missing booking_id in metadata** → Logged, skipped (kan beter)
3. **Booking niet gevonden** → Error wordt gegooid (kan beter)
4. **Payment al paid** → Skipped (goed afgehandeld)
5. **Payment record niet gevonden** → Nieuwe aangemaakt (kan inconsistent zijn)
6. **Token INSERT faalt** → Warning gelogd (kan problemen geven)
7. **Email failure** → Warning gelogd (goed)

### Race Conditions

1. ⚠️ **Double webhook processing:**
   - Webhook 1: Check `payment_status === "paid"` → false
   - Webhook 2: Check `payment_status === "paid"` → false
   - Webhook 1: Update → "paid"
   - Webhook 2: Update → "paid" (duplicate processing!)
   - **Mitigatie:** ⚠️ Gedeeltelijk (check bestaat, maar geen locking)

2. ⚠️ **Payment record race condition:**
   - Webhook 1: SELECT payment → niet gevonden
   - Webhook 2: SELECT payment → niet gevonden
   - Webhook 1: INSERT payment
   - Webhook 2: INSERT payment → duplicate (als geen UNIQUE constraint)

3. ⚠️ **Token race condition:**
   - Webhook 1: SELECT token → niet gevonden
   - Webhook 2: SELECT token → niet gevonden
   - Webhook 1: INSERT token
   - Webhook 2: INSERT token → duplicate (als geen UNIQUE constraint)

### Ontbrekende Validaties

1. ❌ Booking bestaat (wordt gegooid als error)
2. ❌ Payment amount overeenkomst
3. ❌ Status transition validatie
4. ❌ Metadata validatie (UUID format)

### Verbeterpunten

1. ✅ **Transaction wrapper** toevoegen
2. ✅ **Optimistic locking** toevoegen
3. ✅ **UNIQUE constraints** op Stripe IDs
4. ✅ **Token tabel** aanmaken
5. ✅ **Status transition validatie** toevoegen
6. ✅ **Amount validatie** toevoegen
7. ✅ **Retry mechanisme** voor failed operations

---

## FLOW 6 - After-booking gegevens invullen

**Endpoint:** `POST /api/booking/[booking_id]/complete`  
**Handler:** `booking-complete/index.ts`

### Stap-voor-stap trace

#### Stap 1: Input validatie

- **Schema:** `BookingCompleteInputSchema.parse(body)`
- **Validatie:**
  - ✅ Token string (min 1)
  - ✅ Pilgrims array
  - ✅ Per pilgrim: required fields

#### Stap 2: Token validatie

- **Query:** `SELECT booking_id, used_at, expires_at FROM booking_completion_tokens WHERE token = ?`
- **Validaties:**
  - Token moet bestaan
  - `used_at` moet NULL zijn
  - `expires_at` moet in toekomst zijn
- **Risico's:**
  - ❌ **KRITIEK:** Tabel bestaat niet!
  - ⚠️ Geen validatie dat token format geldig is

#### Stap 3: Booking ophalen

- **Query:** `SELECT id, booking_number, trip_id, organisation_id, room_selection FROM bookings WHERE id = ?`
- **Validatie:** Booking moet bestaan
- **Risico:** ⚠️ Geen validatie dat booking confirmed is

#### Stap 4: Booking_pilgrims ophalen

- **Query:** `SELECT id, type, preferred_roomtype FROM booking_pilgrims WHERE booking_id = ? ORDER BY created_at`
- **Validatie:** Aantal moet overeenkomen met `validated.pilgrims.length`
- **Risico:** ✅ Goed geïmplementeerd

#### Stap 5: Per pilgrim verwerken (loop)

##### 5.1 Booking_pilgrim vinden

- **Match:** `booking_pilgrim.id === pilgrimInput.booking_pilgrim_id`
- **Risico:** ⚠️ Geen validatie dat booking_pilgrim bij booking hoort

##### 5.2 Gender normalisatie

- **Function:** `normalizeGender(pilgrimInput.gender)`
- **Output:** `"man"` of `"vrouw"`

##### 5.3 Required fields validatie

- **Check:** `first_name` en `last_name` moeten aanwezig zijn
- **Risico:** ⚠️ Andere required fields niet gevalideerd

##### 5.4 Pilgrim CREATE/UPDATE

- **Logic:**
  - Als `booking_pilgrim.pilgrim_id` bestaat → UPDATE
  - Anders → CREATE
- **Queries:**
  - UPDATE: `UPDATE pilgrims SET ... WHERE id = ?`
  - CREATE: `INSERT INTO pilgrims (...) VALUES (...)`
- **Risico's:**
  - ⚠️ Geen transaction → kan partial state hebben
  - ⚠️ Email ophalen logica is complex (meerdere queries)
  - ⚠️ Gebruikt placeholder email als niet beschikbaar

##### 5.5 Booking_pilgrim UPDATE

- **Query:** `UPDATE booking_pilgrims SET pilgrim_id = ?, first_name = ?, ... WHERE id = ?`
- **Risico:** ⚠️ Geen transaction

##### 5.6 Trip_pilgrim INSERT

- **Query:** `INSERT INTO trip_pilgrims (trip_id, pilgrim_id, booking_number, co_bookers_together, room_type_booked) VALUES (...)`
- **Data:**
  - `booking_number`: booking.booking_number
  - `co_bookers_together`: true (altijd)
  - `room_type_booked`: normalized room type
- **Risico's:**
  - ⚠️ Geen transaction → kan partial state hebben
  - ⚠️ Duplicate check (23505) wordt genegeerd (kan problemen geven)
  - ⚠️ Geen validatie dat room_type_booked geldig is

##### 5.7 Main_pilgrim_id update

- **Logic:** Als main booker → update `bookings.main_pilgrim_id`
- **Query:** `UPDATE bookings SET main_pilgrim_id = ? WHERE id = ?`
- **Risico:** ⚠️ Geen transaction

#### Stap 6: Token markeren als gebruikt

- **Query:** `UPDATE booking_completion_tokens SET used_at = now() WHERE token = ?`
- **Risico's:**
  - ❌ **KRITIEK:** Tabel bestaat niet!
  - ⚠️ Geen transaction → kan partial state hebben

#### Stap 7: Response

- **Output:** `{ ok: true, booking_id, booking_number, pilgrims_processed }`

### Database Queries Overzicht

| Stap | Query                       | Type           | Transaction?             |
| ---- | --------------------------- | -------------- | ------------------------ |
| 2    | `booking_completion_tokens` | SELECT         | ❌ (tabel bestaat niet!) |
| 3    | `bookings`                  | SELECT         | ❌                       |
| 4    | `booking_pilgrims`          | SELECT         | ❌                       |
| 5.4  | `pilgrims`                  | UPDATE/INSERT  | ❌                       |
| 5.4  | `booking_pilgrims`          | SELECT (email) | ❌                       |
| 5.5  | `booking_pilgrims`          | UPDATE         | ❌                       |
| 5.6  | `trip_pilgrims`             | INSERT         | ❌                       |
| 5.7  | `bookings`                  | UPDATE         | ❌                       |
| 6    | `booking_completion_tokens` | UPDATE         | ❌ (tabel bestaat niet!) |

**Totaal:** ~10+ queries per request (geen transaction wrapper)

### Edge Cases

1. **Token niet gevonden** → 401 (goed afgehandeld)
2. **Token al gebruikt** → 400 (goed afgehandeld)
3. **Token expired** → 400 (goed afgehandeld)
4. **Booking niet gevonden** → 404 (goed afgehandeld)
5. **Pilgrims count mismatch** → 400 (goed afgehandeld)
6. **Booking_pilgrim niet gevonden** → 400 (goed afgehandeld)
7. **Pilgrim CREATE faalt** → 500 (maar andere pilgrims kunnen al verwerkt zijn!)
8. **Trip_pilgrim duplicate** → Genegeerd (kan problemen geven)

### Race Conditions

1. ⚠️ **Token usage race condition:**
   - Request 1: Check `used_at IS NULL` → true
   - Request 2: Check `used_at IS NULL` → true
   - Request 1: Process pilgrims → success
   - Request 2: Process pilgrims → duplicate processing!
   - Request 1: Update `used_at = now()`
   - Request 2: Update `used_at = now()` (maar al verwerkt!)
   - **Mitigatie:** ❌ Geen locking mechanisme

2. ⚠️ **Trip_pilgrim duplicate:**
   - Request 1: INSERT trip_pilgrim → success
   - Request 2: INSERT trip_pilgrim → 23505 (unique violation)
   - **Mitigatie:** ⚠️ Error wordt genegeerd (kan problemen geven)

3. ⚠️ **Partial state bij failure:**
   - Pilgrim 1: CREATE → success
   - Pilgrim 2: CREATE → success
   - Pilgrim 3: CREATE → failure
   - **Risico:** ❌ Eerste 2 pilgrims zijn al aangemaakt, 3e niet
   - **Mitigatie:** ❌ Geen transaction

### Ontbrekende Validaties

1. ❌ Booking confirmed status
2. ❌ Booking_pilgrim bij booking hoort
3. ❌ Room_type_booked format (wordt wel genormaliseerd)
4. ❌ Email uniekheid per organisatie
5. ❌ Geboortedatum format
6. ❌ Paspoortnummer format

### Verbeterpunten

1. ✅ **Transaction wrapper** toevoegen (kritiek!)
2. ✅ **Token tabel** aanmaken (kritiek!)
3. ✅ **Optimistic locking** toevoegen (voorkomt duplicate processing)
4. ✅ **Booking status validatie** toevoegen
5. ✅ **Idempotency check** toevoegen
6. ✅ **Email validatie** verbeteren
7. ✅ **Duplicate trip_pilgrim** handling verbeteren

---

## Samenvatting Kritieke Issues per Flow

### FLOW 1 (Public Config)

- ⚠️ Geen caching (performance)
- ⚠️ Geen UNIQUE constraints op slugs
- ⚠️ Geen rate limiting
- ⚠️ Occupancy consistency issues

### FLOW 2 (Calculate)

- ❌ **NIET GEÏMPLEMENTEERD**

### FLOW 3 (Create)

- ❌ Prijzen zijn 0 (moet berekend worden)
- ❌ Geen transaction
- ⚠️ Geen room type validatie
- ⚠️ Geen trip flags check

### FLOW 4 (Checkout)

- ❌ **KRITIEK:** `booking_completion_tokens` tabel bestaat niet
- ❌ Geen transaction
- ⚠️ Geen idempotency
- ⚠️ Race condition mogelijk

### FLOW 5 (Webhook)

- ❌ **KRITIEK:** `booking_completion_tokens` tabel bestaat niet
- ❌ Geen transaction
- ⚠️ Geen retry mechanisme
- ⚠️ Geen amount validatie

### FLOW 6 (Complete)

- ❌ **KRITIEK:** `booking_completion_tokens` tabel bestaat niet
- ❌ Geen transaction (zeer kritiek!)
- ⚠️ Geen idempotency
- ⚠️ Race condition mogelijk
- ⚠️ Partial state bij failure

---

**Einde ANALYSE-B-FLOW**
