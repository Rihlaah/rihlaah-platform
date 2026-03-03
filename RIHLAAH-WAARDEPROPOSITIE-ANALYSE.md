# Rihlaah: Functionele Analyse & Waardepropositie

**Datum:** 2025-01-13  
**Doel:** Complete feature-overzicht voor waardepropositie positionering als "Operationeel Besturingssysteem voor Umrah-reisorganisaties"

---

## 1. De Organisator Backoffice (`/dashboard/organisator`)

### 1.1 Dashboard Overzicht (`/dashboard/organisator`)

**Features:**

- **Actieve Reizen Overzicht:** Real-time lijst van lopende reizen met status indicators
- **Aankomende Reizen:** Preview van toekomstige reizen
- **Weer Widget:** Live temperatuur voor Mekka en Medina (gecached in localStorage)
- **Hijri Kalender:** Islamitische datum weergave
- **Meldingen Widget:** Categorie-gebaseerde alert tellers (Financieel, Operationeel, Documentatie, Mislukte betaling)
  - **Business Value:** Organisator ziet direct wat aandacht nodig heeft zonder door menu's te navigeren

---

### 1.2 Reizen Management (`/dashboard/organisator/reizen`)

**Modules & Features:**

#### A. Reizen Overzicht (`/reizen`)

- **Reis CRUD:** Aanmaken, bewerken, verwijderen van reizen
- **Status Management:** Visuele status indicators (Actief, Concept, Geannuleerd)
- **Zoek & Filter:** Zoeken op reisnaam, filteren op status
- **Sortering:** Sorteerbaar op verschillende velden
- **Limiet Controle:** Automatische waarschuwing bij subscription limieten
- **Business Value:** Centraal overzicht van alle reizen, snel inzicht in welke reizen actief zijn

#### B. Reis Detail Pagina (`/reizen/[id]`)

**Uitgebreide reisbeheer met 8+ secties:**

1. **Reis Basisgegevens**
   - Reisnaam, start/einddatum, reiscode
   - Beschrijving met rich text editor
   - Status management (Concept → Actief → Afgerond)
   - **Business Value:** Complete reisinformatie op één plek

2. **Boeking-instellingen**
   - Online boekbaar toggle
   - Uitverkocht status
   - Aanbetaling percentage configuratie
   - Betaalregeling (volledig vs aanbetaling)
   - **Business Value:** Flexibele boekingsregels per reis

3. **Personen Configuratie**
   - Dynamische persoontypes (Volwassenen, Kinderen, Baby's, Senioren, etc.)
   - Prijs per type configuratie
   - **Business Value:** Ondersteunt alle reisformules, niet alleen standaard volwassenen/kinderen

4. **Kamertypes & Beschikbaarheid**
   - Kamerbeschikbaarheid per accommodatie
   - Room type counts (1-, 2-, 3-, 4-persoons)
   - Prijzen per kamertype
   - **Business Value:** Flexibele kamerconfiguratie per accommodatie

5. **Extra's Management**
   - Extra producten/diensten toevoegen
   - Prijzen en beschikbaarheid
   - **Business Value:** Upsell mogelijkheden (bijv. transfers, maaltijden)

6. **Reisprogramma (Schedule)**
   - **Automatische Generatie:** Systeem genereert automatisch activiteiten op basis van:
     - Vluchten (heen- en terugvlucht)
     - Transport tussen locaties
     - Accommodatie check-ins/check-outs
     - Activiteiten (Umrah, bezoeken, etc.)
   - **Handmatige Aanpassingen:** Activiteiten kunnen worden bewerkt, toegevoegd of verwijderd
   - **Dagelijkse Planning:** Activiteiten per dag met tijdstippen
   - **Visuele Tijdlijn:** Gantt-chart weergave voor klanten
   - **Business Value:**
     - **Tijdsbesparing:** Automatische generatie bespaart uren handwerk
     - **Consistentie:** Standaard activiteiten worden automatisch toegevoegd
     - **Flexibiliteit:** Handmatige aanpassingen blijven mogelijk
     - **Klantcommunicatie:** Duidelijke tijdlijn voor klanten

7. **FAQ Beheer**
   - Veelgestelde vragen per reis
   - Rich text antwoorden
   - **Business Value:** Vermindert support vragen, klanten vinden zelf antwoorden

8. **Boekingen Overzicht**
   - Real-time statistieken (aantal boekingen, pelgrims, omzet)
   - Recente boekingen lijst
   - **Business Value:** Direct inzicht in reis performance

---

### 1.3 Kamerindeling (`/reizen/[id]/kamerindeling/[accommodationId]`)

**Features:**

- **Automatische Kamerindeling:** AI-algoritme dat pelgrims toewijst op basis van:
  - Geslacht (man/vrouw scheiding)
  - Boekingsgroepen (co-bookers bij elkaar)
  - Kamertype voorkeur
  - Gemengde gender groepen (exclusieve kamers)
- **Handmatige Aanpassingen:** Sleep & drop interface voor individuele aanpassingen
- **Kamer Kopiëren:** Kopieer kamerindeling van één accommodatie naar andere
- **Ongeplaatste Pelgrims:** Overzicht met redenen waarom pelgrims niet geplaatst konden worden
- **Room Availability Management:** Beheer beschikbare kamers per accommodatie
- **Business Value:**
  - **Tijdsbesparing:** Automatische indeling bespaart uren handwerk
  - **Foutpreventie:** Algoritme voorkomt gender-conflicten en overbezetting
  - **Flexibiliteit:** Handmatige aanpassingen blijven mogelijk

---

### 1.4 Groepen & Begeleiders (`/reizen/[id]/groepen`)

**Features:**

- **Groepen Management:** Creëer en beheer groepen binnen een reis
- **Begeleider Toewijzing:** Koppel begeleiders aan groepen
- **Pelgrim Toewijzing:** Voeg pelgrims toe aan groepen
- **Groep Statistieken:** Overzicht per groep
- **Business Value:** Organiseer grote groepen in beheersbare eenheden met eigen begeleider

**Begeleiders Module (`/begeleiders`):**

- **Begeleider Profielen:** Complete profielbeheer
- **Documenten Upload:** Visums, certificaten, etc.
- **Reis Toewijzing:** Koppel begeleiders aan specifieke reizen
- **Business Value:** Centraal beheer van alle begeleiders en hun documentatie

---

### 1.5 Pelgrims Management (`/pelgrims`)

**Features:**

- **Pelgrim Overzicht:** Zoekbare lijst van alle pelgrims
- **Pelgrim Profiel:** Uitgebreid profiel met:
  - Persoonsgegevens (bewerkbaar)
  - Contactgegevens
  - Noodcontact
  - Documenten (paspoort, visum uploads)
  - Medische informatie (aandoeningen, rolstoelgebruik)
  - Reisgeschiedenis (alle boekingen)
  - Gerelateerde pelgrims (familie relaties)
  - Notities (interne opmerkingen)
- **Bulk Import:** Excel import functionaliteit voor pelgrims
- **Business Value:**
  - **Single Source of Truth:** Alle pelgrimdata op één plek
  - **Hergebruik:** Pelgrims kunnen meerdere reizen boeken, data blijft behouden
  - **Compliance:** Documenten tracking voor visum/paspoort verificatie

---

### 1.6 Boekingen Management (`/boekingen`)

#### A. Boekingen Overzicht (`/boekingen/overzicht`)

- **Filter & Zoek:** Filter op reis, zoek op boekingsnummer/naam
- **Status Overzicht:** Betalingsstatus, boekingsstatus
- **Export Mogelijkheden:** (via tabel functionaliteit)
- **Business Value:** Centraal overzicht van alle boekingen, snel vinden van specifieke boeking

#### B. Boeking Detail (`/boekingen/[id]`)

- **Complete Boeking Info:** Alle details van één boeking
- **Pelgrims Overzicht:** Alle pelgrims in deze boeking
- **Betalingshistorie:** Overzicht van alle betalingen
- **Facturen:**
  - Automatische factuur generatie (PDF)
  - Creditnota's
  - Email factuur naar klant
  - Print functionaliteit
- **Notities:** Interne notities per boeking
- **Completion Token:** Genereer link voor klant om profiel af te ronden
- **Business Value:**
  - **Automatische Facturering:** Facturen worden automatisch gegenereerd bij bevestiging
  - **Audit Trail:** Volledige betalingshistorie
  - **Klantcommunicatie:** Direct factuur emailen

#### C. Boekingsinstellingen (`/boekingen/instellingen`)

- **Factuur Templates:** Configureer factuur layout
- **Betalingstermijnen:** Configureer wanneer betalingen verwacht worden
- **Kortingscodes:** Beheer kortingscodes
- **Business Value:** Standaardiseer boekingsprocessen

#### D. Kortingscodes (`/boekingen/kortingscodes`)

- **Kortingscode Beheer:** Maak en beheer kortingscodes
- **Validatie Regels:** Percentage of vast bedrag, geldigheidsperiode
- **Business Value:** Marketing tool voor promoties

#### E. Statistieken (`/boekingen/statistieken`)

- **KPI Dashboard:**
  - Totaal boekingen
  - Totaal pelgrims
  - Totale omzet
  - Annuleringen
  - Gemiddelde omzet per boeking
  - Gemiddelde pelgrims per boeking
  - Gemiddelde lead time
  - Betalingsstatus breakdown
- **Timeline Grafieken:** Omzet, boekingen, pelgrims over tijd
- **Top Reizen:** Best presterende reizen
- **Pelgrim Demografie:** Gender verdeling, gemiddelde leeftijd, medische behoeften
- **Business Value:** Data-driven beslissingen, inzicht in trends en performance

---

### 1.7 Meldingen Systeem (`/meldingen`)

**Features:**

- **Categorie-gebaseerde Alerts:**
  - **Financieel:** Openstaande betalingen, contante betalingen
  - **Operationeel:** Ontbrekende begeleiders, incomplete kamerindeling
  - **Documentatie:** Ontbrekende/verlopende paspoorten, visums
  - **Mislukte betaling:** Abandoned bookings (niet afgeronde betalingen)
- **Urgentie Niveaus:** Hoog, Middel, Info
- **Actie Links:** Directe links naar relevante pagina's
- **Filter & Sortering:** Filter op categorie, sorteer op urgentie/datum
- **Historie:** Overzicht van opgeloste meldingen
- **Business Value:**
  - **Proactief Management:** Problemen worden automatisch gedetecteerd
  - **Prioritering:** Urgentie niveaus helpen focussen op belangrijkste taken
  - **Geen Vergeten Taken:** Systeem herinnert aan acties die nodig zijn

---

### 1.8 Organisatie Beheer (`/mijn-organisatie`)

**Features:**

- **Organisatie Profiel:** Bedrijfsgegevens, contactinfo
- **Branding Configuratie:**
  - Logo upload
  - Kleurenschema (header, buttons, achtergrond)
  - Header afbeelding
- **Factuur Instellingen:** KvK nummer, BTW nummer, bankrekening
- **Business Value:** White-label mogelijkheden, volledige branding controle

---

### 1.9 Organisatoren Beheer (`/organisatoren`)

**Features:**

- **Multi-user Support:** Meerdere organisatoren per organisatie
- **Rol Management:** Toegangsniveaus per gebruiker
- **Business Value:** Team collaboration, verschillende rollen (boekingen vs administratie)

---

## 2. De Klantreis & Boeking (`/booking` & `/(public)`)

### 2.1 Publieke Boekingspagina (`/(public)/book/[orgSlug]/[tripSlug]`)

**Features:**

- **White-label Boeking:** Volledig gebranded met organisatie kleuren en logo
- **Responsive Design:** Desktop en mobiel geoptimaliseerd
- **Multi-step Boekingsflow:**
  1. **Stap 1: Selectie**
     - Aantal personen (dynamische types: Volwassenen, Kinderen, Baby's, Senioren, etc.)
     - Kamerkeuze (1-, 2-, 3-, 4-persoons)
     - Extra's selectie
     - Real-time prijsberekening
     - Kortingscode invoer
  2. **Stap 2: Gegevens**
     - Hoofdboeker gegevens
     - Betaalmethode selectie (iDEAL, Bancontact, Creditcard, Contant)
     - Algemene voorwaarden acceptatie
     - Real-time validatie
  3. **Stap 3: Bevestiging**
     - Boekingssamenvatting
     - Betalingslink (Stripe Checkout)
- **Tijdlijn Visualisatie:** Gantt-chart weergave van reisprogramma
- **FAQ Sectie:** Veelgestelde vragen per reis
- **Business Value:**
  - **24/7 Boekingen:** Klanten kunnen altijd boeken
  - **Geen Handmatige Input:** Alle data komt direct binnen
  - **Minder Fouten:** Validatie voorkomt incomplete boekingen

---

### 2.2 Self-Service Profiel Afronding (`/booking/complete-profile`)

**Features:**

- **Token-based Access:** Veilige link per boeking
- **Multi-pilgrim Formulier:** Eén formulier voor alle pelgrims in de boeking
- **Data Pre-fill:** Hoofdboeker data kan worden overgenomen
- **Document Upload:** Paspoort upload tijdens invullen
- **Draft Save:** Tussentijds opslaan mogelijk
- **Validatie:** Real-time validatie van alle velden
- **Kamerkeuze:** Pelgrims kunnen voorkeur voor kamertype aangeven
- **Business Value:**
  - **Tijdsbesparing:** Organisator hoeft niet handmatig alle gegevens in te voeren
  - **Data Kwaliteit:** Klant vult eigen gegevens in, minder fouten
  - **Compliance:** Documenten worden direct geüpload en opgeslagen

---

### 2.3 Betalingsflow (`/(public)/pay/[id]`)

**Features:**

- **Stripe Integration:**
  - iDEAL, Bancontact, Creditcard support
  - Stripe Connect (per organisatie eigen Stripe account)
  - Application fee automatisch berekend
- **Contante Betaling:** Optie voor "Contant betalen op kantoor"
- **Aanbetaling vs Volledig:** Flexibele betalingsopties
- **Business Value:**
  - **Geautomatiseerde Betalingen:** Geen handmatige betalingsverwerking
  - **Multi-provider:** Ondersteunt alle Nederlandse betaalmethoden
  - **Compliance:** Automatische facturering bij betaling

---

### 2.4 Boeking Bevestiging (`/(public)/booking/success`)

**Features:**

- **Bevestigingspagina:** Direct na boeking
- **Email Bevestiging:** Automatisch verstuurd (zie automatisering)
- **Business Value:** Klant krijgt direct bevestiging, minder support vragen

---

## 3. De "Motor" & Automatisering (`/api`)

### 3.1 Email Automatisering (`/api/internal`)

#### A. Boekingsbevestiging (`send-booking-confirmation`)

- **Trigger:** Direct na succesvolle boeking
- **Content:**
  - Gebranded email met organisatie logo/kleuren
  - Boekingsdetails
  - Betalingsstatus
  - Link naar profiel afronding
- **Business Value:** Professionele eerste indruk, klant weet direct wat de volgende stap is

#### B. Profiel Herinnering (`send-profile-reminder`)

- **Trigger:** Automatisch via cronjob (Supabase Edge Function)
- **Content:** Herinnering om profiel af te ronden met vervaldatum
- **Business Value:** Verhoogt completion rate, minder incomplete boekingen

#### C. Betalingsherinnering (`send-payment-reminder`)

- **Trigger:** Automatisch via cronjob voor openstaande betalingen
- **Content:** Herinnering met openstaand bedrag en betalingslink
- **Business Value:** Automatische debiteurenbeheer, minder handmatige follow-ups

#### D. Betalingsbewijs (`send-payment-receipt`)

- **Trigger:** Na succesvolle betaling
- **Content:** Bevestiging van ontvangen betaling
- **Business Value:** Professionele communicatie, klant heeft bewijs

#### E. Activatie Email (`send-organizer-activation`)

- **Trigger:** Bij aanmaken nieuwe organisator account
- **Content:** Welkomstemail met activatielink
- **Business Value:** Smooth onboarding proces

---

### 3.2 "Nachtelijke Bewakers" - Automatische Checks (`/api/cron/daily-checks`)

**Dagelijkse automatische validatie (runs om 02:00 UTC):**

#### A. Betalingstermijn Check (Melding #3)

- **Check:** Reizen die binnen 7 dagen starten met openstaande betalingen
- **Alert:** "Betalingstermijn verstreken" met aantal dagen tot vertrek
- **Business Value:** Voorkomt dat klanten vertrekken zonder volledige betaling

#### B. Visum Validatie (Melding #4)

- **Check:** Pelgrims op reizen binnen 14 dagen zonder geldig visum document
- **Alert:** "Visum ontbreekt" of "Visum verloopt binnenkort"
- **Business Value:** Voorkomt problemen bij de grens, tijdige actie mogelijk

#### C. Paspoort Validatie (Melding #5)

- **Check:** Paspoorten die binnen 6 maanden na reis einde verlopen
- **Alert:** "Paspoort probleem" met specifieke pelgrim
- **Business Value:** Compliance met internationale reisregels (6-maanden regel)

#### D. Ontbrekende Begeleiders (Melding #6)

- **Check:** Groepen zonder toegewezen begeleider
- **Urgentie:** Dynamisch (hoog binnen 7 dagen, middel binnen 8-14 dagen)
- **Alert:** "Geen begeleider toegewezen"
- **Business Value:** Voorkomt reizen zonder begeleiding

#### E. Incomplete Kamerindeling (Melding #7)

- **Check:** Niet alle pelgrims zijn toegewezen aan kamers
- **Urgentie:** Dynamisch op basis van vertrekdatum
- **Alert:** "Kamerindeling incompleet"
- **Business Value:** Voorkomt problemen bij aankomst, tijdige planning

#### F. Abandoned Bookings Check (Edge Function: `check-abandoned-bookings`)

- **Check:** Elke 10 minuten - boekingen die 10-24 uur geleden gestart zijn maar niet betaald
- **Alert:** "Betaling niet afgerond" (categorie: payment_failed)
- **Business Value:** Vroege detectie van afgebroken boekingsprocessen, mogelijkheid tot follow-up

---

### 3.3 Profiel Completion Automatisering (`/api/booking/process-completion`)

**Wat gebeurt er automatisch wanneer een pelgrim zijn profiel afrondt:**

1. **User Account Creatie:**
   - Automatisch auth account aanmaken
   - Public user record aanmaken
   - Email activatie link genereren

2. **Pilgrim Record Update:**
   - Alle ingevulde gegevens opslaan
   - Documenten migreren van draft naar final
   - Medische informatie opslaan

3. **Early Warning Checks:**
   - **Paspoort Risico:** Direct check op 6-maanden regel
   - **Visum Taak:** Alert voor organisator om visumprocedure te starten

4. **Alert Generatie:**
   - **Rolstoelgebruik:** Alert als pelgrim rolstoel nodig heeft
   - **Business Value:** Organisator wordt direct geïnformeerd over speciale behoeften

5. **Status Updates:**
   - Document verificatiestatus → "Compleet"
   - User status → "Actief" (als binnen trip window)

6. **Email Activatie:**
   - Automatisch activatie email naar pelgrim
   - Gebranded met organisatie styling

**Business Value:** Volledig geautomatiseerd proces, organisator hoeft niets handmatig te doen

---

### 3.4 PDF & Document Generatie

#### A. Factuur PDF (`/api/organizer/bookings/[bookingId]/invoice`)

- **Automatische Generatie:** Facturen worden automatisch aangemaakt bij boeking bevestiging (database trigger)
- **PDF Export:** Download factuur als PDF
- **Email Functionaliteit:** Stuur factuur direct naar klant
- **Creditnota's:** Ondersteuning voor creditnota's
- **Business Value:**
  - **Compliance:** Automatische facturering voldoet aan administratieve eisen
  - **Tijdsbesparing:** Geen handmatige factuur creatie
  - **Professionaliteit:** Gebranded facturen met organisatie logo

---

### 3.5 Betalingsintegratie (`/api/booking/[bookingId]/checkout`)

**Stripe Connect Integration:**

- **Multi-tenant:** Elke organisatie heeft eigen Stripe account
- **Payment Methods:**
  - iDEAL (Nederlandse banken)
  - Bancontact (Belgische banken)
  - Creditcard (Visa, Mastercard, etc.)
- **Application Fee:** Automatisch 3% fee voor platform
- **Business Value:**
  - **Geautomatiseerde Betalingen:** Geen handmatige betalingsverwerking
  - **Compliance:** PCI-DSS compliant via Stripe
  - **Multi-country:** Ondersteunt Nederlandse én Belgische betaalmethoden

---

### 3.6 Import Functionaliteit (`/api/import/pilgrims`)

**Excel Import:**

- **Template Download:** Standaard Excel template met alle velden
- **Bulk Import:** Importeer honderden pelgrims in één keer
- **Data Validatie:** Automatische validatie tijdens import
- **Error Handling:** Duidelijke foutmeldingen bij problemen
- **Business Value:**
  - **Migratie:** Eenvoudig bestaande data importeren
  - **Tijdsbesparing:** Geen handmatige invoer van grote groepen

---

### 3.7 Document Management (`/api/upload`)

**Upload Endpoints:**

- **Pelgrim Documenten:** Paspoort, visum uploads
- **Begeleider Documenten:** Certificaten, visums
- **Organisatie Assets:** Logo, header images
- **Reis Assets:** Trip header images, kamer type images
- **Business Value:** Centraal documentbeheer, alle documenten op één plek

---

### 3.8 Weer & Externe Data (`/api/weather`)

**Features:**

- **Live Weer Data:** Temperatuur voor Mekka en Medina
- **Caching:** Data wordt gecached voor performance
- **Business Value:** Contextuele informatie voor organisator en klanten

---

## 4. Unieke Features (Hidden Gems)

### 4.1 Intelligente Kamerindeling Algoritme

**Wat maakt het uniek:**

- **In-Memory Processing:** Bulk data processing voor snelheid
- **Gender Rules:**
  - Gemengde groepen = Exclusieve kamers (niemand erbij)
  - Single gender = Open kamers (andere boekingen kunnen erbij)
- **Merge Logica:** `co_bookers_together` betekent "houdt ons bij elkaar" maar blokkeert niet voor anderen
- **Room Type Strictness:** Pelgrims komen alleen in hun geboekte kamertype
- **Business Value:**
  - **Tijdsbesparing:** Automatische indeling bespaart uren handwerk
  - **Foutpreventie:** Voorkomt gender-conflicten en overbezetting
  - **Flexibiliteit:** Ondersteunt complexe scenario's (gemengde groepen, verschillende boekingen samen)

---

### 4.2 Dynamische Persoontypes

**Unieke Feature:**

- Systeem ondersteunt niet alleen "Volwassenen" en "Kinderen"
- Configureerbaar per reis: Senioren, Gehandicapten, etc.
- Automatische prijsberekening per type
- **Business Value:** Flexibiliteit voor verschillende reisformules, niet beperkt tot standaard types

---

### 4.3 Multi-Accommodatie Support

**Feature:**

- Reizen kunnen meerdere accommodaties hebben (Mekka, Medina, etc.)
- Per accommodatie aparte kamerindeling
- Kamerindeling kan worden gekopieerd tussen accommodaties
- **Business Value:** Ondersteunt complexe reizen met meerdere stops

---

### 4.4 Relatie Tracking

**Feature:**

- Pelgrims kunnen gerelateerd worden aan elkaar (familie, vrienden)
- Relatie types: Familie, Vriend/Vriendin, Anders
- **Business Value:** Inzicht in groepsdynamiek, helpt bij planning

---

### 4.5 Medische Behoeften Tracking

**Feature:**

- Medische aandoeningen per pelgrim
- Rolstoelgebruik flag
- Automatische alerts bij speciale behoeften
- **Business Value:**
  - **Compliance:** Voldoet aan zorgplicht
  - **Planning:** Organisator kan tijdig assistentie regelen
  - **Risk Management:** Voorkomt problemen tijdens reis

---

### 4.6 Template Variables Systeem

**Feature:**

- Dynamic content in emails en facturen
- Variabelen zoals `{{booking_number}}`, `{{customer_name}}`, etc.
- **Business Value:** Personalisatie zonder handmatige aanpassingen

---

### 4.7 Soft Reset Functionaliteit

**Feature:**

- Profiel completion formulier detecteert "verse sessies"
- Maskert `preferred_roomtype` als paspoort nog niet ingevuld is
- **Business Value:** Betere UX, voorkomt verwarring bij eerste keer invullen

---

### 4.8 Draft Document System

**Feature:**

- Documenten kunnen worden geüpload tijdens profiel invullen
- Opslaan als "draft" voordat profiel compleet is
- Automatische migratie naar final location bij completion
- **Business Value:** Klant kan documenten uploaden zonder profiel af te ronden, voorkomt dataverlies

---

### 4.9 Subscription & Limiet Management

**Feature:**

- Per organisatie subscription plan
- Automatische limiet checks (max actieve reizen, etc.)
- Waarschuwingen bij limiet bereiken
- **Business Value:** Business model ondersteuning, verschillende pricing tiers

---

### 4.10 Multi-Organisatie Support

**Feature:**

- Platform ondersteunt meerdere organisaties
- Elke organisatie heeft eigen data, branding, gebruikers
- **Business Value:** SaaS model, één platform voor meerdere klanten

---

## 5. Business Value Samenvatting

### Tijdsbesparing

- **Automatische Kamerindeling:** Bespaart uren handwerk per reis
- **Automatische Facturering:** Geen handmatige factuur creatie
- **Email Automatisering:** Geen handmatige emails versturen
- **Bulk Import:** Snel grote groepen importeren

### Foutpreventie

- **Automatische Validatie:** Voorkomt incomplete boekingen
- **Document Checks:** Automatische paspoort/visum validatie
- **Betaling Checks:** Voorkomt reizen zonder volledige betaling
- **Gender Rules:** Voorkomt conflicten in kamerindeling

### Proactief Management

- **Meldingen Systeem:** Problemen worden automatisch gedetecteerd
- **Early Warnings:** Tijdige waarschuwingen voor risico's
- **Urgentie Niveaus:** Helpt prioriteren

### Professionaliteit

- **White-label Branding:** Volledige merkbeleving
- **Gebranded Emails:** Professionele communicatie
- **PDF Facturen:** Compliance-ready facturering

### Data-Driven

- **Statistieken Dashboard:** Inzicht in performance
- **Real-time Metrics:** Actuele KPI's
- **Trend Analysis:** Timeline grafieken

### Schaalbaarheid

- **Multi-tenant:** Ondersteunt meerdere organisaties
- **Bulk Operations:** Efficiënt voor grote groepen
- **In-Memory Processing:** Snelheid bij complexe operaties

---

## 6. Positionering: "Operationeel Besturingssysteem"

**Waarom deze positionering klopt:**

1. **Volledige Workflow:** Van boeking tot reis - alles in één systeem
2. **Automatisering:** Systeem werkt 24/7, ook 's nachts (cronjobs)
3. **Proactief:** Systeem waarschuwt voor problemen, niet reactief
4. **Compliance:** Automatische checks voor documenten, betalingen
5. **Integratie:** Betalingen, emails, documenten - alles geïntegreerd
6. **Data Centralisatie:** Alles op één plek, geen verspreide systemen

**Verschil met concurrentie:**

- Niet alleen een boekingssysteem
- Niet alleen een CRM
- Niet alleen een facturatie systeem
- **Het is alles in één:** Een compleet operationeel besturingssysteem specifiek voor Umrah-reisorganisaties

---

## 7. Technische Highlights (voor technische stakeholders)

- **Next.js 14+:** Modern React framework
- **Supabase:** Real-time database, auth, storage
- **Stripe Connect:** Multi-tenant payment processing
- **TypeScript:** Type-safe development
- **Edge Functions:** Serverless automatisering
- **GitHub Actions:** CI/CD en cronjobs
- **Responsive Design:** Mobile-first approach

---

**Einde Analyse**
