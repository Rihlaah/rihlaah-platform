# Rihlaah Booking Module - Volledige Context Samenvatting

## 1. Systeemuitleg

### Wat Rihlaah is

Rihlaah is een SaaS-platform dat wordt gebruikt door Umrah- en Hajj-reisorganisaties. Het platform biedt al uitgebreide functionaliteit voor het beheren van reizen, accommodaties, vluchten, transport, activiteiten, pelgrims, kamerlogica (room_type_counts, room_availability, room_assignments), organisaties en CRM-functionaliteit.

### Wat het nieuwe boekingssysteem toevoegt

Het nieuwe boekingssysteem voegt online boekingsfunctionaliteit toe, waardoor klanten van reisorganisaties direct via een publieke boekingspagina kunnen boeken. Dit vervangt of complementeert het handmatige proces waarbij organisatoren pelgrims handmatig toevoegen aan reizen.

### Volledige flow

**Publieke boekingspagina:**

1. Organisatie maakt een reis in Rihlaah
2. Organisatie stelt boekingsinstellingen in (via `organization_booking_settings` en `trip_booking_settings`)
3. Rihlaah genereert automatisch een publieke boekingspagina op `book.rihlaah.com/[organisatienaam]/[reisnaam]`
4. Organisatie plaatst een "Boek nu"-knop op haar website naar die URL
5. Klant ziet de boekingspagina met:
   - Branding van organisatie (logo, kleuren, header image)
   - Reisinformatie
   - Kamertypes + prijzen
   - Extra services
   - FAQ

**Booking flow (3 stappen):**

1. **Stap 1:** Klant selecteert aantal personen, kamers en extra's
   - Real-time prijsberekening (server-side via API)
   - Validatie: totaal aantal personen = som van alle quantities bij kamertypes (elke quantity = aantal personen dat een plekje boekt)
2. **Stap 2:** Klant vult hoofdboeker gegevens in
   - Minimale pilgrim entry wordt aangemaakt
   - Booking wordt aangemaakt (status: pending)
   - booking_pilgrims entry voor hoofdboeker wordt aangemaakt
3. **Stap 3:** Betaling via Stripe Connect
   - Stripe Checkout Session wordt aangemaakt via connected account
   - Webhook verwerkt betalingsresultaat
   - booking_status en payment_status worden bijgewerkt (confirmed/paid na succesvolle betaling)

**After-booking flow:**

- Klant krijgt een e-mail met beveiligde token-URL
- Via deze URL kan klant:
  - Zien welke pelgrims nog ontbreken
  - Gegevens van hoofdboeker aanvullen
  - Gegevens van medereizigers invullen
- Volledige `pilgrims` entries worden aangemaakt
- Koppeling naar `trip_pilgrims` wordt gemaakt
- Pelgrims worden automatisch in groepen ingedeeld (bestaande logica)

**Organisator admin:**

- Organisator ziet boekingen in een nieuw admin-scherm
- Bookingsoverview: tabel met booking number, hoofdboeker, status, payment status, aantal pelgrims, datum
- Booking detailpage: hoofdboeker info, pelgrims lijst, kamerkeuzes, extra's, betalingen, notities

---

## 2. Bestaande database + restricties

### Belangrijke bestaande tabellen

**Core tabellen:**

- `trips` - Reizen die organisaties aanbieden
- `pilgrims` - Pelgrims/passagiers in het systeem
- `organisaties` - Reisorganisaties die het platform gebruiken
- `trip_pilgrims` - Koppeltabel tussen reizen en pelgrims
- `group_pilgrims` - Koppeltabel voor groepsindeling van pelgrims

**Kamerlogica tabellen:**

- `room_type_counts` - Kamertypes + aantal kamers per type per accommodatie
  - Bevat al de definitie van kamertypes (1-persoons, 2-persoons, etc.)
  - Per accommodatie en trip
- `room_availability` - Individuele kamers (fysieke kamers)
- `room_assignments` - Automatische kamerindeling (welke pelgrim in welke kamer)

**Andere relevante tabellen:**

- `trip_accommodations` - Accommodaties per reis
- `trip_flights` - Vluchten per reis
- `trip_transport` - Transport per reis
- `activiteiten` - Activiteiten per reis

### Waarom deze tabellen niet aangepast mogen worden

**Bestaande tabelnamen en kolomnamen blijven zoals ze zijn:**

- Ook als ze in het Nederlands zijn
- Geen hernoemen
- Geen structuurwijzigingen
- Dit voorkomt breaking changes in bestaande functionaliteit
- Bestaande code, queries en logica blijven werken

### Hoe de bestaande kamerlogica werkt

**room_type_counts:**

- Definieert welke kamertypes beschikbaar zijn per accommodatie/trip
- Bevat al informatie over capaciteit per kamertype
- Wordt gebruikt voor automatische kamerindeling

**room_availability:**

- Bevat individuele fysieke kamers
- Wordt gebruikt om te tracken welke kamers beschikbaar zijn

**room_assignments:**

- Koppelt pelgrims aan specifieke kamers
- Automatische kamerindeling logica bestaat al

### Waarom de booking module hierop moet aansluiten

- De booking module moet gebruik maken van bestaande kamertypes uit `room_type_counts`
- Kamerprijzen worden opgeslagen in `room_type_counts.price_per_person` (nieuwe kolom)
- Na de booking flow worden pelgrims gekoppeld aan `trip_pilgrims` en krijgen ze automatisch een groep toegewezen (bestaande logica)
- De booking module voegt functionaliteit toe zonder de bestaande kamerlogica te verstoren

---

## 3. Nieuwe tabellen

### 3.1 `organization_booking_settings`

**Rol:** Default boekingsinstellingen op organisatieniveau. Deze instellingen gelden voor alle reizen van een organisatie, tenzij ze worden overschreven door `trip_booking_settings`.

**Bevat:**

- Branding (logo, kleuren, header image)
- Default kamertypes config
- Default extras config
- Default personen config (person types: Volwassenen, Kinderen, Baby's)
- Deposit settings (aanbetaling percentage)
- Payment methods (iDEAL, Bancontact, Creditcard, Contant)
- Reisinfo text, modal text
- FAQ

**Relaties:**

- `organisation_id` → `organisaties.id` (foreign key)

**Waarom nieuw:**

- Organisaties moeten hun publieke boekingspagina kunnen branden
- Elke organisatie heeft eigen defaults voor person types, extras, deposit settings
- Deze instellingen zijn specifiek voor de booking module en bestonden nog niet

**Waarom Engels:**

- Nieuwe entiteiten krijgen Engelse namen (beslissing 3.2)

---

### 3.2 `trip_booking_settings`

**Rol:** Per-reis overrides van de organisatiedefaults. Bevat alleen overrides - nooit de kamertypen zelf (die komen uit `room_type_counts`).

**Bevat:**

- Overrides voor branding (optioneel)
- Overrides voor extras config
- Overrides voor personen config
- Overrides voor deposit settings (percentage kan per trip anders zijn)
- Overrides voor payment methods
- Overrides voor reisinfo text
- Overrides voor FAQ

**Relaties:**

- `trip_id` → `trips.id` (foreign key)
- `organisation_id` → `organisaties.id` (foreign key, voor validatie)

**Waarom nieuw:**

- Elke reis kan andere instellingen hebben dan de organisatiedefaults
- Bijvoorbeeld: verschillende deposit percentages per trip
- Kamertypes zelf komen uit `room_type_counts`, niet uit deze tabel

**Waarom Engels:**

- Nieuwe entiteiten krijgen Engelse namen (beslissing 3.2)

---

### 3.3 `bookings`

**Rol:** Hoofdtabel voor alle boekingen. Bevat alle informatie over een boeking.

**Bevat:**

- `booking_number` - Uniek boekingsnummer (bijv. BOOKING-{trip.reiscode}--{increment})
- `organisation_id` - Organisatie die de boeking ontvangt
- `trip_id` - Reis die geboekt wordt
- `main_pilgrim_id` - ID van de hoofdboeker (foreign key naar `pilgrims.id`)
- `pilgrims_count` - Totaal aantal pelgrims in deze boeking
- `total_amount` - Totaalbedrag van de boeking
- `rooms_amount` - Bedrag voor kamers
- `extras_amount` - Bedrag voor extra's
- `room_selection` (JSON) - Snapshot van gekozen kamers (flexibel, voorkomt complexe nieuwe tabellen)
- `extras_selection` (JSON) - Snapshot van gekozen extra's
- `payment_method` - Betaalmethode (full/deposit)
- `booking_status` - Status van de boeking (pending / confirmed / cancelled)
- `payment_status` - Status van de betaling (unpaid / deposit_paid / paid / failed)
- Timestamps (created_at, updated_at)

**Relaties:**

- `organisation_id` → `organisaties.id`
- `trip_id` → `trips.id`
- `main_pilgrim_id` → `pilgrims.id`

**Waarom nieuw:**

- Bestaande `trips` en `pilgrims` tabellen zijn niet ontworpen voor online boekingen
- Boekingen hebben eigen status tracking (booking_status, payment_status)
- JSON storage voor room/extras selection is flexibel en voorkomt complexe nieuwe tabellen

**Waarom Engels:**

- Nieuwe entiteiten krijgen Engelse namen (beslissing 3.2)

---

### 3.4 `booking_pilgrims`

**Rol:** Alle pelgrims in een boeking (zowel hoofdboeker als medereizigers). Bevat minimale gegevens tijdens booking, wordt later aangevuld via na-boekingsflow.

**Bevat:**

- `booking_id` - Foreign key naar `bookings.id`
- `pilgrim_id` - Foreign key naar `pilgrims.id` (nullable, wordt later gevuld)
- Minimale gegevens:
  - Voornaam, achternaam
  - E-mailadres
  - Telefoon (optioneel)
  - Geboortedatum (optioneel)
  - Is hoofdboeker (boolean)
- Timestamps

**Relaties:**

- `booking_id` → `bookings.id`
- `pilgrim_id` → `pilgrims.id` (nullable, wordt later gekoppeld)

**Waarom nieuw:**

- Tijdens booking worden alleen minimale gegevens verzameld
- Later worden volledige gegevens aangevuld via na-boekingsflow
- Koppeling naar `pilgrims` en `trip_pilgrims` gebeurt later

**Waarom Engels:**

- Nieuwe entiteiten krijgen Engelse namen (beslissing 3.2)

---

### 3.5 `booking_payments`

**Rol:** Een rij per Stripe-betaling. Trackt alle betalingen (full, deposit, remainder) voor een boeking.

**Bevat:**

- `booking_id` - Foreign key naar `bookings.id`
- `payment_type` - Type betaling (full / deposit / remainder)
- `amount` - Bedrag van deze betaling
- `payment_intent_id` - Stripe Payment Intent ID
- `checkout_session_id` - Stripe Checkout Session ID
- `stripe_status` - Status van de betaling bij Stripe
- `application_fee_amount` - Platform fee voor Rihlaah (via Stripe Connect)
- Timestamps

**Relaties:**

- `booking_id` → `bookings.id`

**Waarom nieuw:**

- Stripe Connect integratie vereist aparte tracking van betalingen
- Een boeking kan meerdere betalingen hebben (deposit + remainder)
- Platform fees moeten worden getrackt

**Waarom Engels:**

- Nieuwe entiteiten krijgen Engelse namen (beslissing 3.2)

---

### 3.6 `booking_notes`

**Rol:** Notities op een booking door organisatoren. Voor interne communicatie en opmerkingen.

**Bevat:**

- `booking_id` - Foreign key naar `bookings.id`
- `note` - Tekst van de notitie
- `created_by` - ID van de organisator die de notitie heeft gemaakt
- Timestamps

**Relaties:**

- `booking_id` → `bookings.id`
- `created_by` → `users.id` (of organisator tabel)

**Waarom nieuw:**

- Organisatoren moeten notities kunnen toevoegen aan boekingen
- Dit is specifiek voor de booking module

**Waarom Engels:**

- Nieuwe entiteiten krijgen Engelse namen (beslissing 3.2)

---

## 4. Aanpassingen aan bestaande tabellen

### 4.1 `pilgrims` - Nullable velden

**Velden die nullable worden:**

- Verplichte velden die tijdens booking nog niet bekend zijn
- Bijvoorbeeld: volledige adresgegevens, paspoortnummer, etc.
- Exacte velden worden bepaald tijdens implementatie

**Waarom:**

- Booking flow vraagt alleen minimale gegevens (naam, email, telefoon)
- Volledige gegevens worden later aangevuld via na-boekingsflow
- Dit voorkomt dat gebruikers de booking flow moeten verlaten om verplichte velden in te vullen

---

### 4.2 `organisaties` - Nieuwe kolommen

**Nieuwe kolom:**

- `stripe_account_id` - Stripe Connect account ID van de organisatie

**Waarom:**

- Stripe Connect integratie vereist dat elke organisatie een connected account heeft
- Betalingen gaan direct naar de organisatie (niet naar Rihlaah)
- Rihlaah ontvangt application fees via Stripe Connect

---

### 4.3 `room_type_counts` - Nieuwe kolommen

**Nieuwe kolommen:**

- `price_per_person` - Prijs per persoon voor dit kamertype op deze trip
- `is_bookable` - Boolean: kan dit kamertype geboekt worden via de publieke booking pagina?
- `price_label` - Optionele label voor de prijs (bijv. "Vanaf p.p.")

**Waarom:**

- Kamerprijzen komen in `room_type_counts.price_per_person`, niet in een nieuwe tabel (beslissing 3.4)
- Prijzen zijn trip-specifiek (zelfde kamertype kan verschillende prijzen hebben per trip)
- `is_bookable` bepaalt welke kamertypes zichtbaar zijn op de publieke booking pagina
- `price_label` geeft organisatoren flexibiliteit in hoe prijzen worden weergegeven

---

## 5. Booking Flow

### 5.1 Publieke boekingspagina

**URL structuur:**
`book.rihlaah.com/[organisatienaam]/[reisnaam]`

**Inhoud:**

- Logo, kleuren, header image (uit `organization_booking_settings` en `trip_booking_settings`)
- Info-blokken met reisinformatie
- Kamertypes + prijzen (uit `room_type_counts` waar `is_bookable = true`)
- Extra's (uit `organization_booking_settings` of `trip_booking_settings`)
- FAQ (uit `organization_booking_settings` of `trip_booking_settings`)

**Data bronnen:**

- `organization_booking_settings` - Default instellingen
- `trip_booking_settings` - Per-trip overrides
- `room_type_counts` - Kamertypes en prijzen
- `trips` - Reisinformatie

**Tabs:**

- "Prijzen en boeken" - Actieve tab, toont booking flow
- "Reisinformatie" - Gedetailleerde trip informatie
- "Veelgestelde vragen" - FAQ accordion

**"Zo ziet uw reis eruit":**

- Dynamische visualisatie op basis van trip data en activiteiten
- Timeline van de reis (vluchten, verblijf, transport)

---

### 5.2 Stap 1: Kamers en extra's selecteren

**Functionaliteit:**

- Klant selecteert aantal personen per type (Volwassenen, Kinderen, Baby's)
- Klant selecteert kamertypes met quantities (elke quantity = aantal personen dat een plekje boekt)
- Klant selecteert extra's met quantities
- Real-time prijsberekening (server-side via API)

**Validatie:**

- Totaal aantal personen (stap 1) = Som van alle quantities bij kamertypes (stap 2)
- Bijvoorbeeld: 3 personen = 1x 1-persoonskamer (1) + 2x 3-persoonskamer (2) = 3 plekjes ✓

**Prijsberekening:**

- Server-side via `POST /booking/calculate` API
- Input: trip_id, organisation_id, room_selection, extras_selection, pilgrims_count, payment_method
- Output: rooms_amount, extras_amount, total_amount, deposit_amount, is_deposit_enabled
- Gebruikt `room_type_counts.price_per_person` voor kamerprijzen
- Gebruikt extras prijzen uit settings
- Berekent deposit als deposit is enabled

**UI:**

- Links: Person types selectie, kamertypes met afbeeldingen en details, extra's
- Rechts: Sticky sidebar "Uw boeking" met:
  - Reisdata
  - Personen overzicht
  - Kamers overzicht
  - Extra's overzicht
  - Prijs overzicht (subtotaal, korting [niet in MVP], totaal)
  - Betaalopties (Aanbetaling X% / Volledig betalen)
  - "Boeken" knop

---

### 5.3 Stap 2: Hoofdboeker

**Functionaliteit:**

- Klant vult gegevens in van hoofdboeker:
  - Aanhef (De heer/Mevrouw)
  - Voornaam, Achternaam
  - Adres, Postcode, Plaats, Land
  - Geboortedatum
  - Telefoon
  - E-mailadres
- Waarschuwing: "Let op! De gegevens moeten overeenkomen met de gegevens op uw paspoort!"
- Privacy checkbox
- Betaalmethoden selectie (iDEAL, Creditcard, Contant betalen op kantoor)

**Backend acties:**

- Minimale pilgrim entry wordt aangemaakt in `pilgrims` tabel
- Booking wordt aangemaakt in `bookings` tabel (status: pending, payment_status: unpaid)
- `booking_pilgrims` entry wordt aangemaakt voor hoofdboeker
- `main_pilgrim_id` wordt gekoppeld aan de booking

**UI:**

- Links: Formulier met alle velden
- Rechts: "Uw boeking" samenvatting met:
  - Reis details
  - Boekingsoverzicht (aantal reizigers, kamers, extra's)
  - Betaaloverzicht tabel
  - Betaalmethoden
  - Privacy checkbox
  - "Boeken" knop

---

### 5.4 Stap 3: Stripe Connect betaling

**Functionaliteit:**

- Wanneer klant op "Boeken" drukt in Stap 2:
  - Backend roept Stripe Connect API aan
  - Stripe Checkout Session wordt aangemaakt via connected account (organisatie's `stripe_account_id`)
  - Klant wordt doorgestuurd naar Stripe Checkout pagina
  - Betaling wordt verwerkt door Stripe

**Stripe Connect:**

- Betalingen gaan direct naar organisatie (connected account)
- Rihlaah ontvangt application fees
- Webhook verwerkt betalingsresultaat

**Na betaling:**

- Webhook ontvangt betalingsbevestiging
- `booking_status` wordt bijgewerkt naar `confirmed`
- `payment_status` wordt bijgewerkt naar `paid` of `deposit_paid`
- `booking_payments` entry wordt aangemaakt
- Klant krijgt bevestigingsmail

---

### 5.5 Webhook

**Functionaliteit:**

- Stripe webhook ontvangt betalingsbevestiging
- Valideert betaling (vergelijkt bedrag met server-calculated waarde)
- Update `booking_status` en `payment_status`
- Maakt `booking_payments` entry aan
- Stuurt bevestigingsmail naar klant

**Security:**

- Webhook signature verificatie
- Bedrag validatie (voorkomt fraud)
- Idempotency checks

---

### 5.6 After-booking flow (medepelgrims aanvullen + koppeling)

**Token systeem:**

- Hoofdboeker krijgt e-mail met beveiligde token-URL
- URL: `book.rihlaah.com/complete-booking/[token]`

**Functionaliteit:**

- Klant ziet welke pelgrims nog ontbreken (hoofdboeker + medereizigers)
- Klant vult gegevens in voor:
  - Hoofdboeker (aanvullen van minimale gegevens)
  - Medereizigers (volledige gegevens)
- Voor elke pelgrim:
  - Volledige `pilgrims` entry wordt aangemaakt (of bijgewerkt voor hoofdboeker)
  - `booking_pilgrims.pilgrim_id` wordt gekoppeld
  - `trip_pilgrims` entry wordt aangemaakt
  - Pelgrim wordt automatisch in groep ingedeeld (bestaande logica)

**Validatie:**

- Token verificatie
- Booking ownership verificatie
- Gegevens validatie (paspoortgegevens, etc.)

---

## 6. API's die gebouwd moeten worden

### 6.1 Public booking config

**Endpoint:** `GET /api/booking/public/[organisation-slug]/[trip-slug]`  
**Functionaliteit:** Haalt alle configuratie op voor de publieke boekingspagina:

- Branding (logo, kleuren, header image)
- Reisinformatie
- Kamertypes (uit `room_type_counts` waar `is_bookable = true`)
- Extra's
- FAQ
- Trip details

**Data bronnen:**

- `organization_booking_settings`
- `trip_booking_settings` (overrides)
- `room_type_counts`
- `trips`

---

### 6.2 Price calculation

**Endpoint:** `POST /api/booking/calculate`  
**Functionaliteit:** Berekent prijs voor geselecteerde kamers en extra's (server-side!).

**Input:**

```json
{
  "trip_id": "uuid",
  "organisation_id": "uuid",
  "room_selection": [
    { "room_type_id": "uuid", "quantity": 2 },
    { "room_type_id": "uuid", "quantity": 1 }
  ],
  "extras_selection": [{ "extra_id": "uuid", "quantity": 2 }],
  "pilgrims_count": 5,
  "payment_method": "full" // of "deposit"
}
```

**Output:**

```json
{
  "rooms_amount": 5495,
  "extras_amount": 200,
  "total_amount": 5695,
  "deposit_amount": 1423.75,
  "is_deposit_enabled": true
}
```

**Waarom server-side:**

- Security (voorkomt manipulatie)
- Consistentie
- Toekomstige logica (kortingen, etc.)
- Stripe metadata validatie

**Gebruikt in:**

- Step 1: Live prijs update
- Step 2: Review prijzen
- Step 3: Stripe Checkout Session
- Webhook: Validatie

---

### 6.3 Create booking

**Endpoint:** `POST /api/booking/create`  
**Functionaliteit:** Maakt een nieuwe boeking aan (Stap 2).

**Input:**

- Hoofdboeker gegevens
- Room selection (JSON)
- Extras selection (JSON)
- Pilgrims count
- Payment method

**Acties:**

- Valideert prijs (roept price calculation aan)
- Maakt minimale pilgrim entry aan
- Maakt booking aan (status: pending)
- Maakt booking_pilgrims entry aan voor hoofdboeker
- Retourneert booking_id voor Stripe Checkout

---

### 6.4 Stripe checkout session

**Endpoint:** `POST /api/booking/[booking-id]/checkout`  
**Functionaliteit:** Maakt Stripe Checkout Session aan via connected account.

**Acties:**

- Haalt organisatie's `stripe_account_id` op
- Berekent prijs (server-side)
- Maakt Stripe Checkout Session aan
- Retourneert checkout URL

**Stripe Connect:**

- Gebruikt organisatie's connected account
- Application fee voor Rihlaah
- Metadata: booking_id, calculated_amount

---

### 6.5 Stripe webhook

**Endpoint:** `POST /api/webhooks/stripe`  
**Functionaliteit:** Verwerkt Stripe webhook events.

**Events:**

- `checkout.session.completed` - Betaling succesvol
- `payment_intent.succeeded` - Betaling bevestigd
- `payment_intent.payment_failed` - Betaling gefaald

**Acties:**

- Verifieert webhook signature
- Valideert bedrag (tegen server-calculated waarde)
- Update `booking_status` en `payment_status`
- Maakt `booking_payments` entry aan
- Stuurt bevestigingsmail

---

### 6.6 Add booking pilgrims

**Endpoint:** `POST /api/booking/[booking-id]/pilgrims`  
**Functionaliteit:** Voegt pelgrims toe aan een boeking (na-boekingsflow).

**Input:**

- Token (voor authenticatie)
- Pelgrim gegevens (hoofdboeker + medereizigers)

**Acties:**

- Verifieert token
- Valideert booking ownership
- Maakt/update `pilgrims` entries
- Koppelt `booking_pilgrims.pilgrim_id`
- Maakt `trip_pilgrims` entries
- Groepsindeling (bestaande logica)

---

### 6.7 Booking list (organisator)

**Endpoint:** `GET /api/booking`  
**Functionaliteit:** Haalt alle boekingen op voor de ingelogde organisator.

**Filters:**

- Booking status
- Payment status
- Trip
- Datum range

**Output:**

- Lijst met booking number, hoofdboeker, status, payment status, aantal pelgrims, datum

**RLS:**

- Alleen boekingen van eigen organisatie

---

### 6.8 Booking detail

**Endpoint:** `GET /api/booking/[booking-id]`  
**Functionaliteit:** Haalt volledige booking details op.

**Output:**

- Hoofdboeker info
- Pelgrims lijst
- Kamerkeuzes (uit room_selection JSON)
- Extra's (uit extras_selection JSON)
- Betalingen
- Notities

**RLS:**

- Alleen organisatoren van dezelfde organisatie

---

### 6.9 Booking notes CRUD

**Endpoints:**

- `GET /api/booking/[booking-id]/notes` - Haal notities op
- `POST /api/booking/[booking-id]/notes` - Maak notitie aan
- `PUT /api/booking/[booking-id]/notes/[note-id]` - Update notitie
- `DELETE /api/booking/[booking-id]/notes/[note-id]` - Verwijder notitie

**Functionaliteit:**

- CRUD operaties voor booking notities
- Alleen organisatoren kunnen notities beheren

---

## 7. Beperkingen / dingen die je NIET mag doen

### 7.1 Geen bestaande tabellen of kolommen hernoemen

- Alle bestaande tabelnamen blijven zoals ze zijn (ook Nederlands)
- Alle bestaande kolomnamen blijven zoals ze zijn
- Geen structuurwijzigingen aan bestaande tabellen (behalve de afgesproken aanpassingen)

### 7.2 Geen alternatieve datamodellen verzinnen

- Gebruik exact de datamodel zoals beschreven in het contextdocument
- Geen auto-generatie van alternatieve modellen
- Geen eigen interpretaties van de structuur

### 7.3 Geen client-side prijsberekening

- Alle prijsberekening MOET server-side gebeuren
- Client-side mag alleen visuele updates doen
- Backend is single source of truth voor prijzen

### 7.4 Geen implementatie starten zonder opdracht

- Implementeer NIETS totdat expliciet gevraagd
- Wacht op stap-voor-stap opdrachten
- Dit document is alleen voor context en begrip

### 7.5 Geen nieuwe Nederlandse naamgeving voor nieuwe entiteiten

- Alle nieuwe tabellen krijgen Engelse namen
- Alle nieuwe kolommen krijgen Engelse namen
- Bestaande Nederlandse namen blijven zoals ze zijn

### 7.6 Geen afwijkingen van het .md-document

- Het contextdocument is de vaste waarheid
- Geen logica verzinnen die afwijkt van de beschreven flow
- Geen features toevoegen die niet in het document staan

---

## 8. Implementatievolgorde

**⚠️ Opmerking:** Het contextdocument bevat geen expliciete implementatievolgorde (Fase 0-6). Hieronder is een logische volgorde gebaseerd op de beschreven functionaliteit:

### Fase 0: Database Schema

- Nieuwe tabellen aanmaken:
  - `organization_booking_settings`
  - `trip_booking_settings`
  - `bookings`
  - `booking_pilgrims`
  - `booking_payments`
  - `booking_notes`
- Aanpassingen aan bestaande tabellen:
  - `pilgrims` - Velden nullable maken
  - `organisaties` - `stripe_account_id` toevoegen
  - `room_type_counts` - `price_per_person`, `is_bookable`, `price_label` toevoegen

### Fase 1: RLS Policies

- Row Level Security policies voor alle nieuwe tabellen
- Policies voor organisatoren (alleen eigen organisatie)
- Policies voor publieke booking pagina (read-only)

### Fase 2: API's - Core Booking

- Public booking config API
- Price calculation API
- Create booking API

### Fase 3: API's - Stripe Integratie

- Stripe checkout session API
- Stripe webhook handler
- Payment status updates

### Fase 4: API's - Admin & After-booking

- Booking list API (organisator)
- Booking detail API
- Booking notes CRUD API
- Add booking pilgrims API (na-boekingsflow)

### Fase 5: UI - Publiekszijde

- Publieke boekingspagina (landing page)
- Stap 1: Kamers en extra's selecteren
- Stap 2: Hoofdboeker formulier
- Stap 3: Betaling (Stripe Checkout redirect)
- After-booking flow (token-based)

### Fase 6: UI - Organisatorzijde

- Bookingsoverview (tabel)
- Booking detailpage
- Default booking configuration
- Trip booking configuration

---

**Einde samenvatting. Dit document dient als referentie voor de volledige booking module context.**
