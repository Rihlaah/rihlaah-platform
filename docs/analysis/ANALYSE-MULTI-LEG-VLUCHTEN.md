# Impact Analyse: Ondersteuning voor Multi-Leg Vluchten (Vluchten met Tussenstops)

## Overzicht

Deze analyse beschrijft de impact van het toevoegen van ondersteuning voor multi-leg vluchten (vluchten met tussenstops) aan de "Nieuwe Reis" wizard en de rest van de applicatie.

**Huidige situatie:** De gebruiker kan 1 'Heenvlucht' en 1 'Terugvlucht' invoeren.  
**Gewenste situatie:** De gebruiker kan voor zowel heen- als terugreis **meerdere vluchtsegmenten** (connecting flights) invoeren (bijv. Amsterdam -> Istanbul, Istanbul -> Jeddah).

---

## 1. Database & Schema Analyse

### 1.1 Huidige Structuur (`trip_flights`)

**Huidige tabel structuur:**

```sql
CREATE TABLE IF NOT EXISTS public.trip_flights (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trip_id UUID REFERENCES public.trips(id) ON DELETE CASCADE NOT NULL,
    flight_type TEXT NOT NULL,             -- 'heen' or 'terug'
    connection_type TEXT DEFAULT 'direct',  -- 'direct' or 'met_overstap'
    airline TEXT NOT NULL,
    flight_number TEXT NOT NULL,
    departure_time TIME NOT NULL,
    departure_airport TEXT NOT NULL,
    arrival_airport TEXT NOT NULL,
    arrival_time TIME,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);
```

**Huidige TypeScript Interface:**

```typescript
export interface TripFlight {
  id: string;
  trip_id: string;
  flight_type: 'heen' | 'terug';
  connection_type: 'direct' | 'met_overstap';
  airline: string;
  flight_number: string;
  departure_time: string;
  departure_airport: string;
  arrival_airport: string;
  arrival_time: string;
  created_at: string;
  updated_at: string;
}
```

**Probleem:**

- Er is geen manier om de **volgorde** van vluchtsegmenten vast te leggen
- Er is geen manier om vluchtsegmenten te **groeperen** (welke segmenten horen bij elkaar)
- De `connection_type` kolom geeft alleen aan of er een overstap is, maar niet hoeveel segmenten

### 1.2 Schema Voorstel

**Optie A: Leg Order Kolom (Aanbevolen)**

```sql
ALTER TABLE public.trip_flights
ADD COLUMN leg_order INTEGER NOT NULL DEFAULT 1;

-- Index voor snelle queries
CREATE INDEX idx_trip_flights_leg_order ON public.trip_flights(trip_id, flight_type, leg_order);

-- Constraint: leg_order moet uniek zijn per trip_id + flight_type combinatie
ALTER TABLE public.trip_flights
ADD CONSTRAINT unique_leg_order_per_trip_type
UNIQUE(trip_id, flight_type, leg_order);
```

**Voordelen:**

- Eenvoudig te implementeren
- Backward compatible (default waarde 1)
- Geen extra tabellen nodig
- Efficiënte queries mogelijk

**Nadelen:**

- Geen expliciete groepering (maar dit is niet nodig als we `flight_type` + `leg_order` gebruiken)

**TypeScript Interface Update:**

```typescript
export interface TripFlight {
  id: string;
  trip_id: string;
  flight_type: 'heen' | 'terug';
  leg_order: number; // NIEUW: 1, 2, 3, etc. voor volgorde binnen flight_type
  connection_type: 'direct' | 'met_overstap'; // Kan worden afgeleid van leg_order > 1
  airline: string;
  flight_number: string;
  departure_time: string;
  departure_airport: string;
  arrival_airport: string;
  arrival_time: string;
  created_at: string;
  updated_at: string;
}
```

**Optie B: Connection ID (Alternatief)**

```sql
ALTER TABLE public.trip_flights
ADD COLUMN connection_id UUID,
ADD COLUMN leg_order INTEGER NOT NULL DEFAULT 1;

-- Vluchten met dezelfde connection_id horen bij elkaar
```

**Nadelen:**

- Complexer
- Niet nodig als we `flight_type` + `leg_order` gebruiken
- Extra logica nodig voor het genereren van connection_id's

**Aanbeveling:** Gebruik **Optie A** (leg_order kolom).

---

## 2. Risico Analyse

### 2.1 Kritieke Breaking Changes

#### 🔴 **Hoog Risico: Wizard State (`page.tsx`)**

**Huidige Code:**

```typescript
heenvlucht: {
  flight_type: string;
  flight_number: string;
  departure_airport: string;
  airline: string;
  departure_time: string;
  arrival_airport: string;
  arrival_time: string;
  flight_date: string;
}
```

**Probleem:**

- `heenvlucht` en `terugvlucht` zijn **enkele objecten**, niet arrays
- Alle code die `formData.heenvlucht.arrival_time` gebruikt, zal breken
- `calculateLogistics()` gebruikt `heenvlucht.arrival_time` direct (regel 471)

**Impact:**

- **BREAKING:** Alle code die `formData.heenvlucht.*` of `formData.terugvlucht.*` gebruikt moet worden aangepast
- **BREAKING:** UI componenten die vluchten tonen verwachten een enkel object

**Fix Vereist:**

```typescript
// NIEUW:
heenvlucht: Array<{
  flight_type: string;
  flight_number: string;
  departure_airport: string;
  airline: string;
  departure_time: string;
  arrival_airport: string;
  arrival_time: string;
  flight_date: string;
  leg_order: number; // NIEUW
}>;

// Gebruik in calculateLogistics:
const lastHeenvlucht = formData.heenvlucht[formData.heenvlucht.length - 1];
const arrivalTime = lastHeenvlucht.arrival_time;
```

#### 🔴 **Hoog Risico: Logistieke Tijdlijn (`calculateLogistics`)**

**Huidige Code (regel 471-472):**

```typescript
const arrivalTime = prev.heenvlucht.arrival_time;
const arrivalDate = prev.heenvlucht.flight_date || prev.startdatum;
```

**Probleem:**

- Gebruikt direct `heenvlucht.arrival_time` zonder te checken of het een array is
- Moet de **laatste** vlucht in de reeks pakken voor aankomsttijd
- Moet de **eerste** vlucht pakken voor vertrektijd

**Impact:**

- Transport berekeningen zullen falen
- Hotel check-in tijden worden verkeerd berekend

**Fix Vereist:**

```typescript
// Helper functie:
const getLastFlight = (flights: Flight[]) => flights[flights.length - 1];
const getFirstFlight = (flights: Flight[]) => flights[0];

// In calculateLogistics:
const lastHeenvlucht = getLastFlight(prev.heenvlucht);
const arrivalTime = lastHeenvlucht.arrival_time;
const arrivalDate = lastHeenvlucht.flight_date || prev.startdatum;

// Voor terugvlucht:
const firstTerugvlucht = getFirstFlight(prev.terugvlucht);
const departureTime = firstTerugvlucht.departure_time;
```

#### 🟡 **Middel Risico: Reisschema Generator (`route.ts`)**

**Huidige Code (regel 409-410):**

```typescript
const heenvlucht = trip.flights?.find((f: any) => f.flight_type === 'heen');
const terugvlucht = trip.flights?.find((f: any) => f.flight_type === 'terug');
```

**Probleem:**

- `.find()` pakt alleen de **eerste** vlucht met `flight_type === 'heen'`
- Als er meerdere segmenten zijn, worden alleen de eerste getoond
- Geen activiteiten voor tussenstops

**Impact:**

- Alleen eerste vluchtsegment wordt getoond in reisschema
- Tussenstops worden niet weergegeven
- Laatste aankomsttijd wordt niet gebruikt voor transport berekening

**Fix Vereist:**

```typescript
// Sorteer vluchten op leg_order en pak alle segmenten
const heenvluchtSegments =
  trip.flights
    ?.filter((f: any) => f.flight_type === 'heen')
    .sort((a: any, b: any) => a.leg_order - b.leg_order) || [];

const terugvluchtSegments =
  trip.flights
    ?.filter((f: any) => f.flight_type === 'terug')
    .sort((a: any, b: any) => a.leg_order - b.leg_order) || [];

// Genereer activiteit voor elk segment
heenvluchtSegments.forEach((segment, index) => {
  addActivity({
    naam: index === 0 ? 'Heenvlucht' : `Overstap vlucht ${index + 1}`,
    // ...
  });
});

// Gebruik laatste segment voor transport berekening
const lastHeenvlucht = heenvluchtSegments[heenvluchtSegments.length - 1];
```

#### 🟡 **Middel Risico: Template Variabelen (`template.utils.ts`)**

**Huidige Code (regel 226-234):**

```typescript
const heenvlucht = findFlightByType(['heen', 'heenreis']);
const vluchtHeen = heenvlucht?.airline ? getValue(heenvlucht.airline) : '';
resolved = resolved.replace(/\{\{vlucht_heen\}\}/g, vluchtHeen);

const terugvlucht = findFlightByType(['terug', 'terugreis']);
const vluchtTerug = terugvlucht?.airline ? getValue(terugvlucht.airline) : '';
resolved = resolved.replace(/\{\{vlucht_terug\}\}/g, vluchtTerug);
```

**Probleem:**

- `findFlightByType()` gebruikt `.find()` - pakt alleen eerste vlucht
- Als er meerdere airlines zijn (bijv. KLM + Saudia), wordt alleen de eerste getoond
- Geen manier om alle airlines te tonen

**Impact:**

- Template variabelen tonen mogelijk verkeerde airline
- Gebruikers verwachten mogelijk alle airlines te zien

**Fix Opties:**

**Optie 1: Comma-separated lijst (Aanbevolen)**

```typescript
const heenvluchtSegments = flights
  .filter((f) => ['heen', 'heenreis'].includes(f.flight_type?.toLowerCase()))
  .sort((a, b) => (a.leg_order || 1) - (b.leg_order || 1));

const vluchtHeen = heenvluchtSegments
  .map((f) => f.airline)
  .filter((airline, index, arr) => arr.indexOf(airline) === index) // Unieke airlines
  .join(', ');

resolved = resolved.replace(/\{\{vlucht_heen\}\}/g, vluchtHeen);
```

**Optie 2: Nieuwe variabelen**

```typescript
// Nieuwe variabelen:
{{vlucht_heen_1}} -> Eerste segment airline
{{vlucht_heen_2}} -> Tweede segment airline
{{vlucht_heen_all}} -> Alle airlines (comma-separated)
```

**Aanbeveling:** Gebruik **Optie 1** (comma-separated) voor backward compatibility, voeg **Optie 2** toe voor meer flexibiliteit.

#### 🟢 **Laag Risico: Detailpagina Weergave (`[id]/page.tsx`)**

**Huidige Code (regel 2262):**

```typescript
{trip.flights.map((flight, index) => (
  <div key={flight.id}>
    <SectionTitle title={index === 0 ? 'Heenvlucht' : 'Terugvlucht'} />
    {/* ... */}
  </div>
))}
```

**Probleem:**

- Gebruikt `index` om te bepalen of het heen- of terugvlucht is
- Werkt niet correct als er meerdere segmenten zijn

**Impact:**

- Visuele weergave kan verwarrend zijn
- Niet kritiek, maar UX probleem

**Fix Vereist:**

```typescript
// Groepeer vluchten per flight_type en sorteer op leg_order
const heenvluchten = trip.flights
  .filter(f => f.flight_type === 'heen')
  .sort((a, b) => a.leg_order - b.leg_order)

const terugvluchten = trip.flights
  .filter(f => f.flight_type === 'terug')
  .sort((a, b) => a.leg_order - b.leg_order)

// Render heenvluchten
heenvluchten.map((flight, index) => (
  <div key={flight.id}>
    <SectionTitle title={index === 0 ? 'Heenvlucht' : `Overstap vlucht ${index + 1}`} />
    {/* ... */}
  </div>
))

// Render terugvluchten
terugvluchten.map((flight, index) => (
  <div key={flight.id}>
    <SectionTitle title={index === 0 ? 'Terugvlucht' : `Overstap vlucht ${index + 1}`} />
    {/* ... */}
  </div>
))
```

#### 🟢 **Laag Risico: Database Save Logica (`database.ts`)**

**Huidige Code (regel 5045-5064):**

```typescript
async createFlight(tripId: string, flightData: ...) {
  const { data, error } = await supabase
    .from('trip_flights')
    .insert({
      trip_id: tripId,
      ...flightData,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    })
    .select()
    .single()
}
```

**Probleem:**

- Werkt alleen voor één vlucht per keer
- Wizard roept dit 2x aan (heen + terug)

**Impact:**

- Moet worden aangepast om meerdere vluchten per keer te kunnen opslaan
- Of wizard moet loop gebruiken

**Fix Vereist:**

```typescript
// In handleSubmit (page.tsx):
// Oude code:
await tripService.createFlight(newTrip.id, { ...heenvlucht });

// Nieuwe code:
for (const segment of formData.heenvlucht) {
  await tripService.createFlight(newTrip.id, {
    ...segment,
    flight_type: 'heen',
    leg_order: segment.leg_order || 1,
  });
}
```

---

## 3. Refactor Lijst

### 3.1 Database & Migratie

**Bestanden:**

- `supabase/migrations/[datum]_add_leg_order_to_flights.sql` (nieuw)
  - Voeg `leg_order` kolom toe
  - Voeg index toe
  - Voeg constraint toe
  - Update bestaande records (set `leg_order = 1`)

**Acties:**

1. Maak migratie bestand
2. Test migratie op development database
3. Update TypeScript interface in `lib/types.ts`

### 3.2 Wizard State & UI (`app/dashboard/organisator/reizen/nieuw/page.tsx`)

**Functies/Code Secties:**

- `TripCreationData` interface (regel 14-79)
  - Wijzig `heenvlucht` van object naar `Array<Flight>`
  - Wijzig `terugvlucht` van object naar `Array<Flight>`
  - Voeg `leg_order` toe aan flight object

- `formData` initialisatie (regel 90-129)
  - Wijzig naar arrays: `heenvlucht: [{ ... }]`
  - Wijzig naar arrays: `terugvlucht: [{ ... }]`

- `handleFlightChange` (regel 320-400)
  - Aanpassen om met arrays te werken
  - Toevoegen logica voor `leg_order` beheer

- `calculateLogistics` (regel 460-681)
  - **KRITIEK:** Aanpassen om laatste vlucht te pakken voor aankomst
  - **KRITIEK:** Aanpassen om eerste vlucht te pakken voor vertrek
  - Helper functies toevoegen: `getLastFlight()`, `getFirstFlight()`

- `handleSubmit` (regel 703-832)
  - Wijzig loop om alle vluchtsegmenten op te slaan
  - Zorg dat `leg_order` correct wordt ingesteld

- UI Componenten (Stap 2 & 3)
  - Toevoegen "Voeg segment toe" knop
  - Toevoegen "Verwijder segment" knop
  - Dynamische lijst van vluchtsegmenten
  - Visuele indicatie van volgorde (1, 2, 3, etc.)

**Nieuwe Functies:**

```typescript
const addFlightSegment = (type: 'heen' | 'terug') => {
  setFormData((prev) => ({
    ...prev,
    [type === 'heen' ? 'heenvlucht' : 'terugvlucht']: [
      ...prev[type === 'heen' ? 'heenvlucht' : 'terugvlucht'],
      {
        flight_type: '',
        flight_number: '',
        departure_airport: '',
        airline: '',
        departure_time: '',
        arrival_airport: '',
        arrival_time: '',
        flight_date: '',
        leg_order: prev[type === 'heen' ? 'heenvlucht' : 'terugvlucht'].length + 1,
      },
    ],
  }));
};

const removeFlightSegment = (type: 'heen' | 'terug', index: number) => {
  setFormData((prev) => {
    const segments = prev[type === 'heen' ? 'heenvlucht' : 'terugvlucht'];
    const newSegments = segments
      .filter((_, i) => i !== index)
      .map((segment, i) => ({ ...segment, leg_order: i + 1 })); // Hernummer

    return {
      ...prev,
      [type === 'heen' ? 'heenvlucht' : 'terugvlucht']: newSegments,
    };
  });
};
```

### 3.3 Logistieke Tijdlijn (Stap 5)

**Visuele Weergave:**

- **Optie A:** Meerdere blokjes (één per segment)
  - Voordeel: Duidelijk, toont alle informatie
  - Nadeel: Kan veel ruimte innemen

- **Optie B:** Één blokje met expandable details
  - Voordeel: Compact, minder ruimte
  - Nadeel: Minder direct zichtbaar

**Aanbeveling:** Gebruik **Optie A** (meerdere blokjes) voor duidelijkheid.

**Code Aanpassingen:**

- Stap 5 UI component
- Toon alle vluchtsegmenten in chronologische volgorde
- Gebruik `leg_order` voor visuele nummering

### 3.4 Template Variabelen (`utils/template.utils.ts`)

**Functies:**

- `resolveTripTemplate` (regel 51-352)
  - Wijzig `findFlightByType` om alle segmenten te vinden
  - Update `{{vlucht_heen}}` en `{{vlucht_terug}}` logica
  - Implementeer comma-separated lijst voor meerdere airlines

**Nieuwe Variabelen (Optioneel):**

- `{{vlucht_heen_1}}` - Eerste segment airline
- `{{vlucht_heen_2}}` - Tweede segment airline
- `{{vlucht_heen_all}}` - Alle airlines (comma-separated)
- `{{vlucht_terug_1}}`, `{{vlucht_terug_2}}`, `{{vlucht_terug_all}}`

**Bestand:**

- `components/booking/TemplateVariableToolbar.tsx`
  - Voeg nieuwe variabelen toe aan `TEMPLATE_VARIABLES` array (optioneel)

### 3.5 Reisschema Generator (`app/api/trips/[tripId]/schedule/route.ts`)

**Functies:**

- `generateActivitiesFromTripData` (regel 377-587)
  - Wijzig vlucht ophalen logica (regel 409-410)
  - Genereer activiteit voor elk vluchtsegment
  - Gebruik laatste segment voor transport berekening

**Code Aanpassingen:**

```typescript
// Oude code (regel 409-427):
const heenvlucht = trip.flights?.find((f: any) => f.flight_type === 'heen')
if (heenvlucht) {
  addActivity({ ... })
}

// Nieuwe code:
const heenvluchtSegments = trip.flights
  ?.filter((f: any) => f.flight_type === 'heen')
  .sort((a: any, b: any) => (a.leg_order || 1) - (b.leg_order || 1)) || []

heenvluchtSegments.forEach((segment, index) => {
  addActivity({
    reis_id: trip.id,
    datum: startDate.format('YYYY-MM-DD'), // Of segment specifieke datum
    tijd: segment.departure_time,
    naam: index === 0 ? 'Heenvlucht' : `Overstap vlucht ${index + 1}`,
    omschrijving: `Vlucht van ${segment.departure_airport} naar ${segment.arrival_airport} met ${segment.airline} ${segment.flight_number}. Houd de app in de gaten voor verdere instructies van je begeleider.`,
    opmerkingen: null
  })
})

// Gebruik laatste segment voor transport berekening
const lastHeenvlucht = heenvluchtSegments[heenvluchtSegments.length - 1]
if (lastHeenvlucht && sortedAccommodations.length > 0) {
  // Transport logica gebruiken lastHeenvlucht.arrival_time
}
```

### 3.6 Detailpagina Weergave (`app/dashboard/organisator/reizen/[id]/page.tsx`)

**Code Secties:**

- Vlucht sectie rendering (regel 2233-2400)
  - Groepeer vluchten per `flight_type`
  - Sorteer op `leg_order`
  - Toon visuele indicatie van volgorde

**Aanpassingen:**

- Update `handleEditClick('vlucht')` logica
- Update `handleSave` logica voor meerdere vluchten
- Update UI om segmenten te tonen met nummering

### 3.7 Database Service (`lib/database.ts`)

**Functies:**

- `createFlight` (regel 5045-5064)
  - Geen wijzigingen nodig (werkt al voor individuele vluchten)
  - Wizard moet loop gebruiken

- `updateFlight` (regel 5110-5130)
  - Geen wijzigingen nodig

- `getFlights` (indien aanwezig)
  - Zorg dat vluchten gesorteerd worden op `leg_order`

---

## 4. Implementatie Strategie

### 4.1 Fase 1: Database & Types (Week 1)

1. **Migratie maken:**

   ```sql
   -- supabase/migrations/[datum]_add_leg_order_to_flights.sql
   ALTER TABLE public.trip_flights
   ADD COLUMN IF NOT EXISTS leg_order INTEGER NOT NULL DEFAULT 1;

   CREATE INDEX IF NOT EXISTS idx_trip_flights_leg_order
   ON public.trip_flights(trip_id, flight_type, leg_order);

   ALTER TABLE public.trip_flights
   ADD CONSTRAINT unique_leg_order_per_trip_type
   UNIQUE(trip_id, flight_type, leg_order);
   ```

2. **TypeScript interfaces updaten:**
   - `lib/types.ts`: Voeg `leg_order: number` toe aan `TripFlight`

3. **Test:** Verifieer dat bestaande vluchten `leg_order = 1` hebben

### 4.2 Fase 2: Wizard State (Week 1-2)

1. **State structuur aanpassen:**
   - `TripCreationData` interface: arrays voor `heenvlucht` en `terugvlucht`
   - `formData` initialisatie: arrays met één element

2. **Helper functies toevoegen:**
   - `getLastFlight()`, `getFirstFlight()`
   - `addFlightSegment()`, `removeFlightSegment()`

3. **`calculateLogistics` fixen:**
   - Gebruik `getLastFlight()` voor aankomst
   - Gebruik `getFirstFlight()` voor vertrek

4. **Test:** Verifieer dat logistieke berekeningen correct werken

### 4.3 Fase 3: UI Componenten (Week 2)

1. **Stap 2 & 3 UI:**
   - Dynamische lijst van vluchtsegmenten
   - "Voeg segment toe" / "Verwijder segment" knoppen
   - Visuele nummering (1, 2, 3, etc.)

2. **Stap 5 Tijdlijn:**
   - Toon alle vluchtsegmenten
   - Visuele indicatie van volgorde

3. **Test:** E2E test van wizard flow

### 4.4 Fase 4: Backend & Generators (Week 2-3)

1. **Reisschema generator:**
   - Update `generateActivitiesFromTripData`
   - Genereer activiteiten voor alle segmenten

2. **Template variabelen:**
   - Update `resolveTripTemplate`
   - Implementeer comma-separated lijst

3. **Detailpagina:**
   - Update vlucht weergave
   - Groepeer en sorteer segmenten

4. **Test:** Verifieer dat alle generatoren correct werken

### 4.5 Fase 5: Testing & Refinement (Week 3)

1. **Unit tests:**
   - Test helper functies
   - Test logistieke berekeningen

2. **Integration tests:**
   - Test volledige wizard flow
   - Test reisschema generatie
   - Test template resolutie

3. **User acceptance testing:**
   - Test met echte gebruikers
   - Verzamel feedback

---

## 5. Samenvatting

### 5.1 Kritieke Breaking Changes

1. **Wizard State:** `heenvlucht` en `terugvlucht` worden arrays
2. **Logistieke Berekeningen:** Moeten laatste/eerste vlucht pakken
3. **Reisschema Generator:** Moet alle segmenten genereren
4. **Template Variabelen:** Moeten meerdere airlines ondersteunen

### 5.2 Database Wijzigingen

- **Nieuwe kolom:** `leg_order INTEGER NOT NULL DEFAULT 1`
- **Nieuwe index:** `idx_trip_flights_leg_order`
- **Nieuwe constraint:** `unique_leg_order_per_trip_type`

### 5.3 Bestanden die Aangepast Moeten Worden

1. `supabase/migrations/[datum]_add_leg_order_to_flights.sql` (nieuw)
2. `lib/types.ts` (TripFlight interface)
3. `app/dashboard/organisator/reizen/nieuw/page.tsx` (wizard state & logica)
4. `app/api/trips/[tripId]/schedule/route.ts` (reisschema generator)
5. `utils/template.utils.ts` (template resolutie)
6. `app/dashboard/organisator/reizen/[id]/page.tsx` (detailpagina weergave)
7. `components/booking/TemplateVariableToolbar.tsx` (optioneel, nieuwe variabelen)

### 5.4 Geschatte Tijd

- **Fase 1 (Database):** 2-4 uur
- **Fase 2 (Wizard State):** 8-12 uur
- **Fase 3 (UI):** 12-16 uur
- **Fase 4 (Backend):** 8-12 uur
- **Fase 5 (Testing):** 8-12 uur

**Totaal:** ~38-56 uur (1-1.5 week full-time)

---

## 6. Aanbevelingen

1. **Start met database migratie** - Dit is de basis voor alles
2. **Implementeer backward compatibility** - Bestaande vluchten moeten blijven werken
3. **Test grondig** - Logistieke berekeningen zijn kritiek
4. **Documenteer nieuwe features** - Gebruikers moeten weten hoe multi-leg vluchten werken
5. **Overweeg UX verbeteringen** - Visuele indicatie van volgorde is belangrijk

---

**Einde Analyse**
