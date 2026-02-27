# Analyse: Database Schema voor Reis Tijdlijn & Trein Generator

## Samenvatting

Deze analyse onderzoekt of het huidige datamodel de "Trein Generator" functionaliteit ondersteunt, waarbij één treinrit automatisch 3 transport records genereert (Transfer Bus → Trein → Transfer Bus).

**Conclusie:** ✅ **Het huidige model ondersteunt dit volledig zonder database wijzigingen.**

---

## 1. Database Schema Overzicht

### `trip_transport` Tabel

**SQL Schema:**

```sql
CREATE TABLE IF NOT EXISTS public.trip_transport (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trip_id UUID REFERENCES public.trips(id) ON DELETE CASCADE NOT NULL,
    route_name TEXT NOT NULL,              -- e.g., "Luchthaven aankomst > Hotel stad 1"
    transport_type TEXT NOT NULL,          -- e.g., "Bus", "Trein"
    transport_date DATE NOT NULL,
    transport_time TIME NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);
```

**TypeScript Interface:**

```typescript
export interface TripTransport {
  id: string;
  trip_id: string;
  route_name: string; // Vrije tekst, geen structuur
  transport_type: string; // Vrije tekst, GEEN ENUM
  transport_date: string;
  transport_time: string;
  created_at: string;
  updated_at: string;
}
```

**Belangrijke bevindingen:**

- ✅ `transport_type` is **vrije tekst** (GEEN ENUM constraint)
- ✅ `route_name` is **vrije tekst** (geen structuur vereist)
- ✅ Geen aparte kolommen voor start/eind locaties
- ✅ Geen foreign keys naar accommodaties of stations
- ✅ Elke transport record is **onafhankelijk** en kan individueel worden aangemaakt

---

### `trip_accommodations` Tabel

**SQL Schema:**

```sql
CREATE TABLE IF NOT EXISTS public.trip_accommodations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trip_id UUID REFERENCES public.trips(id) ON DELETE CASCADE NOT NULL,
    city TEXT NOT NULL,
    hotel_name TEXT NOT NULL,
    check_in_date DATE NOT NULL,          -- Harde datum
    check_out_date DATE NOT NULL,         -- Harde datum
    check_in_time TIME,                    -- Optioneel
    check_out_time TIME,                   -- Optioneel
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);
```

**TypeScript Interface:**

```typescript
export interface TripAccommodation {
  id: string;
  trip_id: string;
  city: string;
  hotel_name: string;
  check_in_date: string; // Harde datum
  check_out_date: string; // Harde datum
  check_in_time?: string; // Optioneel
  check_out_time?: string; // Optioneel
  created_at: string;
  updated_at: string;
}
```

**Belangrijke bevindingen:**

- ✅ Accommodaties hebben **harde datums** (`check_in_date`, `check_out_date`)
- ✅ Accommodaties hebben **geen directe koppeling** naar transport records
- ✅ Accommodaties kunnen worden gebruikt om logische koppelingen te maken via `route_name` tekst matching

---

### `trip_flights` Tabel

**SQL Schema:**

```sql
CREATE TABLE IF NOT EXISTS public.trip_flights (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trip_id UUID REFERENCES public.trips(id) ON DELETE CASCADE NOT NULL,
    flight_type TEXT NOT NULL,             -- 'heen' or 'terug'
    connection_type TEXT DEFAULT 'direct',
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

**TypeScript Interface:**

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

**Belangrijke bevindingen:**

- ✅ Vluchten hebben specifieke luchthavens (`departure_airport`, `arrival_airport`)
- ✅ Vluchten hebben tijden (`departure_time`, `arrival_time`)
- ✅ Geen directe koppeling naar transport, maar kan logisch worden gebruikt

---

## 2. Huidige Save Logica

### Create Trip Flow (`app/dashboard/organisator/reizen/nieuw/page.tsx`)

**Huidige implementatie:**

```typescript
// Create transport
for (const transport of formData.transport) {
  if (transport.transport_type) {
    await tripService.createTransport(newTrip.id, {
      route_name: transport.route_name,
      transport_type: transport.transport_type,
      transport_date: transport.transport_date,
      transport_time: transport.transport_time,
    });
  }
}
```

**Belangrijke bevindingen:**

- ✅ **Geen beperkingen** op het aantal transport records per trip
- ✅ **Geen validatie** op unieke `route_name` of `transport_type`
- ✅ **Geen transaction logica** die meerdere inserts tegelijk blokkeert
- ✅ Elke `createTransport` call is **onafhankelijk** en kan meerdere keren worden aangeroepen

---

### Database Service Method (`lib/database.ts`)

**Implementatie:**

```typescript
async createTransport(tripId: string, transportData: Omit<TripTransport, 'id' | 'trip_id' | 'created_at' | 'updated_at'>) {
  const { data, error } = await supabase
    .from('trip_transport')
    .insert({
      trip_id: tripId,
      ...transportData,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    })
    .select()
    .single()

  if (error) {
    throw new Error(`Database error: ${error.message}`)
  }
  return data as TripTransport
}
```

**Belangrijke bevindingen:**

- ✅ **Geen constraints** die meerdere inserts tegelijk blokkeren
- ✅ **Geen unieke constraints** op combinaties van velden
- ✅ Elke insert is **atomair** en onafhankelijk

---

## 3. Ondersteuning voor "Trein Generator"

### Scenario: Stad A → Stad B (Trein)

**Gewenste output (3 records):**

1. **Transfer Bus (Hotel A → Station A)**
   - `route_name`: "Hotel Stad A > Station Stad A"
   - `transport_type`: "Bus"
   - `transport_date`: [check_out_date van Hotel A]
   - `transport_time`: [check_out_time + buffer]

2. **Treinrit (Station A → Station B)**
   - `route_name`: "Station Stad A > Station Stad B"
   - `transport_type`: "Trein"
   - `transport_date`: [check_out_date van Hotel A]
   - `transport_time`: [vertrektijd trein]

3. **Transfer Bus (Station B → Hotel B)**
   - `route_name`: "Station Stad B > Hotel Stad B"
   - `transport_type`: "Bus"
   - `transport_date`: [check_in_date van Hotel B]
   - `transport_time`: [aankomsttijd trein + buffer]

### Analyse: Is dit mogelijk?

**✅ JA - Volledig ondersteund:**

1. **Meerdere records per trip:**
   - ✅ Geen database constraint die dit blokkeert
   - ✅ Huidige save logica gebruikt al een loop voor meerdere records

2. **Verschillende transport types:**
   - ✅ `transport_type` is vrije tekst, geen ENUM
   - ✅ Kan "Bus", "Trein", "Transfer Bus", etc. bevatten

3. **Route naming:**
   - ✅ `route_name` is vrije tekst
   - ✅ Kan elke beschrijvende tekst bevatten
   - ✅ Geen validatie op format

4. **Datum en tijd berekening:**
   - ✅ `transport_date` en `transport_time` zijn beschikbaar
   - ✅ Kunnen worden berekend op basis van accommodatie datums/tijden
   - ✅ Geen constraints die logische koppelingen blokkeren

5. **Chronologische volgorde:**
   - ✅ Records worden opgeslagen in volgorde van aanmaak
   - ✅ Frontend kan sorteren op `transport_date` + `transport_time` voor tijdlijn weergave

---

## 4. Mogelijke Uitbreidingen (Optioneel)

### Huidige Beperkingen (Niet blokkerend, maar wel handig)

1. **Geen expliciete koppeling tussen transport records:**
   - Huidige situatie: Transport records zijn onafhankelijk
   - Impact: Logische koppeling moet via `route_name` tekst matching
   - Oplossing: Optioneel `parent_transport_id` of `transport_group_id` kolom toevoegen

2. **Geen station/locatie referenties:**
   - Huidige situatie: Stations zitten in `route_name` als tekst
   - Impact: Geen validatie of lookup mogelijk
   - Oplossing: Optioneel `departure_location` en `arrival_location` kolommen toevoegen

3. **Geen duur/tijdsduur:**
   - Huidige situatie: Alleen start tijd (`transport_time`)
   - Impact: Eindtijd moet worden berekend of afgeleid
   - Oplossing: Optioneel `duration_minutes` of `arrival_time` kolom toevoegen

### Aanbevolen Uitbreidingen (Niet vereist voor MVP)

**Optionele kolommen voor `trip_transport`:**

```sql
ALTER TABLE public.trip_transport
ADD COLUMN IF NOT EXISTS parent_transport_id UUID REFERENCES public.trip_transport(id),
ADD COLUMN IF NOT EXISTS departure_location TEXT,
ADD COLUMN IF NOT EXISTS arrival_location TEXT,
ADD COLUMN IF NOT EXISTS duration_minutes INTEGER,
ADD COLUMN IF NOT EXISTS arrival_time TIME;
```

**Voordelen:**

- Expliciete koppeling tussen gerelateerde transport records
- Betere validatie en data integriteit
- Makkelijker query's voor tijdlijn weergave

**Nadelen:**

- Database migratie vereist
- Backward compatibility issues
- Complexere save logica

**Conclusie:** Voor MVP is dit **niet nodig**. Het huidige model is voldoende.

---

## 5. Implementatie Voorbeeld

### Trein Generator Logica (Conceptueel)

```typescript
async function generateTrainTransport(
  tripId: string,
  fromAccommodation: TripAccommodation,
  toAccommodation: TripAccommodation,
  trainDepartureTime: string,
  trainArrivalTime: string,
  trainDate: string,
) {
  // 1. Transfer Bus: Hotel A → Station A
  await tripService.createTransport(tripId, {
    route_name: `${fromAccommodation.hotel_name} > Station ${fromAccommodation.city}`,
    transport_type: 'Bus',
    transport_date: fromAccommodation.check_out_date,
    transport_time: calculateTransferTime(fromAccommodation.check_out_time, -30), // 30 min voor trein
  });

  // 2. Treinrit: Station A → Station B
  await tripService.createTransport(tripId, {
    route_name: `Station ${fromAccommodation.city} > Station ${toAccommodation.city}`,
    transport_type: 'Trein',
    transport_date: trainDate,
    transport_time: trainDepartureTime,
  });

  // 3. Transfer Bus: Station B → Hotel B
  await tripService.createTransport(tripId, {
    route_name: `Station ${toAccommodation.city} > ${toAccommodation.hotel_name}`,
    transport_type: 'Bus',
    transport_date: toAccommodation.check_in_date,
    transport_time: calculateTransferTime(trainArrivalTime, 15), // 15 min na aankomst
  });
}
```

**Dit werkt perfect met het huidige model!**

---

## 6. Conclusie

### ✅ Huidige Model Ondersteunt Trein Generator

**Wat werkt:**

- ✅ Meerdere transport records per trip
- ✅ Vrije tekst voor `transport_type` (geen ENUM)
- ✅ Vrije tekst voor `route_name` (geen structuur vereist)
- ✅ Geen database constraints die meerdere inserts blokkeren
- ✅ Save logica ondersteunt al loops voor meerdere records
- ✅ Accommodaties hebben harde datums die kunnen worden gebruikt voor berekeningen

**Wat ontbreekt (maar niet blokkerend):**

- ⚠️ Geen expliciete koppeling tussen gerelateerde transport records
- ⚠️ Geen aparte kolommen voor stations/locaties
- ⚠️ Geen duur/arrival_time kolommen

**Aanbeveling:**

- ✅ **Start met huidige model** - Het is voldoende voor MVP
- ✅ **Implementeer Trein Generator** met huidige kolommen
- ⚠️ **Overweeg uitbreidingen later** als er behoefte is aan betere data integriteit

---

## 7. Code Locaties

### Relevante Bestanden:

- **Database Schema:** `extend-trips-schema.sql` (regel 34-43)
- **TypeScript Types:** `lib/types.ts` (regel 369-378)
- **Database Service:** `lib/database.ts` (regel 5089-5108)
- **Create Trip Flow:** `app/dashboard/organisator/reizen/nieuw/page.tsx` (regel 393-403)

### Database Migraties:

- **Originele schema:** `extend-trips-schema.sql`
- **Check-in/out times:** `add-check-in-out-time.sql`

---

## 8. Volgende Stappen

1. ✅ **Database wijzigingen:** Niet nodig
2. ✅ **TypeScript types:** Al aanwezig
3. ✅ **Save logica:** Al ondersteund
4. 🔨 **Implementeer Trein Generator functie** in frontend
5. 🔨 **Update Create Trip flow** om Trein Generator te gebruiken
6. 🔨 **Test met meerdere transport records** per trip
