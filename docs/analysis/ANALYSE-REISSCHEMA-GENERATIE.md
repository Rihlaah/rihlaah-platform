# Analyse: Automatische Generatie van Reisschema

## Overzicht

Dit document beschrijft hoe het reisschema automatisch wordt gegenereerd wanneer een nieuwe reis wordt aangemaakt. Het analyseert de volledige flow van het aanmaken van een reis tot het genereren van activiteiten in het reisschema.

---

## 1. Flow Overzicht

### 1.1 Reis Aanmaken (Create Trip Wizard)

**Bestand:** `app/dashboard/organisator/reizen/nieuw/page.tsx`

**Stappen:**

1. Gebruiker vult reisgegevens in (Stap 1-5)
2. Bij `handleSubmit()` (regel 703) wordt de reis aangemaakt
3. Vluchten, accommodaties en transport worden opgeslagen in de database
4. Gebruiker wordt doorgestuurd naar de detailpagina

**Belangrijke Code Secties:**

```typescript
// Regel 766-813: handleSubmit functie
const handleSubmit = async () => {
  // ... validatie en trip aanmaken ...

  // Create flights (regel 766-787)
  await tripService.createFlight(newTrip.id, { ... })
  await tripService.createFlight(newTrip.id, { ... })

  // Create accommodations (regel 789-801)
  for (const city of formData.cities) {
    await tripService.createAccommodation(newTrip.id, { ... })
  }

  // Create transport (regel 803-813)
  for (const transport of formData.transport) {
    if (transport.transport_type) {
      await tripService.createTransport(newTrip.id, { ... })
    }
  }
}
```

**Belangrijk:** Transport records worden alleen aangemaakt als `transport.transport_type` bestaat.

---

### 1.2 Transport Array Populatie

**Bestand:** `app/dashboard/organisator/reizen/nieuw/page.tsx`

**Functie:** `calculateLogistics()` (regel 460-681)

Deze functie wordt automatisch getriggerd via een `useEffect` hook wanneer:

- Relevante `formData` velden wijzigen
- Gebruiker navigeert naar Stap 5 (Logistieke Tijdlijn)

**Wat doet `calculateLogistics()`?**

1. **STEP A: Airport → Hotel 1** (regel 470-531)
   - Berekent transfer tijd (vlucht aankomst + 1u)
   - Maakt transport record aan: `{ route_name: "Airport > Hotel Stad 1", transport_type: "Bus", ... }`
   - Berekent hotel check-in tijd (transfer + 2u)

2. **STEP B: Tussenreizen** (regel 533-640)
   - Voor elke stad-paar (i → i+1):
     - **Bus modus:** 1 transport record
       - `route_name: "Hotel Stad i > Hotel Stad i+1"`
       - `transport_type: "Bus"`
       - Alleen als `busDepartureTime` is ingevuld
     - **Trein modus:** 3 transport records
       - Bus 1: `"Hotel Stad i > Station Stad i"` (Treintijd - 3u)
       - Trein: `"Station Stad i > Station Stad i+1"` (Treintijd)
       - Bus 2: `"Station Stad i+1 > Hotel Stad i+1"` (Treintijd + 3u)
       - Alleen als `trainDepartureTime` is ingevuld

3. **STEP C: Hotel Last → Airport** (regel 642-676)
   - Berekent pickup tijd (vlucht vertrek - 7u)
   - Maakt transport record aan: `{ route_name: "Hotel Last > Airport", transport_type: "Bus", ... }`

**Resultaat:** De `transportRecords` array wordt toegevoegd aan `formData.transport` (regel 678).

---

### 1.3 Database Opslag

**Bestand:** `lib/database.ts`

**Functies:**

- `createFlight()` (regel 5045-5064)
- `createAccommodation()` (regel 5067-5086)
- `createTransport()` (regel 5089-5108)

**Transport Opslag:**

```typescript
async createTransport(tripId: string, transportData: ...) {
  const { data, error } = await supabase
    .from('trip_transport')
    .insert({
      trip_id: tripId,
      ...transportData,  // route_name, transport_type, transport_date, transport_time
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    })
    .select()
    .single()
}
```

**Belangrijk:** Elke transport record wordt individueel opgeslagen in de `trip_transport` tabel.

---

## 2. Reisschema Generatie

### 2.1 API Endpoint

**Bestand:** `app/api/trips/[tripId]/schedule/route.ts`

**Endpoint:** `POST /api/trips/[tripId]/schedule`

**Functie:** `generateBulkActivities()` (regel 89-347)

**Flow:**

1. Haalt trip data op met alle gerelateerde records:

   ```typescript
   const { data: trip } = await supabaseAdmin
     .from('trips')
     .select(
       `
       *,
       flights:trip_flights(*),
       accommodations:trip_accommodations(*),
       transport:trip_transport(*)
     `,
     )
     .eq('id', tripId)
     .single();
   ```

2. Controleert of er al system-generated activiteiten bestaan (`is_manual = false`)

3. Genereert activiteiten via `generateActivitiesFromTripData(trip)` (regel 377-587)

4. Slaat activiteiten op in `activiteiten` tabel

---

### 2.2 Activiteiten Generatie

**Bestand:** `app/api/trips/[tripId]/schedule/route.ts`

**Functie:** `generateActivitiesFromTripData()` (regel 377-587)

**Wat wordt gegenereerd?**

#### 2.2.1 Heenvlucht (regel 417-427)

```typescript
if (heenvlucht) {
  addActivity({
    reis_id: trip.id,
    datum: startDate.format('YYYY-MM-DD'),
    tijd: heenvlucht.departure_time,
    naam: 'Heenvlucht',
    omschrijving: `Vlucht van ${heenvlucht.departure_airport} naar ${heenvlucht.arrival_airport} ...`,
    opmerkingen: null,
  });
}
```

#### 2.2.2 Transport Airport → Hotel 1 (regel 429-456)

**Logica:**

- Zoekt transport record waarvan `transport_date` overeenkomt met:
  - `startdatum` (heenvlucht datum), OF
  - `check_in_date` van eerste accommodatie

```typescript
const transportFromAirport = sortedTransport.find((t: any) => {
  const transportDate = dayjs(t.transport_date);
  const heenvluchtDate = startDate;
  const checkInDate = dayjs(firstAccommodation.check_in_date);

  return transportDate.isSame(heenvluchtDate) || transportDate.isSame(checkInDate);
});

if (transportFromAirport) {
  addActivity({
    reis_id: trip.id,
    datum: transportFromAirport.transport_date,
    tijd: transportFromAirport.transport_time,
    naam: `Reis van luchthaven naar ${firstAccommodation.city}`,
    omschrijving: `${transportFromAirport.transport_type}reis van de luchthaven naar ${firstAccommodation.city}...`,
    opmerkingen: null,
  });
}
```

**⚠️ BELANGRIJK:** Als er geen transport record wordt gevonden dat matcht op datum, wordt er GEEN activiteit aangemaakt.

#### 2.2.3 Inchecken Hotel 1 (regel 458-476)

```typescript
addActivity({
  reis_id: trip.id,
  datum: firstAccommodation.check_in_date,
  tijd: firstAccommodation.check_in_time || '14:00',
  naam: `Inchecken hotel ${firstAccommodation.city}`,
  omschrijving: `Inchecken in ${firstAccommodation.hotel_name}...`,
  opmerkingen: null,
});
```

#### 2.2.4 Uitchecken Hotel 1 + Transport naar Hotel 2 (regel 478-517)

**Logica:**

1. Uitchecken activiteit wordt aangemaakt
2. Transport tussen accommodaties wordt gezocht:

   ```typescript
   const transportBetweenAccommodations = sortedTransport.find((t: any) =>
     dayjs(t.transport_date).isSame(dayjs(firstAccommodation.check_out_date)),
   );
   ```

   **⚠️ BELANGRIJK:** Transport moet exact dezelfde datum hebben als `check_out_date` van eerste accommodatie.

3. Als transport wordt gevonden, wordt activiteit aangemaakt:
   ```typescript
   if (transportBetweenAccommodations) {
     addActivity({
       naam: `Reis van ${firstAccommodation.city} naar ${secondAccommodation.city}`,
       omschrijving: `${transportBetweenAccommodations.transport_type}reis van ...`,
       ...
     })
   }
   ```

#### 2.2.5 Inchecken Hotel 2 (regel 509-517)

- Wordt altijd aangemaakt als er 2+ accommodaties zijn

#### 2.2.6 Uitchecken Hotel 2 + Transport naar Airport (regel 519-543)

**Logica:**

1. Uitchecken activiteit wordt aangemaakt
2. Transport naar luchthaven wordt gezocht:
   ```typescript
   const transportToAirport = sortedTransport.find((t: any) =>
     dayjs(t.transport_date).isSame(dayjs(secondAccommodation.check_out_date)),
   );
   ```
   **⚠️ BELANGRIJK:** Transport moet exact dezelfde datum hebben als `check_out_date` van laatste accommodatie.

#### 2.2.7 Terugvlucht (regel 574-584)

- Wordt altijd aangemaakt als `terugvlucht` bestaat

---

## 3. Mogelijke Problemen

### 3.1 Transport-activiteiten verschijnen niet

**Mogelijke Oorzaken:**

#### Oorzaak 1: Transport records worden niet aangemaakt tijdens trip creation

**Check:**

- In `handleSubmit()` (regel 803-813): wordt `formData.transport` correct doorlopen?
- Heeft elk transport record een `transport_type`?
- Wordt `calculateLogistics()` getriggerd voordat de gebruiker de reis aanmaakt?

**Debug:**

```typescript
// Voeg toe in handleSubmit voor de transport loop:
console.log('Transport records to save:', formData.transport);
console.log('Transport records count:', formData.transport.length);
```

#### Oorzaak 2: Datum mismatch tussen transport en accommodatie

**Probleem:**

- Transport Airport → Hotel 1: moet datum hebben die matcht met `startdatum` OF `check_in_date` van eerste accommodatie
- Transport tussen steden: moet datum hebben die exact matcht met `check_out_date` van vertrekstad
- Transport Hotel Last → Airport: moet datum hebben die exact matcht met `check_out_date` van laatste accommodatie

**Check:**

```typescript
// In generateActivitiesFromTripData, voeg logging toe:
console.log('Transport records:', sortedTransport);
console.log('First accommodation check_in_date:', firstAccommodation.check_in_date);
console.log('Start date:', startDate.format('YYYY-MM-DD'));
```

#### Oorzaak 3: Transport records hebben geen `transport_type`

**Probleem:**

- In `handleSubmit()` (regel 805): `if (transport.transport_type)` - als dit `false` is, wordt record overgeslagen

**Check:**

```typescript
// Voeg toe in calculateLogistics:
console.log('Transport record:', {
  route_name: transport.route_name,
  transport_type: transport.transport_type,
  transport_date: transport.transport_date,
  transport_time: transport.transport_time,
});
```

#### Oorzaak 4: `calculateLogistics()` wordt niet getriggerd

**Probleem:**

- `useEffect` dependencies zijn niet compleet
- Gebruiker navigeert niet naar Stap 5 voordat reis wordt aangemaakt

**Check:**

```typescript
// Zoek useEffect die calculateLogistics aanroept (rond regel 690-710)
// Controleer dependencies array
```

#### Oorzaak 5: Transport records worden niet correct opgeslagen

**Probleem:**

- Database error tijdens `createTransport()`
- `transport_type` is lege string in plaats van "Bus" of "Trein"

**Check:**

```typescript
// In createTransport (lib/database.ts), voeg error logging toe:
if (error) {
  console.error('Error creating transport:', error);
  console.error('Transport data:', transportData);
  throw new Error(`Database error: ${error.message}`);
}
```

---

### 3.2 Specifieke Transport Types

#### Bus Transport

- **Verwacht:** `transport_type = "Bus"`
- **Check:** In `calculateLogistics()` (regel 509): `transport_type: 'Bus'`

#### Trein Transport

- **Verwacht:** 3 records met verschillende `transport_type` waarden:
  - Bus 1: `transport_type = "Bus"`
  - Trein: `transport_type = "Trein"`
  - Bus 2: `transport_type = "Bus"`
- **Check:** In `calculateLogistics()` (regel 590-620)

**⚠️ BELANGRIJK:** Als `trainDepartureTime` niet is ingevuld, worden GEEN trein records aangemaakt (regel 584).

---

## 4. Debug Checklist

### Stap 1: Controleer Transport Array in FormData

```typescript
// Voeg toe in handleSubmit, voor de transport loop:
console.log('=== TRANSPORT DEBUG ===');
console.log('formData.transport:', JSON.stringify(formData.transport, null, 2));
console.log('Transport count:', formData.transport.length);
formData.transport.forEach((t, i) => {
  console.log(`Transport ${i}:`, {
    route_name: t.route_name,
    transport_type: t.transport_type,
    transport_date: t.transport_date,
    transport_time: t.transport_time,
    hasType: !!t.transport_type,
  });
});
```

### Stap 2: Controleer Database Records

```sql
-- Run in Supabase SQL Editor:
SELECT * FROM trip_transport
WHERE trip_id = 'YOUR_TRIP_ID'
ORDER BY transport_date, transport_time;
```

### Stap 3: Controleer Reisschema Generatie

```typescript
// In generateActivitiesFromTripData, voeg logging toe:
console.log('=== SCHEDULE GENERATION DEBUG ===');
console.log('Trip ID:', trip.id);
console.log('Transport records:', sortedTransport);
console.log('Transport count:', sortedTransport.length);
sortedTransport.forEach((t, i) => {
  console.log(`Transport ${i}:`, {
    route_name: t.route_name,
    transport_type: t.transport_type,
    transport_date: t.transport_date,
    transport_time: t.transport_time,
  });
});
```

### Stap 4: Controleer Datum Matching

```typescript
// In generateActivitiesFromTripData, voor transport matching:
console.log('=== DATE MATCHING DEBUG ===');
console.log('Start date:', startDate.format('YYYY-MM-DD'));
console.log('First accommodation check_in_date:', firstAccommodation?.check_in_date);
console.log('First accommodation check_out_date:', firstAccommodation?.check_out_date);
console.log(
  'Transport dates:',
  sortedTransport.map((t) => t.transport_date),
);
```

---

## 5. Code Locaties Samenvatting

| Functie                          | Bestand                                           | Regel     | Beschrijving                                        |
| -------------------------------- | ------------------------------------------------- | --------- | --------------------------------------------------- |
| `handleSubmit`                   | `app/dashboard/organisator/reizen/nieuw/page.tsx` | 703-832   | Slaat trip, vluchten, accommodaties en transport op |
| `calculateLogistics`             | `app/dashboard/organisator/reizen/nieuw/page.tsx` | 460-681   | Berekent transport records en hotel tijden          |
| `createTransport`                | `lib/database.ts`                                 | 5089-5108 | Slaat transport record op in database               |
| `generateBulkActivities`         | `app/api/trips/[tripId]/schedule/route.ts`        | 89-347    | Genereert activiteiten op basis van trip data       |
| `generateActivitiesFromTripData` | `app/api/trips/[tripId]/schedule/route.ts`        | 377-587   | Converteert trip data naar activiteiten             |

---

## 6. Conclusie

Het reisschema wordt automatisch gegenereerd in twee stappen:

1. **Tijdens Trip Creation:** Transport records worden berekend door `calculateLogistics()` en opgeslagen in `formData.transport`, waarna ze worden opgeslagen in de database via `createTransport()`.

2. **Tijdens Schedule Generation:** De API endpoint `/api/trips/[tripId]/schedule` haalt alle trip data op (inclusief transport) en genereert activiteiten via `generateActivitiesFromTripData()`.

**Belangrijkste aandachtspunten:**

- Transport records moeten een `transport_type` hebben om opgeslagen te worden
- Datum matching is cruciaal: transport datums moeten exact overeenkomen met accommodatie datums
- `calculateLogistics()` moet worden getriggerd voordat de reis wordt aangemaakt
- Trein transport genereert 3 records, maar alleen als `trainDepartureTime` is ingevuld

**Meest waarschijnlijke oorzaak van ontbrekende transport-activiteiten:**

- Datum mismatch tussen transport records en accommodatie datums
- Transport records worden niet aangemaakt omdat `transport_type` ontbreekt of leeg is
- `calculateLogistics()` wordt niet getriggerd voordat de gebruiker de reis aanmaakt
