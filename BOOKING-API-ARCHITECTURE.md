# Rihlaah Booking Module - API Architecture

## 1. Endpoint Bevestiging

### ✅ Publieke Endpoints (anon allowed)

#### GET `/api/booking/public/[org-slug]/[trip-slug]`

**Doel:** Publieke boekingspagina configuratie ophalen

**Returns:**

- Branding (uit `organization_booking_settings`)
- Kamertypes (uit `room_type_counts` waar `is_bookable = true`)
- Reisinfo (uit `trips`)
- Extras (uit `organization_booking_settings` of `trip_booking_settings`)
- FAQ (uit `organization_booking_settings` of `trip_booking_settings`)
- Flags: `enable_booking_url`, `trip_is_bookable`, `is_sold_out` (uit `trip_booking_settings`)

**Validatie:**

- Check `enable_booking_url = true`, anders 404
- Check trip bestaat en is gekoppeld aan organisatie

---

#### POST `/api/booking/calculate`

**Doel:** Server-side prijsberekening (veilig, niet manipuleerbaar)

**Input:**

```json
{
  "organisation_id": "uuid",
  "trip_id": "uuid",
  "room_selection": [
    { "room_type_count_id": "uuid", "quantity": 2 }
  ],
  "extras_selection": [
    { "id": "uuid", "quantity": 1 }
  ],
  "pilgrims_count": 5,
  "payment_method": "full" | "deposit"
}
```

**Output:**

```json
{
  "rooms_amount": 2495.0,
  "extras_amount": 200.0,
  "total_amount": 2695.0,
  "deposit_amount": 673.75,
  "is_deposit_enabled": true
}
```

**Validatie:**

- Valideer `pilgrims_count` = som van `room_selection.quantity`
- Haal prijzen uit `room_type_counts.price_per_person`
- Haal extras prijzen uit config
- Berekent deposit als enabled

---

#### POST `/api/booking/create`

**Doel:** Nieuwe boeking aanmaken (Stap 2 van booking flow)

**Input:**

```json
{
  "organisation_id": "uuid",
  "trip_id": "uuid",
  "main_booker": {
    "first_name": "string",
    "last_name": "string",
    "email": "string",
    "phone": "string",
    "birthdate": "date",
    "gender": "string"
  },
  "room_selection": [...],
  "extras_selection": [...],
  "pilgrims_count": 5,
  "payment_method": "full" | "deposit"
}
```

**Acties:**

1. Valideer prijs (roep calculate aan)
2. Maak minimale `pilgrims` entry aan (nullable velden)
3. Genereer `booking_number` (BOOKING-{trip.reiscode}--{increment})
4. Maak `bookings` entry (status: pending, payment_status: unpaid)
5. Maak `booking_pilgrims` entry (type: 'main')
6. Return `booking_id`

**Output:**

```json
{
  "booking_id": "uuid",
  "booking_number": "BOOKING-UM2025--001"
}
```

---

#### POST `/api/booking/[booking_id]/checkout`

**Doel:** Stripe Checkout Session aanmaken

**Acties:**

1. Haal booking op
2. Haal `organisaties.stripe_account_id`
3. Re-calculate prijs (security check)
4. Maak Stripe Checkout Session via connected account
5. Return redirect URL

**Output:**

```json
{
  "checkout_url": "https://checkout.stripe.com/..."
}
```

---

#### POST `/api/webhooks/stripe`

**Doel:** Stripe webhook events verwerken

**Events:**

- `checkout.session.completed` → betaling succesvol
- `payment_intent.succeeded` → betaling bevestigd
- `payment_intent.payment_failed` → betaling gefaald

**Acties:**

1. Verifieer webhook signature
2. Valideer bedrag (tegen server-calculated waarde)
3. Idempotency check (via `stripe_payment_intent_id`)
4. Maak `booking_payments` entry
5. Update `bookings.payment_status` en `booking_status`
6. Stuur bevestigingsmail

---

#### POST `/api/booking/[booking_id]/complete`

**Doel:** After-booking flow - pelgrims gegevens aanvullen

**Input:**

```json
{
  "token": "string",
  "pilgrims": [
    {
      "booking_pilgrim_id": "uuid",
      "first_name": "string",
      "last_name": "string",
      "birthdate": "date",
      "gender": "string",
      "nationaliteit": "string",
      "paspoortnummer": "string",
      "paspoort_vervaldatum": "date",
      "visum_status": "string",
      "noodcontact_naam": "string",
      "noodcontact_mobiel": "string",
      "noodcontact_relatie": "string",
      "voorkeursmethode_contact": "string"
    }
  ]
}
```

**Acties:**

1. Valideer token
2. Voor elke pelgrim:
   - Maak/update `pilgrims` entry
   - Update `booking_pilgrims.pilgrim_id`
   - Maak `trip_pilgrims` entry
3. Bestaande groepsindeling logica neemt het over

---

### ✅ Organizer Endpoints (authenticated)

#### GET `/api/organizer/bookings`

**Doel:** Lijst van boekingen voor organisatie

**Query params:**

- `trip_id` (optional)
- `booking_status` (optional)
- `payment_status` (optional)
- `date_from` (optional)
- `date_to` (optional)

**Returns:**

```json
{
  "bookings": [
    {
      "id": "uuid",
      "booking_number": "string",
      "main_pilgrim": {
        "first_name": "string",
        "last_name": "string",
        "email": "string"
      },
      "trip": {
        "id": "uuid",
        "naam": "string"
      },
      "pilgrims_count": 5,
      "total_amount": 2695.0,
      "booking_status": "confirmed",
      "payment_status": "paid",
      "created_at": "timestamp"
    }
  ]
}
```

**RLS:** Alleen boekingen van eigen organisatie

---

#### GET `/api/organizer/bookings/[id]`

**Doel:** Volledige booking details

**Returns:**

```json
{
  "booking": {
    "id": "uuid",
    "booking_number": "string",
    "organisation_id": "uuid",
    "trip_id": "uuid",
    "main_pilgrim_id": "uuid",
    "pilgrims_count": 5,
    "total_amount": 2695.00,
    "rooms_amount": 2495.00,
    "extras_amount": 200.00,
    "room_selection": [...],
    "extras_selection": [...],
    "payment_method": "full",
    "booking_status": "confirmed",
    "payment_status": "paid",
    "created_at": "timestamp"
  },
  "pilgrims": [...],
  "payments": [...],
  "notes": [...]
}
```

---

#### POST `/api/organizer/bookings/[id]/notes`

**Input:**

```json
{
  "note_text": "string"
}
```

**Acties:**

- Maak `booking_notes` entry
- `user_id` = huidige gebruiker

---

#### DELETE `/api/organizer/bookings/[id]/notes/[note_id]`

**Acties:**

- Verwijder `booking_notes` entry
- RLS: alleen eigen organisatie

---

#### POST `/api/organizer/settings/booking`

**Doel:** Opslaan `organization_booking_settings`

**Input:**

```json
{
  "branding_logo_url": "string",
  "branding_header_image_url": "string",
  "branding_primary_color": "string",
  "branding_secondary_color": "string",
  "branding_background_color": "string",
  "branding_header_background_color": "string",
  "branding_button_color": "string",
  "welcome_text": "string",
  "persons_config": {...},
  "roomtypes_config": {...},
  "extras_config": {...},
  "deposit_enabled_default": true,
  "deposit_percentage_default": 25,
  "payment_methods_default": {...},
  "modal_config": {...},
  "longinfo_default": "string",
  "faq_default": {...}
}
```

**Acties:**

- Upsert `organization_booking_settings`
- RLS: alleen eigen organisatie

---

#### POST `/api/organizer/trips/[trip_id]/booking-settings`

**Doel:** Opslaan `trip_booking_settings`

**Input:**

```json
{
  "use_organisation_branding": true,
  "persons_config_override": {...},
  "roomtypes_config_override": {...},
  "extras_config_override": {...},
  "deposit_enabled": true,
  "deposit_percentage": 25,
  "payment_methods": {...},
  "modal_config_override": {...},
  "longinfo_override": "string",
  "faq": {...},
  "enable_booking_url": true,
  "trip_is_bookable": true,
  "is_sold_out": false
}
```

**Acties:**

- Upsert `trip_booking_settings`
- RLS: alleen eigen organisatie

---

## 2. Dependencies Samenvatting

### Externe Dependencies

- **@supabase/supabase-js** - Supabase client
- **stripe** - Stripe SDK voor Connect
- **zod** - Input validatie (aanbevolen)
- **date-fns** - Datum manipulatie

### Supabase Dependencies

- **Supabase Edge Functions** - Runtime voor alle endpoints
- **Supabase Database** - PostgreSQL met RLS
- **Supabase Auth** - Authenticatie voor organizer endpoints

### Environment Variables

- `SUPABASE_URL` - Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY` - Service role key (voor RLS bypass)
- `STRIPE_SECRET_KEY` - Stripe secret key
- `STRIPE_WEBHOOK_SECRET` - Webhook signature verificatie

---

## 3. Folderstructuur Voorstel

```
supabase/
└── functions/
    └── booking/
        ├── public/
        │   ├── [org-slug]/
        │   │   └── [trip-slug]/
        │   │       └── index.ts          # GET /api/booking/public/[org-slug]/[trip-slug]
        │   ├── calculate/
        │   │   └── index.ts              # POST /api/booking/calculate
        │   ├── create/
        │   │   └── index.ts              # POST /api/booking/create
        │   ├── [booking_id]/
        │   │   ├── checkout/
        │   │   │   └── index.ts          # POST /api/booking/[booking_id]/checkout
        │   │   └── complete/
        │   │       └── index.ts          # POST /api/booking/[booking_id]/complete
        │   └── webhooks/
        │       └── stripe/
        │           └── index.ts          # POST /api/webhooks/stripe
        └── organizer/
            ├── bookings/
            │   ├── index.ts               # GET /api/organizer/bookings
            │   └── [id]/
            │       ├── index.ts           # GET /api/organizer/bookings/[id]
            │       └── notes/
            │           ├── index.ts       # POST /api/organizer/bookings/[id]/notes
            │           └── [note_id]/
            │               └── index.ts   # DELETE /api/organizer/bookings/[id]/notes/[note_id]
            ├── settings/
            │   └── booking/
            │       └── index.ts           # POST /api/organizer/settings/booking
            └── trips/
                └── [trip_id]/
                    └── booking-settings/
                        └── index.ts       # POST /api/organizer/trips/[trip_id]/booking-settings
```

**Alternatief (vlakker):**

```
supabase/
└── functions/
    ├── booking-public-config.ts          # GET /api/booking/public/[org-slug]/[trip-slug]
    ├── booking-calculate.ts              # POST /api/booking/calculate
    ├── booking-create.ts                 # POST /api/booking/create
    ├── booking-checkout.ts               # POST /api/booking/[booking_id]/checkout
    ├── booking-complete.ts               # POST /api/booking/[booking_id]/complete
    ├── webhook-stripe.ts                 # POST /api/webhooks/stripe
    ├── organizer-bookings-list.ts        # GET /api/organizer/bookings
    ├── organizer-booking-detail.ts       # GET /api/organizer/bookings/[id]
    ├── organizer-booking-notes.ts        # POST /api/organizer/bookings/[id]/notes
    ├── organizer-booking-note-delete.ts  # DELETE /api/organizer/bookings/[id]/notes/[note_id]
    ├── organizer-settings-booking.ts     # POST /api/organizer/settings/booking
    └── organizer-trip-booking-settings.ts # POST /api/organizer/trips/[trip_id]/booking-settings
```

**Aanbeveling:** Eerste structuur (geneste folders) voor betere organisatie, maar Supabase Edge Functions ondersteunen beide.

---

## 4. API Contracten Validatie

### ✅ Input Validatie

- Alle endpoints moeten input valideren (Zod schema's)
- Type checking voor alle parameters
- Required fields checken
- Format validatie (UUID, email, etc.)

### ✅ Error Handling

- Consistent error format:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid input",
    "details": {...}
  }
}
```

### ✅ Response Format

- Success: `{ "data": {...} }`
- Error: `{ "error": {...} }`

### ✅ Status Codes

- 200 OK - Success
- 201 Created - Resource created
- 400 Bad Request - Validation error
- 401 Unauthorized - Not authenticated
- 403 Forbidden - Not authorized (RLS)
- 404 Not Found - Resource not found
- 500 Internal Server Error - Server error

---

## 5. Edge Function Structuur Schets

### Template Structuur:

```typescript
import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2"
import { z } from "https://deno.land/x/zod@v3.22.4/mod.ts"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    // 1. Initialize Supabase client
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    )

    // 2. Parse and validate input
    const body = await req.json()
    const schema = z.object({...})
    const validated = schema.parse(body)

    // 3. Business logic
    // ...

    // 4. Return response
    return new Response(
      JSON.stringify({ data: result }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200
      }
    )
  } catch (error) {
    return new Response(
      JSON.stringify({ error: { message: error.message } }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 400
      }
    )
  }
})
```

---

## 6. Open Vragen

### 6.1 Booking Number Increment

- **Vraag:** Hoe wordt de increment bijgehouden voor `booking_number`?
  - Optie A: Per trip (BOOKING-{reiscode}--001, 002, ...)
  - Optie B: Global (BOOKING-{reiscode}--{global_counter})
  - Optie C: Database sequence per trip?

  **Aanbeveling:** Database sequence per trip voor thread-safety.

### 6.2 Token Systeem voor After-Booking

- **Vraag:** Hoe wordt het token systeem geïmplementeerd?
  - Optie A: Nieuwe tabel `booking_completion_tokens`?
  - Optie B: JWT token met booking_id?
  - Optie C: Random token in `bookings` tabel?

  **Aanbeveling:** Nieuwe tabel met expiry date voor security.

### 6.3 Email Notifications

- **Vraag:** Welk email systeem gebruiken we?
  - Supabase Auth emails?
  - Externe service (SendGrid, Resend)?
  - Custom email template systeem?

  **Aanbeveling:** Externe service voor betere controle.

### 6.4 Room Selection JSON Structuur

- **Vraag:** Exacte structuur van `room_selection`?
  - Moet `room_type_count_id` zijn of `room_type_id`?
  - Moet er ook `persons` array in zitten?

  **Bevestiging nodig:** Exacte structuur voor implementatie.

### 6.5 Extras Config Structuur

- **Vraag:** Hoe worden extras opgeslagen in `extras_config`?
  - Array van objects met `id`, `name`, `price`, `description`?
  - Of referentie naar andere tabel?

  **Bevestiging nodig:** Exacte JSON structuur.

### 6.6 Stripe Connect Application Fee

- **Vraag:** Hoe wordt de application fee berekend?
  - Percentage van totaal?
  - Vast bedrag?
  - Configuratie per organisatie?

  **Aanbeveling:** Percentage configuratie in `organisaties` tabel.

### 6.7 Price Calculation Caching

- **Vraag:** Moet prijsberekening gecached worden?
  - Of altijd real-time?

  **Aanbeveling:** Real-time voor security, maar cache voor performance (optioneel).

### 6.8 Booking Status Transitions

- **Vraag:** Zijn er specifieke regels voor status transitions?
  - Kan `pending` direct naar `cancelled`?
  - Kan `confirmed` terug naar `pending`?

  **Aanbeveling:** State machine definiëren.

---

## 7. Bevestiging

✅ **Alle endpoints zijn duidelijk en begrepen**
✅ **Dependencies zijn geïdentificeerd**
✅ **Folderstructuur is voorgesteld**
✅ **API contracten zijn gevalideerd**
✅ **Edge function structuur is geschetst**
✅ **Open vragen zijn gesteld**

**Klaar voor implementatie zodra open vragen beantwoord zijn.**
