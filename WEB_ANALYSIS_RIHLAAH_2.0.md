# Web & Datamodel Analyse – Rihlaah 2.0

**Doel:** Inzicht in de huidige web-app en het Supabase-datamodel t.b.v. de strategische pivot naar Rihlaah 2.0: van B2B SaaS (vaste reisbureau-pakketten, 1 gids per reis) naar een **B2B2C marktplaats voor de DIY-pelgrim** met cohorten (vluchtnummer), estafette-begeleiding en reisbureaus als groothandel voor losse vluchten/kamers.

---

## 1. HUIDIG DATAMODEL

Overzicht van de relevante tabellen en relaties in Supabase (op basis van `lib/types.ts`, migrations, `lib/database.ts` en schema-referenties).

### 1.1 Organisaties & Gebruikers

| Tabel                             | Doel                                                                                 | Belangrijke relaties                                                                                                     |
| --------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| **organisaties**                  | Reisbureau/organisatie (bedrijfsnaam, contact, facturatie, slug, status).            | Heeft veel organisatoren, reizen, gidsen, pelgrims, boekingen.                                                           |
| **organisatoren**                 | Organisator-rol binnen één organisatie (voornaam, achternaam, email, status).        | `organisatie_id` → organisaties. Optioneel `user_id` → auth.                                                             |
| **users**                         | Centrale gebruikers-/roltabel (auth_user_id, email, role[], organisatie_id, status). | `auth_user_id` → auth.users. Eén user kan meerdere rijen hebben (multi-org: admin, organisator, guide, pilgrim per org). |
| **subscription_plans**            | Abonnementsplannen (naam, prijs, price_per_pax, organisatoren, actieve_reizen).      | —                                                                                                                        |
| **organization_subscriptions**    | Koppeling organisatie ↔ plan (start/eind_datum, status, custom_price_per_pax).       | `organisatie_id` → organisaties, `plan_id` → subscription_plans.                                                         |
| **organization_invoice_payments** | Facturatiestatus per organisatie per maand/jaar (open/paid).                         | `organisation_id` → organisaties.                                                                                        |

**Rollen in `users.role`:** `admin` | `organisator` | `guide` | `pilgrim`. Een user kan meerdere rollen hebben (verschillende rijen of array per organisatie).

### 1.2 Reizen (Trips)

| Tabel                   | Doel                                                                                                 | Belangrijke relaties                                                                                 |
| ----------------------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| **trips**               | Één reis van een organisatie (reisnaam, reiscode, start/einddatum, status, aantal_dagen).            | `organisatie_id` → organisaties. **begeleider_id** → guides (optioneel: één hoofdgids voor de reis). |
| **trip_settings**       | Defaults per organisatie (max_groepsgrootte, reisschema-notificaties, survey, deactivatie pelgrims). | `organisatie_id` → organisaties. Trips kunnen deze overschrijven.                                    |
| **trip_flights**        | Vluchtsegmenten van een reis (heen/terug, leg_order, airline, flight_number, luchthavens, tijden).   | `trip_id` → trips.                                                                                   |
| **trip_accommodations** | Accommodaties (stad, hotel, check-in/out).                                                           | `trip_id` → trips.                                                                                   |
| **trip_transport**      | Transportsegmenten (route, type, datum, tijd).                                                       | `trip_id` → trips.                                                                                   |
| **room_type_counts**    | Kamertypes per accommodatie (room_type, count, price_per_person, is_bookable).                       | `accommodation_id` → trip_accommodations.                                                            |
| **room_availability**   | Concrete kamers (room_number, room_type, max_occupancy, is_available, gender_type).                  | `accommodation_id` → trip_accommodations.                                                            |
| **room_assignments**    | Toewijzing pelgrim ↔ kamer.                                                                          | `room_availability_id`, `pilgrim_id`.                                                                |
| **activiteiten**        | Reisschema per dag (reis_id, datum, tijd, naam, omschrijving, is_manual).                            | `reis_id` → trips.                                                                                   |

**Kern:** Een reis hoort bij **één organisatie**. Er is één optionele hoofdgids (`trips.begeleider_id`). Vluchten/accommodaties/transport/activiteiten zijn eigendom van die ene reis.

### 1.3 Groepen & Begeleiding

| Tabel               | Doel                                                                      | Belangrijke relaties                                                                                                                             |
| ------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| **groups**          | Groep binnen een reis (group_name, max_pilgrims).                         | `trip_id` → trips. **guide_id** → guides (optioneel: één gids per groep).                                                                        |
| **group_pilgrims**  | Koppeling pelgrim ↔ groep.                                                | `group_id` → groups, `pilgrim_id` → pilgrims. UNIQUE(group_id, pilgrim_id); pelgrim kan in meerdere groepen van **verschillende** reizen zitten. |
| **guides**          | Gids (persoonsgegevens, documenten, organisatie).                         | `organisatie_id` → organisaties.                                                                                                                 |
| **guide_documents** | Documenten van gids.                                                      | `guide_id` → guides.                                                                                                                             |
| **guide_travels**   | (Legacy/denormalized) reizen van gids (travel_name, travel_date, status). | `guide_id` → guides.                                                                                                                             |

**Kern:** Begeleiding is dubbel gemodelleerd: (1) **trips.begeleider_id** = één gids voor de hele reis, (2) **groups.guide_id** = één gids per groep. Een pelgrim zit in één groep per reis en heeft daarmee feitelijk **één gids per reis** (niet meerdere gidsen in een estafette).

### 1.4 Pelgrims & Koppeling aan Reizen/Boekingen

| Tabel                 | Doel                                                                                | Belangrijke relaties                                                     |
| --------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| **pilgrims**          | Pelgrim (persoonsgegevens, documenten, organisatie).                                | `organisatie_id` → organisaties. Optioneel `auth_user_id` → auth.        |
| **trip_pilgrims**     | Koppeling pelgrim ↔ reis (pelgrim doet mee aan reis).                               | `trip_id` → trips, `pilgrim_id` → pilgrims.                              |
| **booking_pilgrims**  | Persoon per boeking (main booker of medereiziger; placeholder of echte pilgrim_id). | `booking_id` → bookings. Na profile completion: `pilgrim_id` → pilgrims. |
| **pilgrim_documents** | Documenten van pelgrim.                                                             | `pilgrim_id` → pilgrims.                                                 |
| **pilgrim_notes**     | Notities over pelgrim.                                                              | `pilgrim_id` → pilgrims.                                                 |

**Kern:** Pelgrim hoort bij **één organisatie**. Hij komt op een reis via een **boeking** (booking → trip); daarna wordt hij in **trip_pilgrims** en **group_pilgrims** gezet. Groepen worden o.a. bij import/refresh gevuld; eerste groep kan de trip-gids krijgen.

### 1.5 Boekingen & Betalingen

| Tabel                   | Doel                                                                                                                                                                                | Belangrijke relaties                                                                           |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| **bookings**            | Één boeking (booking_number, organisation_id, trip_id, pilgrims_count, total/deposit, room_selection, payment_method, booking_status, payment_status, discount_code_id, total_fee). | `organisation_id` → organisaties, `trip_id` → trips. `main_pilgrim_id` → pilgrims (optioneel). |
| **booking_pilgrims**    | Regels van de boeking (main/medereiziger, pilgrim_id na invullen).                                                                                                                  | `booking_id` → bookings.                                                                       |
| **booking_payments**    | Betalingen (Stripe session/intent, bedrag, status).                                                                                                                                 | `booking_id` → bookings.                                                                       |
| **stripe_event_log**    | Idempotentie webhooks (event_id).                                                                                                                                                   | Referentie naar booking/payment.                                                               |
| **discount_codes**      | Kortingscodes (organisatie, code, type, scope, max_uses).                                                                                                                           | `organisatie_id` → organisaties.                                                               |
| **discount_code_trips** | Koppeling kortingscode ↔ reizen.                                                                                                                                                    | discount_code_id, trip_id.                                                                     |

**Kern:** Boeking is altijd gekoppeld aan **één organisatie** en **één trip**. Betalingen lopen via Stripe (checkout session / payment intent); status wordt o.a. via webhooks bijgewerkt. Fee = pilgrims_count × price_per_pax (subscription).

### 1.6 Overige

- **mail_logs**: E-mailverzendingen (booking_id, category, etc.).
- **booking_analytics_events**: Funnel-events per trip/session (view_page, purchase_completed, etc.).
- **admin_whitelist**, **backup_metadata**, tokens voor booking-completion, etc.

---

## 2. HUIDIGE WEB-FLOWS

### 2.1 Organisator maakt een reis aan

1. **Dashboard:** Organisator kiest "Nieuwe reis" (`/dashboard/organisator/reizen/nieuw`).
2. **Formulier:** Invullen reisnaam, reiscode, datums, aantal dagen, optioneel **begeleider** (één gids uit eigen organisatie), instellingen (max groepsgrootte, reisschema, etc.).
3. **API:** `POST /api/trips` met `organisatieId` (uit sessie) en formData. Backend controleert rol (organisator/admin), haalt trip_settings op, genereert unieke reiscode, insert in **trips**.
4. **Vluchten:** Frontend roept `tripService.createFlight(tripId, segment)` aan voor heen/terug met **leg_order** (meerdere segmenten mogelijk).
5. **Accommodaties / transport / kamers:** Worden per reis toegevoegd (trip_accommodations, room_type_counts, trip_transport). Reisschema: **activiteiten** per dag (reis_id, datum, tijd, naam).
6. **Publicatie:** Trip kan worden gepubliceerd (`reis_publiceren_op_site`); slug gebruikt voor publieke boekingspagina.

**Kern:** Eén reis = één organisatie, één pakket (eigen vluchten/hotels), één optionele hoofdgids.

### 2.2 Pelgrims worden toegevoegd / geboekt

**A. Handmatig door organisator**

- Nieuwe pelgrim: `/dashboard/organisator/pelgrims/nieuw` → pilgrim wordt aangemaakt met `organisatie_id`, optioneel gekoppeld aan user (auth).
- Pelgrim aan reis toevoegen: via reis-detail, kamerindeling of **import** (CSV). Import maakt pilgrims aan, koppelt aan trip (**trip_pilgrims**), roept **groupService.autoAssignPilgrimsWithBookingLogic** aan en koppelt **begeleider_id** van de reis aan de eerste groep.

**B. Publieke boeking (DIY-achtig)**

1. **Landing:** `/book/[orgSlug]/[tripSlug]` – trip opgehaald via organisatie-slug + trip-slug (beide van **één** organisatie).
2. **Stappen:** Kamers kiezen, extras, reizigers (volwassenen/kinderen/baby’s), betaalwijze (full/deposit), eventueel kortingscode.
3. **API:** `POST /api/booking/create` met trip_id, organisation_id, main_booker, travelers, room_selection, calculated_amounts, payment_method, payment_provider. Backend valideert trip bij organisatie, roept **rpc_create_booking_with_pilgrims** aan → insert **bookings** + **booking_pilgrims** (placeholders).
4. **Betaling:** Bij Stripe/IDEAL → redirect naar Stripe; na betaling webhook → booking_status/payment_status update. Bij cash → boeking kan direct confirmed zijn.
5. **Profile completion:** Pelgrim krijgt link (token) naar `/booking/complete-profile`; invullen persoonsgegevens → **rpc_complete_booking_with_pilgrims** maakt/update **pilgrims**, koppelt aan **booking_pilgrims** en **trip_pilgrims**, gebruikt organisatie van de boeking.
6. **Groepen:** Na import of refresh-groups worden pelgrims over groepen verdeeld; **eerste groep** kan de trip-**begeleider_id** als **guide_id** krijgen.

**Kern:** Boeking is altijd aan één trip van één organisatie. Pelgrim wordt aan die organisatie en die reis gekoppeld; groepsindeling is per reis, niet per vlucht/cohort.

### 2.3 Gidsen toegewezen aan reis/groep

- **Reisniveau:** Bij aanmaken/bewerken reis kiest organisator één **begeleider** (guides van eigen organisatie) → `trips.begeleider_id`.
- **Groepniveau:** Groepen hebben optioneel **guide_id**. Bij refresh-groups / import: eerste groep krijgt `trip.begeleider_id` als guide. Andere groepen kunnen handmatig een andere gids krijgen (zelfde organisatie).
- **App/API:** Guide ziet “zijn” reizen via `trips.begeleider_id` of `groups.guide_id` (`/api/users/[id]/guide-trips`).

**Kern:** Per reis/groep is er steeds **één gids**; geen meerdere gidsen per pelgrim in een estafette, geen koppeling “gids per vlucht” of “gids per segment”.

---

## 3. KNELPUNTEN (GAP-ANALYSE)

Wat in de huidige architectuur en database Rihlaah 2.0 **blokkeert**:

### 3.1 Cohorten op basis van vluchtnummer

- **Huidig:** Pelgrims worden gegroepeerd in **groups** per **trip**; groepsgrootte en toewijzing zijn gebaseerd op boekingslogica (kamers, max_groepsgrootte), niet op vluchtnummer.
- **Gap:** Er is geen concept “cohort” of “vluchtgroep” (bijv. SV216). **trip_flights** zijn eigendom van één trip; er is geen entiteit “losse vlucht die meerdere cohorten/reizen kan voeden”.
- **Gevolg:** DIY-pelgrims die alleen een vlucht delen (zelfde vluchtnummer, verschillende reisbureaus of losse boekingen) kunnen in het huidige model niet als cohort worden gegroepeerd.

### 3.2 Estafette-model (meerdere begeleiders per pelgrim)

- **Huidig:** Per reis: één `trips.begeleider_id`. Per groep: één `groups.guide_id`. Een pelgrim zit in één groep per reis → feitelijk **één gids per reis**.
- **Gap:** Geen model voor “segment” of “etappe” (Schiphol Host → Remote Concierge → Jeddah Bus Host → Mekka City Guide). Geen koppeltabel “pelgrim ↔ gids per periode/segment/vlucht”.
- **Gevolg:** Estafette-begeleiding (handover tussen meerdere gidsen voor dezelfde pelgrim) past niet in het huidige schema.

### 3.3 Reis = 1 organisatie, 1 vast pakket

- **Huidig:** `trips.organisatie_id` is verplicht; alle boekingen, pilgrims, groepen, vluchten en accommodaties van die reis horen bij die ene organisatie.
- **Gap:** Geen concept “aanbod” of “inventory” dat een reisbureau als groothandel aanbiedt (onverkochte vluchten/kamers) en dat door het platform of door meerdere partijen wordt geconsumeerd. Geen multi-tenant trip of gedeelde inventory.
- **Gevolg:** B2B2C-marktplaats waar reisbureaus losse vluchten/kamers aanbieden aan DIY-pelgrims past niet zonder fundamentele aanpassing van trips en boekingen.

### 3.4 Pelgrim = 1 organisatie

- **Huidig:** `pilgrims.organisatie_id` is de eigenaar; pelgrim wordt gecreëerd in de context van een boeking/organisatie en blijft aan die organisatie gekoppeld.
- **Gap:** Bij een marktplaats kan een pelgrim producten van meerdere aanbieders kopen (vlucht bij A, kamer bij B). Dat vereist ofwel een pelgrim die niet aan één organisatie is gebonden, ofwel een expliciet “marketplace”-account met koppelingen naar meerdere transacties/aanbieders.
- **Gevolg:** DIY-pelgrim die losse onderdelen bij verschillende bureaus boekt, past niet in het huidige “pelgrim hoort bij één org”-model.

### 3.5 Boeking = 1 trip, 1 organisatie

- **Huidig:** `bookings` heeft `trip_id` en `organisation_id`; één boeking = één pakketreis van één organisatie (kamers + extras bij die trip).
- **Gap:** Geen “shopping cart” met meerdere producten (vlucht X, kamer Y) van verschillende aanbieders of van één groothandel-met-inventory.
- **Gevolg:** Losse vlucht + losse kamer als aparte boekbare eenheden vereisen een ander boekings- en betalingsmodel.

### 3.6 Vluchten als onderdeel van één trip

- **Huidig:** `trip_flights` zijn gekoppeld aan één `trip_id`; vluchten definiëren het pakket van die reis, niet een herbruikbaar “vluchtaanbod” dat aan meerdere cohorten of reizen gekoppeld kan worden.
- **Gap:** Geen entiteit “vluchtaanbod” (bijv. SV216 op datum X) die door reisbureaus wordt aangeboden en waar pelgrims op kunnen “inschrijven” als cohort.
- **Gevolg:** Cohort op basis van vluchtnummer vereist een nieuw niveau van abstractie (vlucht als verhandelbare eenheid / cohort-definiërend).

### 3.7 Activiteiten/reisschema gekoppeld aan één reis

- **Huidig:** **activiteiten** hebben `reis_id` → trips; reisschema is per reis.
- **Gap:** Bij estafette en cohorten kan het schema per segment/cohort of per gids verschillen; niet alles is meer “één reis, één schema”.
- **Gevolg:** Flexibeler reisschema (per cohort, per segment of per gids) vraagt om aanpassing van activiteiten-koppeling of nieuwe structuur.

---

## 4. KEEP, TRASH & MODIFY

### 4.1 KEEP (hergebruiken waar mogelijk)

| Onderdeel                                           | Reden                                                                                                                   |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| **organisaties**                                    | Blijft centraal: reisbureaus als aanbieders/groothandel. Uitbreiden met bv. “marketplace_seller” of type.               |
| **users** (incl. multi-org, role[])                 | Rolmodel (admin, organisator, guide, pilgrim) blijft; eventueel uitbreiden met “marketplace_admin” of nieuwe rollen.    |
| **subscription_plans / organization_subscriptions** | Abonnementen en fee-logica (price_per_pax) kunnen blijven voor B2B-kant en platformfee.                                 |
| **pilgrims** (structuur persoonsgegevens)           | Velden (naam, documenten, medisch, etc.) herbruikbaar; **modify** voor koppeling (niet meer exclusief 1 organisatie).   |
| **guides**                                          | Gidsen blijven; **modify** voor koppeling aan segmenten/cohorten in plaats van alleen trip/groep.                       |
| **Auth & RLS-patterns**                             | Supabase auth, session, RLS-structuur behouden; policies aanpassen op nieuw model.                                      |
| **Stripe-integratie (booking_payments, webhooks)**  | Betalingsflow en idempotentie herbruikbaar; **modify** voor eventueel meerdere betalingen per “journey” of per product. |
| **E-mail (Resend, mail_logs)**                      | Templates en logging blijven bruikbaar.                                                                                 |
| **Publieke boekingsflow (UX)**                      | Stappen (kamers, reizigers, betaalwijze) als inspiratie; **modify** voor producten/cohorten in plaats van één trip.     |
| **Discount codes**                                  | Concept blijft; mogelijk uitbreiden naar marketplace-niveau of per aanbieder.                                           |

### 4.2 TRASH (uitfaseren of sterk terugbrengen)

| Onderdeel                                                               | Reden                                                                                                                                                      |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **trips.begeleider_id + groups.guide_id als “één gids per reis/groep”** | Vervangen door segment/estafette-model (zie Modify).                                                                                                       |
| **groups / group_pilgrims in huidige vorm**                             | Groepen zijn trip-gecentreerd en grootte-gebaseerd; cohorten zijn vlucht-gebaseerd. Of herdefiniëren als “cohort” (modify) of vervangen door cohort-tabel. |
| **Vaste koppeling trip ↔ organisatie als enige model**                  | Trip als “vast pakket van één org” past niet bij groothandel/inventory; concept “trip” moet kunnen veranderen (zie Modify).                                |
| **trip_flights als louter onderdeel van één trip**                      | Behouden als reis-specifieke vluchtinfo waar nodig; **trash** als enige plek waar vluchten leven – er moet “vluchtaanbod”/cohort-niveau bijkomen.          |
| **Dashboard flows “één reis, één gids, groepen vullen”**                | Organisator-flow voor vaste pakketten wordt anders: aanbieden van inventory, beheer cohorten, eventueel estafette-roosters. Oude flow kan grotendeels weg. |
| **Guide/pilgrim web-dashboard pagina’s**                                | Al verwijderd (app-only); geen actie.                                                                                                                      |

### 4.3 MODIFY (fundamenteel ombouwen)

| Onderdeel                  | Richting                                                                                                                                                                                                                                     |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **trips**                  | Optioneel: trip blijft voor “klassieke” pakketreizen; daarnaast of in plaats daarvan: **inventory/aanbod** (vluchten, kamers) per organisatie, met koppeling naar cohorten of “reizen” die uit meerdere producten bestaan.                   |
| **bookings**               | Uitbreiden of splitsen: naast “boeking = 1 trip” ook **order/cart** met meerdere regels (vlucht, kamer, etc.) en eventueel meerdere aanbieders; booking_pilgrims koppelen aan regels of aan cohort.                                          |
| **pilgrims**               | Losser koppelen aan organisatie: pelgrim kan bestaan zonder vaste org (marketplace-account) of met meerdere koppelingen (per transactie/cohort). trip_pilgrims-achtige koppeling naar **cohort** in plaats van alleen trip.                  |
| **Begeleiding**            | Nieuwe structuur: **segmenten** of **estafette-stappen** (periode, locatie, type) met koppeling **pelgrim ↔ gids per segment**; guides gekoppeld aan segmenten/cohorten, niet alleen aan trip/groep.                                         |
| **Cohorten**               | Nieuwe entiteit: **cohorts** (bijv. gedefinieerd door vluchtnummer + datum, of vluchtaanbod_id). Pelgrims worden aan cohort gekoppeld; groepsindeling wordt cohort-gebaseerd i.p.v. alleen trip + max_groepsgrootte.                         |
| **Vluchten**               | **Vluchtaanbod** of **inventory_flights**: door organisatie aangeboden vluchten (vluchtnummer, datum, etc.) die herbruikbaar zijn en cohorten kunnen definiëren; trip_flights kunnen daarvan afgeleid of gekoppeld zijn voor “pakketreizen”. |
| **Accommodaties / kamers** | Mogelijk **inventory_accommodations** of room_availability per aanbieder; boekbaar als los product naast of in combinatie met vlucht.                                                                                                        |
| **activiteiten**           | Koppeling uitbreiden: niet alleen reis_id, maar eventueel cohort_id of segment_id of guide_id, voor estafette-schema’s.                                                                                                                      |
| **Web flows**              | Organisator: aanmaken en beheren van **aanbod** (vluchten, kamers), eventueel cohorten, estafette-roosters. Pelgrim: zoeken op vlucht/cohort of reis, boeken van losse onderdelen of pakket, koppeling aan cohort.                           |
| **RLS & API**              | Policies en API-routes aanpassen op nieuwe tabellen (cohorts, segmenten, inventory, orders) en op meerdere organisaties per pelgrim/transactie waar nodig.                                                                                   |

---

## Samenvatting

- **Huidig:** Sterk B2B: één organisatie per reis/trip, één gids per reis/groep, pelgrims gekoppeld aan één org en gegroepeerd per trip (niet per vlucht), boeking = één trip.
- **Rihlaah 2.0:** Cohort op vluchtnummer, estafette-begeleiding, reisbureaus als groothandel. Dat vereist nieuwe/concepten (cohorts, vluchtaanbod, segmenten, meerdere gidsen per pelgrim) en aanpassing van trips, boekingen, pilgrims en begeleiding.
- **Keep:** Organisaties, users, abonnementen, Stripe/e-mail, basis pilgrim/guide-gegevens, auth/RLS-aanpak.
- **Trash:** Vaste “één gids per reis/groep”-model, groepen in huidige trip-gecentreerde vorm, trip als enige eenheid van verkoop.
- **Modify:** Trips → inventory/aanbod; bookings → orders/regels; pilgrims → marketplace-koppelingen; begeleiding → segmenten/estafette; nieuwe tabellen voor cohorts en vluchtaanbod; web flows en API’s hierop afstemmen.

Dit document dient als basis voor technische ontwerpbeslissingen en migratiestappen naar Rihlaah 2.0.
