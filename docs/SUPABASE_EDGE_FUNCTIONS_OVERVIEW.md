# Supabase Edge Functions Overzicht

## 1. Email Detectie: Booking Confirmation Email

### ❌ **GEEN Edge Function voor Cash Betalingen**

Voor **cash-betalingen** (boekingen die direct op `confirmed` status komen):

- **Geen Edge Function** verstuurt de email
- Email wordt verstuurd vanuit **Next.js API Route**: `/api/internal/send-booking-confirmation`
- Deze route wordt aangeroepen vanuit: `app/(public)/booking/success/page.tsx` (regel 320-331)
- Trigger: Direct na cash payment boeking (wanneer `params.method === 'cash'`)

### ✅ **Edge Function voor Stripe Betalingen**

Voor **Stripe betalingen** (online betalingen):

- **Functie**: `webhook-stripe`
- **Locatie**: `supabase/functions/webhook-stripe/index.ts`
- **Trigger**: Stripe webhook event `checkout.session.completed`
- **Email Flow**:
  - Regel 557-622: Roept `/api/internal/send-booking-confirmation` aan via fetch
  - Gebruikt completion token uit `booking_completion_tokens` tabel
  - Verstuurt booking confirmation email voor initial bookings
  - Verstuurt payment receipt email voor balance payments

**Belangrijk**: De Edge Function zelf verstuurt **GEEN** email direct. Het roept de Next.js API route aan die de daadwerkelijke email verstuurt via Resend.

---

## 2. Overzicht Alle Edge Functions

| Functienaam                         | Beschrijving                                                                                                                                                                                     | Trigger Type                                 |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------- |
| **booking-calculate**               | Server-side prijsberekening voor boekingen. Valideert room selection, extras, en berekent totalen inclusief deposit.                                                                             | HTTP POST Request                            |
| **booking-checkout**                | Maakt Stripe Checkout Session aan voor een boeking. Genereert completion token en verstuurt "afterfill invite" email (via `sendBookingEmail` helper, momenteel alleen logging).                  | HTTP POST Request                            |
| **booking-complete**                | After-booking flow: compleet pelgrim data na boeking. Update booking_pilgrims records met volledige informatie.                                                                                  | HTTP POST Request                            |
| **booking-create**                  | Maakt een nieuwe boeking aan met volledige prijsvalidatie. Gebruikt RPC functie `rpc_create_booking_with_pilgrims`.                                                                              | HTTP POST Request                            |
| **booking-public-config**           | Retourneert publieke boekingspagina configuratie (branding, kamertypes, extras, FAQ) voor een organisatie/trip combinatie.                                                                       | HTTP GET Request                             |
| **cancel-booking**                  | Handelt booking annulering af met multi-payment waterfall refund systeem. Ondersteunt Stripe + Cash mix. Verstuurt refunds via Stripe API.                                                       | HTTP POST Request                            |
| **cron-payment-reminders**          | Verstuurt payment reminder emails voor boekingen 14 dagen voor trip start. Gebruikt `/api/internal/send-payment-reminder` API.                                                                   | HTTP POST (Cron Schedule via GitHub Actions) |
| **cron-reminders**                  | Verstuurt reminder emails voor profile completion tokens. Gebruikt `/api/internal/send-profile-reminder` API.                                                                                    | HTTP POST (Cron Schedule via GitHub Actions) |
| **organizer-booking-detail**        | Haalt gedetailleerde booking informatie op voor organisator dashboard. Inclusief pilgrims, payments, notes.                                                                                      | HTTP GET Request                             |
| **organizer-booking-note-delete**   | Verwijdert een booking note.                                                                                                                                                                     | HTTP DELETE Request                          |
| **organizer-booking-notes**         | Beheert booking notes: GET voor ophalen, POST voor aanmaken.                                                                                                                                     | HTTP GET/POST Request                        |
| **organizer-bookings-list**         | Haalt lijst van boekingen op voor organisator dashboard met filtering en paginatie.                                                                                                              | HTTP GET Request                             |
| **organizer-payment-create**        | Maakt een payment record aan voor een boeking (cash of online). Update booking payment status.                                                                                                   | HTTP POST Request                            |
| **organizer-settings-booking**      | Beheert organisatie booking settings: GET voor ophalen, PUT voor updaten (branding, configs, etc.).                                                                                              | HTTP GET/PUT Request                         |
| **organizer-trip-booking-settings** | Beheert trip-specifieke booking settings: GET voor ophalen, PUT voor updaten (overrides van org settings).                                                                                       | HTTP GET/PUT Request                         |
| **payment-checkout**                | Maakt Stripe Checkout Session aan voor een specifieke payment (balance payment).                                                                                                                 | HTTP POST Request                            |
| **update-pilgrim-status**           | Update pelgrim statussen dagelijks op basis van trip windows. Checkt activation windows en update status naar 'active' wanneer trip start nadert.                                                | HTTP POST (Cron Schedule via GitHub Actions) |
| **webhook-stripe**                  | Handelt Stripe webhook events af: `checkout.session.completed` en `payment_intent.payment_failed`. Verwerkt betalingen, update booking status, en verstuurt confirmation emails via Next.js API. | HTTP POST (Stripe Webhook)                   |

---

## 3. Cash Betaling Flow - Email Verzending

### Flow Diagram:

```
1. Gebruiker maakt boeking met cash payment
   ↓
2. TabNavigation.tsx → POST /api/booking/create
   ↓
3. Boeking wordt aangemaakt met status 'confirmed' (via RPC)
   ↓
4. Redirect naar /booking/success?booking_id=XXX&method=cash
   ↓
5. booking/success/page.tsx detecteert cash payment
   ↓
6. Genereert completion token (via RPC)
   ↓
7. Fetch naar /api/internal/send-booking-confirmation
   ↓
8. Next.js API route verstuurt email via Resend
```

### Belangrijk:

- **Geen Edge Function** is betrokken bij cash payment email flow
- Email wordt verstuurd vanuit **Next.js Server Route** (`app/api/internal/send-booking-confirmation/route.ts`)
- Deze route gebruikt `sendBrandedBookingConfirmation` uit `lib/email.ts`
- Email wordt verstuurd via **Resend API** (niet via Edge Function)

### Stripe Betaling Flow - Email Verzending:

```
1. Gebruiker maakt boeking met Stripe payment
   ↓
2. TabNavigation.tsx → POST /api/booking/create
   ↓
3. Boeking wordt aangemaakt met status 'pending'
   ↓
4. Redirect naar Stripe Checkout
   ↓
5. Gebruiker betaalt
   ↓
6. Stripe webhook: checkout.session.completed
   ↓
7. webhook-stripe Edge Function wordt getriggerd
   ↓
8. Update booking status naar 'confirmed'
   ↓
9. Fetch naar /api/internal/send-booking-confirmation
   ↓
10. Next.js API route verstuurt email via Resend
```

---

## 4. Gedeelde Code (\_shared)

### `_shared/booking/`

- **booking.schemas.ts**: Zod schemas voor validatie
- **booking.types.ts**: TypeScript types en interfaces
- **bookingNumber.utils.ts**: Booking number generatie
- **config.utils.ts**: Booking settings merge logica
- **gender.utils.ts**: Gender normalisatie
- **price.utils.ts**: Prijsberekening logica
- **token.utils.ts**: Completion token utilities

### `_shared/db/`

- **booking.queries.ts**: Database queries voor bookings

### `_shared/email/`

- **emailClient.ts**: Email client (momenteel alleen logging, TODO: Resend integratie)

### `_shared/slug/`

- **slug.utils.ts**: Slug generatie utilities

### `_shared/stripe/`

- **stripeClient.ts**: Stripe client initialisatie en webhook verificatie
- **stripeFees.ts**: Stripe fee berekeningen

---

## 5. Configuratie Bestanden

### `webhook-stripe/config.toml`

- `verify_jwt = false` (webhook heeft geen JWT verificatie nodig)

### `update-pilgrim-status/config.toml`

- ⚠️ **GEARCHIVEERD** - Niet actief
- Reden: Supabase Edge Function Scheduler werkt niet op Free Tier
- Huidige oplossing: GitHub Actions workflow
- Locatie: `.github/workflows/update-pilgrim-status-cronjob.yml`

---

## 6. Email Sending Status

### Actieve Email Routes:

1. ✅ **Booking Confirmation** (via Next.js API `/api/internal/send-booking-confirmation`)
   - Cash payments: Direct vanuit `booking/success/page.tsx`
   - Stripe payments: Via `webhook-stripe` Edge Function

2. ✅ **Payment Reminders** (via Next.js API `/api/internal/send-payment-reminder`)
   - Trigger: `cron-payment-reminders` Edge Function

3. ✅ **Profile Completion Reminders** (via Next.js API `/api/internal/send-profile-reminder`)
   - Trigger: `cron-reminders` Edge Function

### Inactieve Email Routes:

- ⚠️ **Afterfill Invite Email** (via `sendBookingEmail` in `booking-checkout`)
  - Momenteel alleen logging, geen echte email verzending
  - TODO: Implementeer Resend integratie in `_shared/email/emailClient.ts`

---

## 7. Conclusie

**Voor cash-betalingen**: De booking confirmation email wordt **NIET** verstuurd vanuit een Supabase Edge Function, maar vanuit de **Next.js API route** `/api/internal/send-booking-confirmation` die wordt aangeroepen vanuit de `booking/success` pagina.

**Voor Stripe betalingen**: De `webhook-stripe` Edge Function handelt de webhook af en roept dezelfde Next.js API route aan om de email te versturen.

**Alle email verzending** gebeurt uiteindelijk via de Next.js API routes die Resend gebruiken, niet direct vanuit Edge Functions.
