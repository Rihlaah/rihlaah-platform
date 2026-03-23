# Analyse: Bestaande "After Booking" Flow

**Datum:** 2025-02-26  
**Doel:** Onderzoeken welke logica er al bestaat voor data migratie en user creatie in de booking flow om dubbel werk te voorkomen.

---

## 1. Data Migratie: booking_pilgrims → pilgrims

### Locatie van de Migratie Code

**Hoofdfunctie:** `rpc_complete_booking_with_pilgrims`  
**Bestand:** `migrations/20250225_rpc_complete_booking_with_pilgrims.sql`

### Wat doet de functie?

De functie migreert data van `booking_pilgrims` naar `pilgrims` in een enkele transactie:

1. **Pilgrims aanmaken/updaten** (regels 157-211):
   - Gebruikt `INSERT ... ON CONFLICT DO UPDATE` voor upsert logica
   - Conflict resolutie op basis van `(organisatie_id, lower(email))`
   - Als email al bestaat → UPDATE bestaande pilgrim
   - Als email nieuw is → INSERT nieuwe pilgrim

2. **Booking_pilgrims koppelen** (regels 226-233):
   - Update `booking_pilgrims.pilgrim_id` met de aangemaakte/geüpdatete `pilgrims.id`
   - Slaat snapshot data op (first_name, last_name, birthdate, gender)

3. **Trip_pilgrims aanmaken** (regels 255-273):
   - Maakt records aan in `trip_pilgrims` tabel
   - Koppelt pelgrims aan de reis
   - Slaat `room_type_booked`, `is_main_booker`, etc. op

4. **Booking updaten** (regels 278-293):
   - Update `bookings.main_pilgrim_id` met de hoofdboeker
   - Increment `version` voor optimistic locking

### Wanneer wordt deze code getriggerd?

**Belangrijk:** De migratie gebeurt **NIET automatisch** na betaling. Het is een **handmatige flow**:

#### Stap 1: Token Generatie (tijdens checkout)

- **Functie:** `rpc_generate_booking_completion_token`
- **Locatie:** `migrations/20250225_rpc_generate_booking_completion_token.sql`
- **Wanneer:** Tijdens checkout initiatie
- **Waar:** `supabase/functions/booking-checkout/index.ts` (regel 237-239)
- **Resultaat:** Token wordt gegenereerd en meegestuurd in success URL:
  ```
  /booking/success?booking={id}&token={token}
  ```

#### Stap 2: Token Generatie (fallback na betaling)

- **Functie:** `rpc_process_checkout_session_completed`
- **Locatie:** `migrations/20250225_fix_rpc_process_checkout_session_completed_ambiguous.sql` (regel 241-251)
- **Wanneer:** Na Stripe webhook (checkout.session.completed)
- **Voorwaarde:** Alleen als er nog geen token bestaat
- **Doel:** Fallback mechanisme

#### Stap 3: Completion Flow (handmatig door gebruiker)

- **Edge Function:** `supabase/functions/booking-complete/index.ts`
- **Wanneer:** Gebruiker klikt op completion link en vult formulier in
- **Flow:**
  1. Valideert en consumeert token via `rpc_consume_booking_completion_token`
  2. Roept `rpc_complete_booking_with_pilgrims` aan (regel 121-128)
  3. Migreert data van `booking_pilgrims` naar `pilgrims`

**Conclusie:** De gebruiker moet:

1. Na betaling een email ontvangen met completion link (nog niet geïmplementeerd)
2. Op de link klikken
3. Pelgrimgegevens invullen
4. Formulier submitten → **dan pas** wordt `rpc_complete_booking_with_pilgrims` aangeroepen

---

## 2. User Creatie: auth.users & public.users

### Bestaande User Creatie Logica

#### A. Bij Import van Pelgrims

- **Locatie:** `app/api/import/pilgrims/route.ts`
- **Regel:** 566
- **Functie:** `supabaseAdmin.auth.admin.createUser`
- **Wanneer:** Tijdens bulk import van pelgrims via Excel/CSV
- **Wat wordt aangemaakt:**
  - `auth.users` record
  - `public.users` record (via `pilgrimService.createWithUser`)

#### B. Bij Handmatig Aanmaken van Pelgrim

- **Locatie:** `lib/database.ts` - `pilgrimService.createWithUser` (regel 4000)
- **Flow:**
  1. Roept `/api/auth/create-user` aan (regel 1173)
  2. `/api/auth/create-user/route.ts` maakt `auth.users` aan
  3. `pilgrimService.createWithUser` maakt `public.users` aan
- **Wanneer:** Organisator maakt handmatig een pelgrim aan via dashboard

#### C. In Booking Flow

- **Status:** ❌ **GEEN automatische user creatie**
- **Bevinding:**
  - `rpc_complete_booking_with_pilgrims` maakt **geen** `auth.users` aan
  - `rpc_complete_booking_with_pilgrims` maakt **geen** `public.users` aan
  - Alleen `pilgrims` records worden aangemaakt/geüpdatet

**Conclusie:** In de huidige booking flow worden geen users aangemaakt voor pelgrims. Dit gebeurt alleen bij:

- Import van pelgrims
- Handmatig aanmaken door organisator

---

## 3. Huidige Flow (Stap-voor-stap)

```
┌─────────────────────────────────────────────────────────────┐
│ 1. BOEKING AANMAKEN                                         │
└─────────────────────────────────────────────────────────────┘
   │
   └─> rpc_create_booking_with_pilgrims
       └─> Maakt booking + booking_pilgrims (met placeholder data)
           └─> booking_pilgrims bevat: "Mede-reiziger", "(Nog invullen)"

┌─────────────────────────────────────────────────────────────┐
│ 2. CHECKOUT INITIËREN                                       │
└─────────────────────────────────────────────────────────────┘
   │
   └─> booking-checkout Edge Function
       │
       ├─> rpc_generate_booking_completion_token
       │   └─> Genereert cryptografisch secure token (48 hex chars)
       │   └─> Slaat op in booking_completion_tokens (14 dagen geldig)
       │
       └─> Maakt Stripe checkout session
           └─> Success URL: /booking/success?booking={id}&token={token}

┌─────────────────────────────────────────────────────────────┐
│ 3. BETALING VOLTOOIEN                                       │
└─────────────────────────────────────────────────────────────┘
   │
   └─> Stripe webhook → rpc_process_checkout_session_completed
       │
       ├─> Update booking status naar 'confirmed'
       ├─> Update payment_status naar 'paid'/'deposit_paid'
       └─> (Fallback) Genereert token als die nog niet bestaat

┌─────────────────────────────────────────────────────────────┐
│ 4. EMAIL VERSTUREN (❌ NOG NIET GEÏMPLEMENTEERD)            │
└─────────────────────────────────────────────────────────────┘
   │
   └─> [MISSING] Email met completion link zou hier moeten komen
       └─> Link: /complete?token={token}
       └─> Email template: BookingConfirmationEmail (al aangemaakt)

┌─────────────────────────────────────────────────────────────┐
│ 5. GEBRUIKER VULT GEGEVENS IN (handmatig)                  │
└─────────────────────────────────────────────────────────────┘
   │
   └─> Gebruiker gaat naar /complete?token={token}
       └─> Vult pelgrimgegevens in (voor alle booking_pilgrims)
       └─> Submit formulier

┌─────────────────────────────────────────────────────────────┐
│ 6. COMPLETION PROCESSING                                    │
└─────────────────────────────────────────────────────────────┘
   │
   └─> booking-complete Edge Function
       │
       ├─> rpc_consume_booking_completion_token
       │   └─> Valideert token (exists, not used, not expired)
       │   └─> Markeert token als gebruikt (used_at = now())
       │
       └─> rpc_complete_booking_with_pilgrims
           │
           ├─> INSERT/UPDATE pilgrims (van booking_pilgrims data)
           │   └─> ON CONFLICT (organisatie_id, email) DO UPDATE
           │
           ├─> UPDATE booking_pilgrims.pilgrim_id
           │   └─> Koppelt booking_pilgrims aan pilgrims
           │
           ├─> INSERT trip_pilgrims
           │   └─> Koppelt pelgrims aan reis
           │
           └─> UPDATE bookings.main_pilgrim_id
               └─> Slaat hoofdboeker op
```

---

## 4. Wat Ontbreekt?

### ❌ Automatische Email na Betaling

- **Status:** Email infrastructuur bestaat (`lib/email.ts`, `emails/BookingConfirmationEmail.tsx`)
- **Ontbreekt:** Integratie in webhook flow
- **Waar:** `rpc_process_checkout_session_completed` of `webhook-stripe` Edge Function
- **Wat nodig:**
  - Ophalen booking data
  - Ophalen organisatie data
  - Aanroepen `sendBookingConfirmation` met completion link

### ❌ Automatische User Creatie voor Pelgrims

- **Status:** Geen automatische creatie in booking flow
- **Ontbreekt:**
  - `auth.users` creatie voor pelgrims na completion
  - `public.users` creatie voor pelgrims na completion
- **Waar:** In `rpc_complete_booking_with_pilgrims` of daarna
- **Wat nodig:**
  - Voor elke pelgrim met email: maak `auth.users` aan
  - Maak `public.users` aan met role `['pilgrim']`
  - Koppel `pilgrims.auth_user_id` aan `auth.users.id`

---

## 5. Belangrijke Technische Details

### Token Validatie

- **Functie:** `rpc_consume_booking_completion_token`
- **Validaties:**
  - Token bestaat
  - Token niet al gebruikt (`used_at IS NULL`)
  - Token niet verlopen (`expires_at > now()`)
- **Row-level locking:** `FOR UPDATE` voorkomt race conditions

### Optimistic Locking

- **Mechanisme:** `version` kolom in `bookings` tabel
- **Gebruik:** Voorkomt concurrentie problemen
- **Check:** `p_expected_version` parameter in `rpc_complete_booking_with_pilgrims`

### Email Conflict Resolutie

- **Mechanisme:** `ON CONFLICT (organisatie_id, lower(email))`
- **Gedrag:** Als email al bestaat → UPDATE bestaande pilgrim
- **Voordeel:** Voorkomt duplicaten binnen dezelfde organisatie

### Trip Pilgrims Duplicate Prevention

- **Mechanisme:** `ON CONFLICT (trip_id, pilgrim_id) DO NOTHING`
- **Gedrag:** Voorkomt datzelfde pelgrim meerdere keren aanzelfde reis wordt gekoppeld

---

## 6. Conclusie

### Wat werkt al:

✅ Data migratie van `booking_pilgrims` → `pilgrims`  
✅ Token generatie en validatie  
✅ Completion flow (handmatig)  
✅ Email infrastructuur (componenten en functies)

### Wat ontbreekt:

❌ Automatische email na betaling (met completion link)  
❌ Automatische `auth.users` creatie voor pelgrims  
❌ Automatische `public.users` creatie voor pelgrims

### Aanbeveling:

1. **Email integratie:** Voeg `sendBookingConfirmation` toe aan webhook flow
2. **User creatie:** Voeg user creatie logica toe aan `rpc_complete_booking_with_pilgrims` of maak aparte RPC functie
3. **Testing:** Test de volledige flow end-to-end na implementatie

---

**Einde Analyse**
