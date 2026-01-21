# Regressie Testplan - Rihlaah MVP

**Versie:** 1.0  
**Datum:** 20-01-2026  
**Status:** Handmatig uitvoerbaar  
**Basis:** Codebase scan na merge van `feat/booking-analytics-funnel-tracking` → `main`

---

## 📋 Inhoudsopgave

1. [Dashboard: Admin](#1-dashboard-admin)
2. [Dashboard: Organisator](#2-dashboard-organisator)
3. [Public Pages](#3-public-pages)
4. [Booking Flow](#4-booking-flow)
5. [API & Backend](#5-api--backend)
6. [End-to-End (E2E) Master Scenarios](#6-end-to-end-e2e-master-scenarios)
7. [Edge Cases & Destructieve Tests](#7-edge-cases--destructieve-tests)

---

## 1. Dashboard: Admin

*Focus op: Global settings, Organisatie beheer, User masquerading, Data-isolatie.*

### 1.1 Authenticatie & Toegang

- [ ] **Test:** Admin kan inloggen met admin credentials
- [ ] **Test:** Niet-admin gebruiker wordt doorgestuurd naar juiste dashboard (organisator/guide/pilgrim)
- [ ] **Test:** Niet-ingelogde gebruiker wordt doorgestuurd naar `/login`
- [ ] **Test:** Admin kan uitloggen zonder errors

### 1.2 Admin Dashboard (`/dashboard/admin`)

- [ ] **Test:** Dashboard laadt zonder errors
- [ ] **Test:** KPI cards tonen correcte data (total_revenue, rooms_revenue, extras_revenue, total_bookings, active_pilgrims, active_organisations)
- [ ] **Test:** Date range filter werkt (today, 7days, 30days, year, custom)
- [ ] **Test:** Chart view switching werkt (Omzet, Boekingen, Nieuwe Pelgrims)
- [ ] **Test:** Top organisaties lijst toont correcte data
- [ ] **Test:** Payment status breakdown klopt (paid, deposit_paid, unpaid)
- [ ] **Test:** Payment providers breakdown klopt
- [ ] **Test:** Timeline grafiek toont correcte data per periode

### 1.3 Organisaties Beheer (`/dashboard/admin/organisaties`)

- [ ] **Test:** Admin kan nieuwe organisatie aanmaken (`/dashboard/admin/organisaties/nieuw`)
- [ ] **Test:** Admin kan organisatie details bekijken (`/dashboard/admin/organisaties/[id]`)
- [ ] **Test:** Admin kan organisatie wijzigen (bedrijfsnaam, slug, status)
- [ ] **Test:** Admin kan organisatie verwijderen (soft delete)
- [ ] **Test:** Admin ziet ALLE organisaties (niet alleen eigen)
- [ ] **Test:** Organisatie status wijzigen (actief → inactief) werkt
- [ ] **Test:** Organisatie slug validatie (uniek, geen speciale karakters)

### 1.4 Gebruikers Beheer (`/dashboard/admin/gebruikers`)

- [ ] **Test:** Admin kan nieuwe gebruiker aanmaken
- [ ] **Test:** Admin kan gebruiker toewijzen aan organisatie
- [ ] **Test:** Admin kan rollen toewijzen (admin, organisator, guide, pilgrim)
- [ ] **Test:** Admin kan gebruiker details bekijken (`/dashboard/admin/gebruikers/[id]`)
- [ ] **Test:** Admin kan gebruiker verwijderen
- [ ] **Test:** Admin ziet ALLE gebruikers (cross-organisatie)

### 1.5 Abonnementen (`/dashboard/admin/abonnementen`)

- [ ] **Test:** Admin kan subscription plans bekijken
- [ ] **Test:** Admin kan subscription plan aanmaken (`/dashboard/admin/abonnementen/plan/nieuw`)
- [ ] **Test:** Admin kan subscription plan wijzigen
- [ ] **Test:** Admin kan organisatie abonnement toewijzen (`/dashboard/admin/abonnementen/organisatie/[id]`)
- [ ] **Test:** Limits worden correct toegepast (max actieve reizen, etc.)

### 1.6 Statistieken (`/dashboard/admin/statistieken`)

- [ ] **Test:** Statistieken pagina laadt zonder errors
- [ ] **Test:** Alle grafieken renderen correct
- [ ] **Test:** Date range filtering werkt
- [ ] **Test:** Data klopt met database queries

### 1.7 Finance (`/dashboard/admin/finance`)

- [ ] **Test:** Finance pagina laadt zonder errors
- [ ] **Test:** Revenue breakdown klopt
- [ ] **Test:** Payment status overview klopt

---

## 2. Dashboard: Organisator

*Focus op: Data-isolatie (RLS), Reizen beheer, Pelgrims beheer, Analytics, Performance.*

### 2.1 Authenticatie & Toegang

- [ ] **Test:** Organisator kan inloggen met organisator credentials
- [ ] **Test:** Organisator zonder rechten wordt doorgestuurd naar login
- [ ] **Test:** Organisator ziet alleen eigen organisatie data (RLS check)

### 2.2 Dashboard Overzicht (`/dashboard/organisator`)

- [ ] **Test:** Dashboard laadt zonder errors
- [ ] **Test:** Actieve reizen worden getoond
- [ ] **Test:** Aankomende reizen worden getoond
- [ ] **Test:** Weather data wordt geladen (Mekka, Medina)
- [ ] **Test:** Hijri date wordt getoond
- [ ] **Test:** Alerts worden getoond (actueel tab)
- [ ] **Test:** Alert categorieën worden correct gefilterd
- [ ] **Test:** Alert urgency levels worden correct getoond
- [ ] **Test:** Alert resolven werkt
- [ ] **Test:** Alert links werken correct

### 2.3 Reizen Beheer (`/dashboard/organisator/reizen`)

- [ ] **Test:** Reizen overzicht laadt zonder errors
- [ ] **Test:** Nieuwe reis aanmaken (`/dashboard/organisator/reizen/nieuw`)
- [ ] **Test:** Reis details bekijken (`/dashboard/organisator/reizen/[id]`)
- [ ] **Test:** Reis wijzigen (reisnaam, startdatum, einddatum, beschrijving)
- [ ] **Test:** Reis archiveren werkt
- [ ] **Test:** Reis status wijzigen (concept → actief → gearchiveerd)
- [ ] **Test:** Zoeken in reizen werkt
- [ ] **Test:** Sorteren op reizen werkt (reisnaam, startdatum, status)
- [ ] **Test:** Subscription limits worden gecontroleerd (max actieve reizen)

### 2.4 Reis Details (`/dashboard/organisator/reizen/[id]`)

- [ ] **Test:** Reis detail pagina laadt zonder errors
- [ ] **Test:** Alle tabs werken (Algemeen, Boeking-instellingen, Accommodaties, etc.)
- [ ] **Test:** Reis data kan worden gewijzigd
- [ ] **Test:** Booking settings kunnen worden opgeslagen
- [ ] **Test:** Room types kunnen worden toegevoegd/verwijderd
- [ ] **Test:** Room type prijzen kunnen worden ingesteld
- [ ] **Test:** Room type `is_bookable` toggle werkt
- [ ] **Test:** Zero-price warning modal verschijnt bij opslaan
- [ ] **Test:** Extras kunnen worden toegevoegd/verwijderd
- [ ] **Test:** Payment providers kunnen worden geconfigureerd
- [ ] **Test:** Discount codes kunnen worden toegevoegd
- [ ] **Test:** Template variabelen werken in beschrijvingen
- [ ] **Test:** Schedule kan worden toegevoegd/gewijzigd
- [ ] **Test:** Flights kunnen worden toegevoegd
- [ ] **Test:** Accommodaties kunnen worden toegevoegd
- [ ] **Test:** Transport kan worden toegevoegd
- [ ] **Test:** Activities kunnen worden toegevoegd

### 2.5 Pelgrims Beheer (`/dashboard/organisator/pelgrims`)

**⚠️ KRITIEK: Deze pagina heeft recent performance optimalisaties gekregen. Test grondig!**

#### 2.5.1 Basis Functionaliteit

- [ ] **Test:** Pelgrims pagina laadt zonder errors
- [ ] **Test:** Pelgrims lijst wordt getoond
- [ ] **Test:** Nieuwe pelgrim aanmaken (`/dashboard/organisator/pelgrims/nieuw`)
- [ ] **Test:** Pelgrim details bekijken (`/dashboard/organisator/pelgrims/[id]`)
- [ ] **Test:** Pelgrim wijzigen (naam, email, telefoon, etc.)
- [ ] **Test:** Pelgrim verwijderen werkt
- [ ] **Test:** Pelgrim foto upload werkt

#### 2.5.2 Zoeken (Search Text Column)

- [ ] **Test:** Zoeken in voornaam werkt
- [ ] **Test:** Zoeken in achternaam werkt
- [ ] **Test:** Zoeken in email werkt
- [ ] **Test:** Zoeken in mobiel nummer werkt
- [ ] **Test:** Zoeken met deelstring werkt (bijv. "Jan" vindt "Jan", "Janneke")
- [ ] **Test:** Zoeken is case-insensitive
- [ ] **Test:** Lege zoekterm toont alle pelgrims
- [ ] **Test:** Zoeken met speciale karakters (é, ü, etc.) werkt
- [ ] **Test:** Zoeken met emoji's (edge case)
- [ ] **Test:** Zoeken met SQL injection poging (security test)

#### 2.5.3 Debouncing (300ms)

- [ ] **Test:** Typen in zoekveld triggert niet direct query
- [ ] **Test:** Query wordt uitgevoerd na 300ms stilte
- [ ] **Test:** Snel typen annuleert oude queries (AbortController)
- [ ] **Test:** Geen race conditions bij snel typen
- [ ] **Test:** Pagina reset naar 0 bij nieuwe zoekopdracht

#### 2.5.4 Paginatie (Server-side)

- [ ] **Test:** Pagina 1 toont eerste 50 pelgrims
- [ ] **Test:** "Volgende" knop werkt
- [ ] **Test:** "Vorige" knop werkt
- [ ] **Test:** "Vorige" knop is disabled op pagina 1
- [ ] **Test:** "Volgende" knop is disabled op laatste pagina
- [ ] **Test:** Pagina indicator toont correcte nummers ("Pagina X van Y")
- [ ] **Test:** Paginatie werkt correct met zoekfilters
- [ ] **Test:** Paginatie reset bij nieuwe zoekopdracht

#### 2.5.5 Sorteren (Server-side)

- [ ] **Test:** Sorteren op voornaam (ascending) werkt
- [ ] **Test:** Sorteren op voornaam (descending) werkt
- [ ] **Test:** Sorteren op achternaam (ascending) werkt
- [ ] **Test:** Sorteren op achternaam (descending) werkt
- [ ] **Test:** Sorteren op email (ascending) werkt
- [ ] **Test:** Sorteren op email (descending) werkt
- [ ] **Test:** Default sortering (created_at DESC) werkt
- [ ] **Test:** Sorteren werkt correct met paginatie
- [ ] **Test:** Sorteren werkt correct met zoekfilters

#### 2.5.6 Performance & Progressive Loading

- [ ] **Test:** Data verschijnt direct (niet wachten op count query)
- [ ] **Test:** Count query wordt alleen uitgevoerd op pagina 0
- [ ] **Test:** Count query wordt niet uitgevoerd bij bladeren (pagina 1, 2, etc.)
- [ ] **Test:** Total count wordt correct bijgewerkt na count query
- [ ] **Test:** Loading state wordt correct getoond
- [ ] **Test:** Geen dubbele queries bij snel klikken
- [ ] **Test:** AbortController annuleert oude requests correct
- [ ] **Test:** Geen memory leaks bij veel zoekopdrachten

#### 2.5.7 Two-Step Fetching (Hydration)

- [ ] **Test:** Basis pelgrim data wordt eerst getoond
- [ ] **Test:** Reizen worden later toegevoegd (hydration)
- [ ] **Test:** Reizen worden correct gekoppeld aan pelgrims
- [ ] **Test:** Pelgrims zonder reizen tonen "-"
- [ ] **Test:** Pelgrims met meerdere reizen tonen alle reizen
- [ ] **Test:** Alleen actieve reizen worden getoond (geen gearchiveerde)

### 2.6 Boekingen (`/dashboard/organisator/boekingen`)

- [ ] **Test:** Boekingen overzicht laadt zonder errors
- [ ] **Test:** Boeking details bekijken (`/dashboard/organisator/boekingen/[id]`)
- [ ] **Test:** Boeking status wijzigen werkt
- [ ] **Test:** Invoice genereren werkt (`/dashboard/organisator/boekingen/[id]/invoice`)
- [ ] **Test:** Boeking notities toevoegen werkt
- [ ] **Test:** Zoeken in boekingen werkt
- [ ] **Test:** Filteren op status werkt
- [ ] **Test:** Filteren op betaalstatus werkt

### 2.7 Booking Analytics (`/dashboard/organisator/boekingen/analytics`)

**⚠️ NIEUWE FEATURE: Test grondig!**

- [ ] **Test:** Analytics pagina laadt zonder errors
- [ ] **Test:** Date range filter werkt
- [ ] **Test:** Trip filter (multi-select) werkt
- [ ] **Test:** "Alle reizen" optie toont alle trips
- [ ] **Test:** KPI cards tonen correcte data:
  - [ ] Totaal Bekeken
  - [ ] Interactie Gestart
  - [ ] Boeking Afgerond
  - [ ] Conversie Percentage
- [ ] **Test:** Funnel visualisatie werkt:
  - [ ] Alle stappen worden getoond
  - [ ] Drop-off percentages kloppen
  - [ ] Bars gebruiken volledige breedte
  - [ ] Text contrast werkt (geel op wit, wit op geel)
  - [ ] Icons worden correct getoond
- [ ] **Test:** Side stats werken:
  - [ ] Extra's interactie
  - [ ] Betaalregeling keuze
- [ ] **Test:** Apparaten sectie werkt:
  - [ ] Desktop, Mobile, Tablet worden getoond
  - [ ] Counts en percentages kloppen
  - [ ] Icons worden correct getoond
- [ ] **Test:** Betaalregeling sectie werkt:
  - [ ] Volledig betaald vs Aanbetaald
  - [ ] Interesse in aanbetaling
- [ ] **Test:** Betaalmethoden sectie werkt:
  - [ ] iDEAL, Creditcard, Contant worden getoond
  - [ ] Custom icons worden getoond
  - [ ] Zero-state (alle configured methods) werkt
- [ ] **Test:** Kamer Populariteit vs Conversie werkt:
  - [ ] Room names worden correct getoond (geen UUIDs)
  - [ ] Sales en interest counts kloppen
  - [ ] Conversion percentages kloppen
  - [ ] Alle configured rooms worden getoond (ook met 0 sales)
- [ ] **Test:** Beslissingstijd metric werkt:
  - [ ] Average time wordt getoond
  - [ ] Insight label wordt getoond
  - [ ] Count wordt getoond
- [ ] **Test:** Heatmap werkt:
  - [ ] 7 dagen x 24 uren grid wordt getoond
  - [ ] Kleuren kloppen (licht geel → donker geel)
  - [ ] Text is wit in donkere cellen
  - [ ] Tooltips tonen correcte data
  - [ ] Hour labels worden getoond (00, 01, 02, ... 23)

### 2.8 Booking Statistieken (`/dashboard/organisator/boekingen/statistieken`)

- [ ] **Test:** Statistieken pagina laadt zonder errors
- [ ] **Test:** Alle grafieken renderen correct
- [ ] **Test:** Date range filtering werkt
- [ ] **Test:** Data klopt met database

### 2.9 Kamerindeling (`/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]`)

- [ ] **Test:** Kamerindeling pagina laadt zonder errors
- [ ] **Test:** Kamers worden getoond
- [ ] **Test:** Room availability kan worden gewijzigd
- [ ] **Test:** "Opslaan" knop werkt met loading state
- [ ] **Test:** "Kamers indelen" knop werkt met loading state
- [ ] **Test:** "Verwijderen" knop werkt met loading state
- [ ] **Test:** Automatic room assignment werkt
- [ ] **Test:** Babies worden correct getoond (X/Y + Z baby's)
- [ ] **Test:** Room numbering vult gaps correct
- [ ] **Test:** Bulk operations werken (delete, insert)

### 2.10 Kamerindeling Bewerken (`/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/bewerken`)

- [ ] **Test:** Bewerk pagina laadt zonder errors
- [ ] **Test:** Pelgrim toevoegen aan kamer werkt (optimistic update)
- [ ] **Test:** Pelgrim verwijderen uit kamer werkt (optimistic update)
- [ ] **Test:** Babies kunnen worden toegevoegd (geen occupancy check)
- [ ] **Test:** Non-babies kunnen niet worden toegevoegd als kamer vol is
- [ ] **Test:** Drag & drop validatie werkt
- [ ] **Test:** Loading states werken correct

### 2.11 Mijn Organisatie (`/dashboard/organisator/mijn-organisatie`)

- [ ] **Test:** Organisatie details kunnen worden gewijzigd
- [ ] **Test:** Logo upload werkt
- [ ] **Test:** Header image upload werkt
- [ ] **Test:** Branding kleuren kunnen worden ingesteld
- [ ] **Test:** Payment providers kunnen worden geconfigureerd
- [ ] **Test:** Default room config kan worden ingesteld

### 2.12 Meldingen (`/dashboard/organisator/meldingen`)

- [ ] **Test:** Meldingen pagina laadt zonder errors
- [ ] **Test:** Actueel tab toont unresolved alerts
- [ ] **Test:** Historie tab toont resolved alerts (laatste 30 dagen)
- [ ] **Test:** Filteren op categorie werkt
- [ ] **Test:** Sorteren werkt
- [ ] **Test:** Alert resolven werkt
- [ ] **Test:** Alert links werken

---

## 3. Public Pages

*Focus op: SEO, Performance, Responsiveness, Dynamic Routes.*

### 3.1 Landing Pages

- [ ] **Test:** Organisatie landing page laadt (`/[orgSlug]`)
- [ ] **Test:** Organisatie met ongeldige slug toont 404
- [ ] **Test:** Organisatie met inactieve status toont 404
- [ ] **Test:** Branding wordt correct toegepast (kleuren, logo, header image)
- [ ] **Test:** SEO metadata wordt correct getoond

### 3.2 Booking Pages (`/book/[orgSlug]/[tripSlug]`)

- [ ] **Test:** Booking pagina laadt zonder errors
- [ ] **Test:** Trip met ongeldige slug toont 404
- [ ] **Test:** Trip met inactieve status toont 404
- [ ] **Test:** "Volgeboekt" status wordt correct getoond
- [ ] **Test:** Trip informatie wordt correct getoond
- [ ] **Test:** Tab navigation werkt (Boeken, Info, FAQ)
- [ ] **Test:** Responsive design werkt (Desktop vs Mobile)
- [ ] **Test:** Desktop view wordt getoond op desktop
- [ ] **Test:** Mobile view wordt getoond op mobile
- [ ] **Test:** Tablet wordt correct gedetecteerd (niet als desktop)

### 3.3 Booking Success Page (`/booking/success`)

- [ ] **Test:** Success pagina laadt zonder errors
- [ ] **Test:** Booking details worden correct getoond
- [ ] **Test:** Analytics tracking wordt getriggerd (`purchase_completed`)
- [ ] **Test:** Zonder booking_id toont 404

### 3.4 Payment Page (`/pay/[id]`)

- [ ] **Test:** Payment pagina laadt zonder errors
- [ ] **Test:** Stripe checkout wordt correct geïnitialiseerd
- [ ] **Test:** Payment success redirect werkt
- [ ] **Test:** Payment cancel redirect werkt

---

## 4. Booking Flow

*Focus op: Conversie, Validatie, Betaling, Analytics Tracking, Desktop vs Mobile.*

### 4.1 Desktop Booking Flow (`TabNavigation.tsx`)

#### 4.1.1 Stap 1: Personen Selecteren

- [ ] **Test:** Personen tellers werken (+, -)
- [ ] **Test:** Minimaal 1 volwassene validatie werkt
- [ ] **Test:** Negatieve waarden worden voorkomen
- [ ] **Test:** Analytics tracking: `interaction_start` wordt getriggerd bij eerste klik
- [ ] **Test:** Analytics tracking: `interaction_persons` wordt getriggerd bij wijziging
- [ ] **Test:** Tracking gebeurt buiten state setter (geen React errors)

#### 4.1.2 Stap 1: Kamerkeuze

- [ ] **Test:** Kamers worden getoond (alleen boekbare met prijs > 0)
- [ ] **Test:** Room counters werken (+, -)
- [ ] **Test:** Max spots validatie werkt (niet meer kamers dan personen)
- [ ] **Test:** "Volgeboekt" status blokkeert selectie
- [ ] **Test:** Analytics tracking: `interaction_rooms` wordt getriggerd per unieke kamer
- [ ] **Test:** Meerdere kamertypes kunnen worden geselecteerd
- [ ] **Test:** Room images worden getoond (of fallback icon)

#### 4.1.3 Stap 1: Extra's

- [ ] **Test:** Extra's worden getoond
- [ ] **Test:** Extra counters werken (+, -)
- [ ] **Test:** Analytics tracking: `interaction_extras` wordt getriggerd
- [ ] **Test:** Extra prijzen worden correct berekend (per_person vs per_booking)

#### 4.1.4 Stap 1: Betaalregeling

- [ ] **Test:** Aanbetaling toggle werkt (indien enabled)
- [ ] **Test:** Volledige betaling is default
- [ ] **Test:** Analytics tracking: `interaction_payment_schedule` wordt getriggerd
- [ ] **Test:** Deposit percentage wordt correct getoond

#### 4.1.5 Stap 1: Samenvatting

- [ ] **Test:** Booking summary toont correcte data
- [ ] **Test:** Prijzen worden correct berekend
- [ ] **Test:** Korting wordt correct toegepast
- [ ] **Test:** "Naar gegevens" knop werkt
- [ ] **Test:** Validatie: minimaal 1 persoon vereist
- [ ] **Test:** Validatie: aantal kamers = aantal personen
- [ ] **Test:** Analytics tracking: `step_1_completed` wordt getriggerd (alleen bij validatie pass)

#### 4.1.6 Stap 2: Gegevens Formulier

- [ ] **Test:** Alle velden zijn invulbaar
- [ ] **Test:** Analytics tracking: `interaction_details_form` wordt getriggerd bij eerste interactie
- [ ] **Test:** Aanhef validatie (verplicht)
- [ ] **Test:** Voornaam validatie (verplicht, niet leeg)
- [ ] **Test:** Achternaam validatie (verplicht, niet leeg)
- [ ] **Test:** Adres validatie (verplicht, niet leeg)
- [ ] **Test:** Postcode validatie:
  - [ ] Nederland: 1234 AB formaat (met of zonder spatie)
  - [ ] België: 1234 formaat
  - [ ] Andere landen: geen specifieke validatie
- [ ] **Test:** Plaats validatie (verplicht, niet leeg)
- [ ] **Test:** Land validatie (verplicht, niet leeg)
- [ ] **Test:** Email validatie (verplicht, geldig formaat)
- [ ] **Test:** Telefoon validatie (verplicht, niet leeg)
- [ ] **Test:** Geboortedatum validatie (verplicht, dd-mm-jjjj formaat)
- [ ] **Test:** Ongeldige geboortedatum wordt afgewezen (bijv. 32-13-2000)
- [ ] **Test:** Schrikkeljaren worden correct gehandeld
- [ ] **Test:** Error messages worden getoond bij validatie fouten
- [ ] **Test:** Error messages verdwijnen bij correcte input

#### 4.1.7 Stap 2: Betaalmethode

- [ ] **Test:** Payment providers worden getoond (zoals geconfigureerd)
- [ ] **Test:** iDEAL selectie werkt
- [ ] **Test:** Bancontact selectie werkt
- [ ] **Test:** Creditcard selectie werkt
- [ ] **Test:** Contant selectie werkt
- [ ] **Test:** Analytics tracking: `interaction_payment_method` wordt getriggerd
- [ ] **Test:** Validatie: betaalmethode is verplicht

#### 4.1.8 Stap 2: Voorwaarden

- [ ] **Test:** Checkbox "Akkoord met voorwaarden" werkt
- [ ] **Test:** Validatie: checkbox is verplicht
- [ ] **Test:** Link naar voorwaarden werkt

#### 4.1.9 Stap 2: Boeken

- [ ] **Test:** "Boeken" knop is disabled zonder validatie
- [ ] **Test:** "Boeken" knop is disabled zonder betaalmethode
- [ ] **Test:** "Boeken" knop is disabled zonder voorwaarden acceptatie
- [ ] **Test:** "Boeken" knop toont loading state tijdens verwerking
- [ ] **Test:** "Boeken" knop blijft disabled tijdens redirect (geen dubbele boekingen)
- [ ] **Test:** Analytics tracking: `purchase_attempt` wordt getriggerd
- [ ] **Test:** Booking wordt aangemaakt in database
- [ ] **Test:** Redirect naar Stripe checkout werkt (online betaling)
- [ ] **Test:** Redirect naar success page werkt (contant betaling)
- [ ] **Test:** Error handling werkt (toast bij fouten)
- [ ] **Test:** Loading state wordt gereset bij error

### 4.2 Mobile Booking Flow (`MobileBookingView.tsx`)

**⚠️ KRITIEK: Mobile heeft aparte implementatie. Test alle stappen!**

#### 4.2.1 Stap 1: Personen Selecteren

- [ ] **Test:** Personen tellers werken (+, -)
- [ ] **Test:** Minimaal 1 volwassene validatie werkt
- [ ] **Test:** Analytics tracking: `interaction_start` wordt getriggerd
- [ ] **Test:** Analytics tracking: `interaction_persons` wordt getriggerd

#### 4.2.2 Stap 1: Kamerkeuze

- [ ] **Test:** Kamers worden getoond
- [ ] **Test:** Room counters werken (+, -)
- [ ] **Test:** Analytics tracking: `interaction_rooms` wordt getriggerd (ook in mobile!)
- [ ] **Test:** Max spots validatie werkt

#### 4.2.3 Stap 1: Extra's

- [ ] **Test:** Extra's worden getoond
- [ ] **Test:** Extra counters werken
- [ ] **Test:** Analytics tracking: `interaction_extras` wordt getriggerd

#### 4.2.4 Stap 1: Betaalregeling

- [ ] **Test:** Aanbetaling toggle werkt
- [ ] **Test:** Analytics tracking: `interaction_payment_schedule` wordt getriggerd

#### 4.2.5 Stap 2: Gegevens Formulier

- [ ] **Test:** Alle velden zijn invulbaar
- [ ] **Test:** Analytics tracking: `interaction_details_form` wordt getriggerd
- [ ] **Test:** Alle validaties werken (zoals desktop)
- [ ] **Test:** Error messages worden getoond

#### 4.2.6 Stap 2: Betaalmethode

- [ ] **Test:** Payment providers worden getoond
- [ ] **Test:** Selectie werkt
- [ ] **Test:** Analytics tracking: `interaction_payment_method` wordt getriggerd

#### 4.2.7 Stap 2: Boeken

- [ ] **Test:** "Boeken" knop validatie werkt
- [ ] **Test:** Loading state werkt
- [ ] **Test:** Analytics tracking: `purchase_attempt` wordt getriggerd
- [ ] **Test:** Booking wordt aangemaakt
- [ ] **Test:** Redirect werkt

### 4.3 Kortingscodes

- [ ] **Test:** Kortingscode kan worden ingevoerd
- [ ] **Test:** Geldige kortingscode wordt toegepast
- [ ] **Test:** Ongeldige kortingscode wordt afgewezen
- [ ] **Test:** Verlopen kortingscode wordt afgewezen
- [ ] **Test:** Korting wordt correct berekend
- [ ] **Test:** Korting wordt getoond in samenvatting

### 4.4 Sold Out Status

- [ ] **Test:** "Volgeboekt" status wordt getoond
- [ ] **Test:** Room counters zijn disabled bij volgeboekt
- [ ] **Test:** "Boeken" knop is disabled bij volgeboekt
- [ ] **Test:** Melding wordt getoond

---

## 5. API & Backend

*Focus op: Response codes, Error handling, Database triggers, RLS policies.*

### 5.1 Booking API (`/api/booking/*`)

#### 5.1.1 Create Booking (`/api/booking/create`)

- [ ] **Test:** POST request met geldige data retourneert 200
- [ ] **Test:** Booking wordt aangemaakt in database
- [ ] **Test:** Booking number wordt gegenereerd
- [ ] **Test:** Pilgrims worden aangemaakt
- [ ] **Test:** Room selection wordt opgeslagen
- [ ] **Test:** Extras selection wordt opgeslagen
- [ ] **Test:** Main booker data wordt opgeslagen
- [ ] **Test:** Payment method wordt opgeslagen
- [ ] **Test:** Discount wordt toegepast
- [ ] **Test:** POST request zonder trip_id retourneert 400
- [ ] **Test:** POST request zonder organisation_id retourneert 400
- [ ] **Test:** POST request met ongeldige UUID retourneert 400
- [ ] **Test:** POST request met niet-bestaande trip_id retourneert 404
- [ ] **Test:** POST request met ongeldige room_selection retourneert 400
- [ ] **Test:** POST request met ongeldige main_booker retourneert 400
- [ ] **Test:** Database triggers worden uitgevoerd
- [ ] **Test:** RLS policies worden gerespecteerd

#### 5.1.2 Checkout (`/api/booking/[bookingId]/checkout`)

- [ ] **Test:** POST request met geldige booking_id retourneert 200
- [ ] **Test:** Stripe checkout session wordt aangemaakt
- [ ] **Test:** Checkout URL wordt geretourneerd
- [ ] **Test:** POST request zonder booking_id retourneert 400
- [ ] **Test:** POST request met niet-bestaande booking_id retourneert 404
- [ ] **Test:** POST request met ongeldige payment_method retourneert 400

#### 5.1.3 Process Completion (`/api/booking/process-completion`)

- [ ] **Test:** POST request met geldige token retourneert 200
- [ ] **Test:** Pilgrim data wordt bijgewerkt
- [ ] **Test:** `preferred_roomtype` wordt opgeslagen
- [ ] **Test:** Email wordt opgeslagen
- [ ] **Test:** POST request zonder token retourneert 400
- [ ] **Test:** POST request met ongeldige token retourneert 401

### 5.2 Trips API (`/api/trips`)

- [ ] **Test:** POST request met geldige data retourneert 200
- [ ] **Test:** Trip wordt aangemaakt in database
- [ ] **Test:** Authorization check werkt (organisator/admin only)
- [ ] **Test:** POST request zonder authorization retourneert 401
- [ ] **Test:** POST request met ongeldige data retourneert 400

### 5.3 Organisaties API (`/api/organisaties/[id]`)

- [ ] **Test:** GET request retourneert 200
- [ ] **Test:** Organisatie data wordt geretourneerd
- [ ] **Test:** GET request met niet-bestaande ID retourneert 404
- [ ] **Test:** RLS policies worden gerespecteerd

### 5.4 Daily Checks Cron (`/api/cron/daily-checks`)

- [ ] **Test:** GET request retourneert 200
- [ ] **Test:** Overdue payments worden gecontroleerd
- [ ] **Test:** Visa requirements worden gecontroleerd
- [ ] **Test:** Passport validity wordt gecontroleerd
- [ ] **Test:** Missing guides worden gecontroleerd
- [ ] **Test:** Incomplete room assignments worden gecontroleerd
- [ ] **Test:** Unpriced rooms worden gecontroleerd
- [ ] **Test:** Alerts worden aangemaakt
- [ ] **Test:** Duplicate alerts worden voorkomen (anti-spam)

### 5.5 Analytics API (`/app/actions/analytics.ts`)

- [ ] **Test:** `logAnalyticsEvent` werkt
- [ ] **Test:** Event wordt opgeslagen in database
- [ ] **Test:** Alle event types worden geaccepteerd
- [ ] **Test:** RLS policies worden gerespecteerd (anon insert, organisator select)

---

## 6. End-to-End (E2E) Master Scenarios

### 6.1 Scenario 1: "Happy Path" - Complete Booking Flow

**Doel:** Test de volledige keten van admin tot klant tot organisator.

**Stappen:**

1. **Admin Setup:**
   - [ ] Admin logt in
   - [ ] Admin maakt nieuwe organisatie aan
   - [ ] Admin wijst organisator toe aan organisatie
   - [ ] Admin configureert subscription plan

2. **Organisator Setup:**
   - [ ] Organisator logt in
   - [ ] Organisator maakt nieuwe reis aan
   - [ ] Organisator configureert booking settings:
     - [ ] Room types toevoegen met prijzen
     - [ ] Extras toevoegen
     - [ ] Payment providers configureren
     - [ ] Discount code aanmaken
   - [ ] Organisator publiceert reis (status: actief)

3. **Klant Booking (Desktop):**
   - [ ] Klant opent booking pagina (`/book/[orgSlug]/[tripSlug]`)
   - [ ] Klant selecteert personen (2 volwassenen, 1 kind)
   - [ ] Klant selecteert kamers (1x 2-persoons, 1x 1-persoons)
   - [ ] Klant selecteert extra's
   - [ ] Klant kiest aanbetaling
   - [ ] Klant vult formulier in (alle velden correct)
   - [ ] Klant voert kortingscode in
   - [ ] Klant selecteert iDEAL
   - [ ] Klant accepteert voorwaarden
   - [ ] Klant klikt "Boeken"
   - [ ] Klant wordt doorgestuurd naar Stripe
   - [ ] Klant voltooit betaling
   - [ ] Klant wordt doorgestuurd naar success page

4. **Organisator Verificatie:**
   - [ ] Organisator ziet nieuwe boeking in overzicht
   - [ ] Organisator opent boeking details
   - [ ] Organisator ziet correcte data (personen, kamers, prijzen)
   - [ ] Organisator ziet analytics data:
     - [ ] `view_page` event
     - [ ] `interaction_persons` event
     - [ ] `interaction_rooms` events (2x: 2-persoons en 1-persoons)
     - [ ] `interaction_extras` event
     - [ ] `step_1_completed` event
     - [ ] `interaction_details_form` event
     - [ ] `interaction_payment_method` event
     - [ ] `purchase_attempt` event
     - [ ] `purchase_completed` event
   - [ ] Organisator genereert invoice
   - [ ] Organisator ziet boeking in statistieken

**Verwachte Resultaten:**
- Alle stappen voltooien zonder errors
- Data is consistent tussen alle stappen
- Analytics events zijn correct gelogd
- Betaling is verwerkt
- Email confirmations zijn verstuurd

### 6.2 Scenario 2: "Mobile User" - Mobile Booking met Aanbetaling

**Doel:** Test volledige mobile booking flow met aanbetaling.

**Stappen:**

1. **Klant Setup:**
   - [ ] Klant opent booking pagina op mobiel device
   - [ ] Mobile view wordt geladen (niet desktop)

2. **Booking Flow:**
   - [ ] Klant selecteert personen
   - [ ] Klant selecteert kamers
   - [ ] Klant selecteert extra's
   - [ ] Klant kiest aanbetaling (50%)
   - [ ] Klant vult formulier in
   - [ ] Klant selecteert betaalmethode
   - [ ] Klant accepteert voorwaarden
   - [ ] Klant klikt "Boeken"
   - [ ] Klant wordt doorgestuurd naar Stripe
   - [ ] Klant voltooit aanbetaling
   - [ ] Klant wordt doorgestuurd naar success page

3. **Verificatie:**
   - [ ] Boeking heeft `payment_method: 'deposit'`
   - [ ] Boeking heeft `deposit_amount` correct berekend
   - [ ] Analytics events zijn gelogd (mobile device type)
   - [ ] Email confirmation is verstuurd

**Verwachte Resultaten:**
- Mobile view werkt correct
- Aanbetaling wordt correct verwerkt
- Analytics tracking werkt op mobile
- Responsive design is correct

### 6.3 Scenario 3: "Unhappy Path" - Error Handling & Edge Cases

**Doel:** Test error handling en edge cases.

**Stappen:**

1. **Netwerk Fouten:**
   - [ ] Simuleer netwerk fout tijdens booking
   - [ ] Verifieer error message wordt getoond
   - [ ] Verifieer loading state wordt gereset
   - [ ] Verifieer gebruiker kan opnieuw proberen

2. **Validatie Fouten:**
   - [ ] Probeer te boeken zonder personen
   - [ ] Probeer te boeken zonder kamers
   - [ ] Probeer te boeken met meer kamers dan personen
   - [ ] Probeer te boeken zonder formulier in te vullen
   - [ ] Probeer te boeken met ongeldige postcode
   - [ ] Probeer te boeken met ongeldige email
   - [ ] Probeer te boeken met ongeldige geboortedatum
   - [ ] Probeer te boeken zonder betaalmethode
   - [ ] Probeer te boeken zonder voorwaarden acceptatie
   - [ ] Verifieer alle error messages worden getoond

3. **Betaling Fouten:**
   - [ ] Simuleer Stripe checkout failure
   - [ ] Verifieer error handling
   - [ ] Verifieer gebruiker kan opnieuw proberen

4. **Zoeken Fouten (Pelgrims Pagina):**
   - [ ] Type snel in zoekveld (test AbortController)
   - [ ] Verifieer geen race conditions
   - [ ] Verifieer oude queries worden geannuleerd
   - [ ] Verifieer laatste query wordt uitgevoerd

5. **Edge Cases:**
   - [ ] Boek met emoji's in naam (edge case)
   - [ ] Boek met zeer lange strings (edge case)
   - [ ] Boek met SQL injection poging (security test)
   - [ ] Gebruik back-knop tijdens booking (browser navigation)
   - [ ] Refresh pagina tijdens booking
   - [ ] Open meerdere tabs met zelfde booking

**Verwachte Resultaten:**
- Alle errors worden correct afgehandeld
- Geen crashes of undefined errors
- Gebruiker krijgt duidelijke feedback
- Geen data loss bij errors

---

## 7. Edge Cases & Destructieve Tests

### 7.1 Input Validatie Edge Cases

- [ ] **Test:** Emoji's in tekstvelden (voornaam, achternaam, etc.)
- [ ] **Test:** Zeer lange strings (> 1000 karakters)
- [ ] **Test:** Speciale karakters (é, ü, ñ, etc.)
- [ ] **Test:** SQL injection pogingen (`'; DROP TABLE--`)
- [ ] **Test:** XSS pogingen (`<script>alert('xss')</script>`)
- [ ] **Test:** Null bytes (`\0`)
- [ ] **Test:** Unicode normalisatie (é vs é)
- [ ] **Test:** Whitespace only strings
- [ ] **Test:** Leading/trailing whitespace wordt getrimd

### 7.2 Browser Navigation Edge Cases

- [ ] **Test:** Back-knop tijdens booking flow
- [ ] **Test:** Forward-knop na back-knop
- [ ] **Test:** Refresh tijdens booking
- [ ] **Test:** Tab sluiten tijdens booking
- [ ] **Test:** Meerdere tabs met zelfde booking
- [ ] **Test:** Browser history manipulatie

### 7.3 Network Edge Cases

- [ ] **Test:** Offline mode (geen internet)
- [ ] **Test:** Trage netwerkverbinding (throttle)
- [ ] **Test:** Request timeout
- [ ] **Test:** Server error (500)
- [ ] **Test:** Service unavailable (503)
- [ ] **Test:** Request cancellation (AbortController)

### 7.4 Performance Edge Cases

- [ ] **Test:** Grote datasets (1000+ pelgrims)
- [ ] **Test:** Snel typen in zoekveld (pelgrims pagina)
- [ ] **Test:** Snel klikken op knoppen (debouncing)
- [ ] **Test:** Memory leaks bij langdurig gebruik
- [ ] **Test:** CPU intensive operaties

### 7.5 Data Consistency Edge Cases

- [ ] **Test:** Concurrent bookings (2 gebruikers boeken tegelijk)
- [ ] **Test:** Data wijziging tijdens booking (reis wordt gewijzigd)
- [ ] **Test:** Reis wordt gearchiveerd tijdens booking
- [ ] **Test:** Room type wordt verwijderd tijdens booking
- [ ] **Test:** Price wordt gewijzigd tijdens booking

### 7.6 Security Edge Cases

- [ ] **Test:** RLS policies worden gerespecteerd (organisator ziet alleen eigen data)
- [ ] **Test:** Unauthorized access pogingen
- [ ] **Test:** CSRF protection
- [ ] **Test:** XSS protection
- [ ] **Test:** SQL injection protection
- [ ] **Test:** File upload validatie (images, documents)

---

## 8. Performance Tests

### 8.1 Pelgrims Pagina Performance

- [ ] **Test:** Pagina laadt binnen 2 seconden (first load)
- [ ] **Test:** Zoeken reageert binnen 500ms (na debounce)
- [ ] **Test:** Paginatie switch binnen 500ms
- [ ] **Test:** Sorteren binnen 500ms
- [ ] **Test:** Geen memory leaks bij langdurig gebruik
- [ ] **Test:** AbortController annuleert oude requests correct
- [ ] **Test:** Progressive loading werkt (data eerst, count later)

### 8.2 Booking Flow Performance

- [ ] **Test:** Booking pagina laadt binnen 3 seconden
- [ ] **Test:** Formulier validatie is instant
- [ ] **Test:** Booking submission binnen 5 seconden
- [ ] **Test:** Redirect naar Stripe binnen 2 seconden

### 8.3 Analytics Performance

- [ ] **Test:** Analytics pagina laadt binnen 3 seconden
- [ ] **Test:** RPC queries zijn snel (< 1 seconde)
- [ ] **Test:** Grafieken renderen binnen 1 seconde
- [ ] **Test:** Date range filtering is snel

---

## 9. Cross-Browser & Device Tests

### 9.1 Browser Compatibility

- [ ] **Test:** Chrome (latest)
- [ ] **Test:** Firefox (latest)
- [ ] **Test:** Safari (latest)
- [ ] **Test:** Edge (latest)
- [ ] **Test:** Mobile Safari (iOS)
- [ ] **Test:** Chrome Mobile (Android)

### 9.2 Device Types

- [ ] **Test:** Desktop (1920x1080)
- [ ] **Test:** Laptop (1366x768)
- [ ] **Test:** Tablet (768x1024) - iPad
- [ ] **Test:** Mobile (375x667) - iPhone
- [ ] **Test:** Large Mobile (414x896) - iPhone Plus

### 9.3 Responsive Design

- [ ] **Test:** Layout past aan bij verschillende schermformaten
- [ ] **Test:** Tekst is leesbaar op alle devices
- [ ] **Test:** Knoppen zijn klikbaar op alle devices
- [ ] **Test:** Forms zijn gebruiksvriendelijk op mobile
- [ ] **Test:** Images worden correct geschaald

---

## 10. Database & Data Integrity Tests

### 10.1 Database Constraints

- [ ] **Test:** Foreign key constraints worden gerespecteerd
- [ ] **Test:** Unique constraints worden gerespecteerd
- [ ] **Test:** NOT NULL constraints worden gerespecteerd
- [ ] **Test:** CHECK constraints worden gerespecteerd

### 10.2 RLS Policies

- [ ] **Test:** Organisator ziet alleen eigen data
- [ ] **Test:** Admin ziet alle data
- [ ] **Test:** Anon kan analytics events inserten
- [ ] **Test:** Anon kan bookings aanmaken
- [ ] **Test:** Guide ziet alleen eigen reizen

### 10.3 Data Consistency

- [ ] **Test:** Booking totals kloppen (rooms + extras - discount)
- [ ] **Test:** Pilgrim count klopt met room selection
- [ ] **Test:** Payment status is consistent
- [ ] **Test:** Room availability is consistent
- [ ] **Test:** Analytics events zijn consistent met bookings

---

## 11. Email & Notifications

### 11.1 Booking Confirmations

- [ ] **Test:** Email wordt verstuurd bij succesvolle booking
- [ ] **Test:** Email bevat correcte data
- [ ] **Test:** Email branding klopt (organisatie kleuren, logo)
- [ ] **Test:** Email template variabelen worden correct vervangen

### 11.2 Payment Reminders

- [ ] **Test:** Payment reminder wordt verstuurd (cron job)
- [ ] **Test:** Reminder wordt alleen verstuurd bij unpaid bookings
- [ ] **Test:** Reminder bevat correcte data

### 11.3 Profile Reminders

- [ ] **Test:** Profile reminder wordt verstuurd (cron job)
- [ ] **Test:** Reminder wordt alleen verstuurd bij incomplete profiles
- [ ] **Test:** Reminder bevat correcte link

### 11.4 Alerts

- [ ] **Test:** Alerts worden aangemaakt door daily checks
- [ ] **Test:** Duplicate alerts worden voorkomen
- [ ] **Test:** Alerts worden getoond in dashboard
- [ ] **Test:** Alerts kunnen worden geresolved

---

## 12. Integration Tests

### 12.1 Stripe Integration

- [ ] **Test:** Stripe checkout session wordt aangemaakt
- [ ] **Test:** Payment success webhook wordt verwerkt
- [ ] **Test:** Payment failure wordt afgehandeld
- [ ] **Test:** Refund wordt verwerkt

### 12.2 Amadeus Integration (Flights)

- [ ] **Test:** Flight data wordt opgehaald
- [ ] **Test:** Flight number validatie werkt
- [ ] **Test:** Date format conversie werkt
- [ ] **Test:** Error handling werkt bij API failures

### 12.3 Weather API

- [ ] **Test:** Weather data wordt opgehaald (Mekka, Medina)
- [ ] **Test:** Error handling werkt bij API failures
- [ ] **Test:** Data wordt gecached (localStorage)

---

## 13. Accessibility Tests

### 13.1 Keyboard Navigation

- [ ] **Test:** Alle knoppen zijn bereikbaar via Tab
- [ ] **Test:** Forms zijn volledig navigeerbaar via keyboard
- [ ] **Test:** Focus indicators zijn zichtbaar
- [ ] **Test:** Enter/Space activeren knoppen

### 13.2 Screen Readers

- [ ] **Test:** Alle images hebben alt text
- [ ] **Test:** Forms hebben labels
- [ ] **Test:** Error messages zijn toegankelijk
- [ ] **Test:** ARIA attributes zijn correct

### 13.3 Color Contrast

- [ ] **Test:** Text heeft voldoende contrast
- [ ] **Test:** Error messages zijn zichtbaar
- [ ] **Test:** Links zijn onderscheidbaar

---

## 14. Regression-Specific Tests

### 14.1 Recente Wijzigingen (Post-Merge)

#### 14.1.1 Analytics Feature

- [ ] **Test:** Analytics events worden gelogd
- [ ] **Test:** Deduplication werkt (1x per session per event type)
- [ ] **Test:** Room deduplication werkt (1x per session per room)
- [ ] **Test:** Device detection werkt (mobile, desktop, tablet)
- [ ] **Test:** Session management werkt (sessionStorage)
- [ ] **Test:** Analytics data wordt correct getoond in dashboard

#### 14.1.2 Performance Optimalisaties (Pelgrims)

- [ ] **Test:** Two-step fetching werkt (data eerst, count later)
- [ ] **Test:** Search text column wordt gebruikt (niet multi-column OR)
- [ ] **Test:** Debouncing werkt (300ms)
- [ ] **Test:** AbortController annuleert oude requests
- [ ] **Test:** Progressive loading werkt
- [ ] **Test:** Conditional counting werkt (alleen pagina 0)

#### 14.1.3 Booking Flow Fixes

- [ ] **Test:** Tracking gebeurt buiten state setters (geen React errors)
- [ ] **Test:** Button blijft disabled tijdens redirect
- [ ] **Test:** Loading states werken correct
- [ ] **Test:** Mobile tracking werkt (alle events)

---

## 15. Test Execution Checklist

### Voor Start

- [ ] Test omgeving is opgezet
- [ ] Test data is voorbereid
- [ ] Test accounts zijn aangemaakt (admin, organisator, klant)
- [ ] Browser DevTools zijn open (Console, Network tabs)
- [ ] Database logs zijn beschikbaar

### Tijdens Testen

- [ ] Noteer alle errors in console
- [ ] Noteer alle network failures
- [ ] Screenshot van errors
- [ ] Noteer performance metrics
- [ ] Noteer inconsistenties

### Na Testen

- [ ] Documenteer alle gevonden bugs
- [ ] Prioriteer bugs (Critical, High, Medium, Low)
- [ ] Maak bug reports aan
- [ ] Update testplan met nieuwe edge cases

---

## 16. Test Data Requirements

### 16.1 Test Organisaties

- [ ] Minimaal 2 organisaties (voor RLS testing)
- [ ] 1 organisatie met actieve reizen
- [ ] 1 organisatie met gearchiveerde reizen

### 16.2 Test Reizen

- [ ] Minimaal 5 reizen per organisatie
- [ ] Mix van statussen (concept, actief, gearchiveerd)
- [ ] Mix van datums (verleden, heden, toekomst)
- [ ] 1 reis met "volgeboekt" status

### 16.3 Test Pelgrims

- [ ] Minimaal 100 pelgrims (voor paginatie testing)
- [ ] Mix van data (met/zonder reizen, met/zonder foto's)
- [ ] Speciale karakters in namen
- [ ] Verschillende email formats

### 16.4 Test Bookings

- [ ] Minimaal 20 boekingen
- [ ] Mix van statussen (pending, confirmed, cancelled)
- [ ] Mix van payment methods (full, deposit)
- [ ] Mix van payment providers (ideal, creditcard, cash)

---

## 17. Known Issues & Workarounds

*Voeg hier bekende issues toe die tijdens testen worden gevonden.*

- [ ] Issue 1: [Beschrijving]
- [ ] Issue 2: [Beschrijving]
- [ ] Issue 3: [Beschrijving]

---

## 18. Test Sign-Off

**Tester:** _________________  
**Datum:** _________________  
**Status:** [ ] Passed [ ] Failed [ ] Partial  
**Opmerkingen:**  
_________________________________________________  
_________________________________________________  
_________________________________________________

---

**Einde Testplan**
