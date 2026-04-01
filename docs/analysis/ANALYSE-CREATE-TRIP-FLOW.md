# Analyse: Create Trip Flow (Nieuwe Reis Wizard)

## Samenvatting

Deze analyse beschrijft de technische structuur van de "Nieuwe Reis" wizard en identificeert mogelijkheden voor UX-optimalisatie, specifiek het automatisch gebruiken van vluchttijden in latere stappen.

---

## 1. Bestandsstructuur

### Hoofd-container

**Bestand:** `app/dashboard/organisator/reizen/nieuw/page.tsx`

Dit is het **enige bestand** dat de volledige wizard bevat. Alle stappen zijn inline geïmplementeerd in één component (`NieuweReisPage`), niet als losse componenten.

### Stappen-componenten

**Geen losse componenten.** Alle stappen zijn conditioneel gerenderd binnen dezelfde component:

```tsx
{currentStep === 1 && (/* Step 1: Basic Trip Info */)}
{currentStep === 2 && (/* Step 2: Outbound Flight */)}
{currentStep === 3 && (/* Step 3: Return Flight */)}
{currentStep === 4 && (/* Step 4: Cities and Hotels */)}
{currentStep === 5 && (/* Step 5: Transport */)}
```

**Conclusie:** De wizard is een **monolithische component** zonder component-splitsing.

---

## 2. State Management

### Data Structuur

De wizard gebruikt **één grote `useState`** met het type `TripCreationData`:

```tsx
interface TripCreationData {
  // Step 1: Basic trip info
  reisnaam: string;
  startdatum: string;
  einddatum: string;
  begeleider_id: string;
  aantal_steden: number;

  // Step 2: Cities and hotels (LET OP: dit is eigenlijk Step 4!)
  cities: Array<{
    city: string;
    hotel_name: string;
    check_in_date: string;
    check_out_date: string;
    check_in_time: string; // ⚠️ Moet handmatig worden ingevuld
    check_out_time: string; // ⚠️ Moet handmatig worden ingevuld
  }>;

  // Step 3: Outbound flight (eigenlijk Step 2)
  heenvlucht: {
    flight_type: string;
    flight_number: string;
    departure_airport: string;
    airline: string;
    departure_time: string; // ✅ Beschikbaar in Step 2
    arrival_airport: string;
    arrival_time: string; // ✅ Beschikbaar in Step 2
    flight_date: string;
  };

  // Step 4: Return flight (eigenlijk Step 3)
  terugvlucht: {
    flight_type: string;
    flight_number: string;
    departure_airport: string;
    airline: string;
    departure_time: string; // ✅ Beschikbaar in Step 3
    arrival_airport: string;
    arrival_time: string; // ✅ Beschikbaar in Step 3
    flight_date: string;
  };

  // Step 5: Transport
  transport: Array<{
    route_name: string;
    transport_type: string;
    transport_date: string;
    transport_time: string;
  }>;
}
```

### State Initialisatie

```tsx
const [formData, setFormData] = useState<TripCreationData>({
  reisnaam: '',
  startdatum: '',
  einddatum: '',
  begeleider_id: '',
  aantal_steden: 2,
  cities: [
    {
      city: '',
      hotel_name: '',
      check_in_date: '',
      check_out_date: '',
      check_in_time: '',
      check_out_time: '',
    },
    {
      city: '',
      hotel_name: '',
      check_in_date: '',
      check_out_date: '',
      check_in_time: '',
      check_out_time: '',
    },
  ],
  heenvlucht: {
    flight_type: '',
    flight_number: '',
    departure_airport: '',
    airline: '',
    departure_time: '',
    arrival_airport: '',
    arrival_time: '',
    flight_date: '',
  },
  terugvlucht: {
    flight_type: '',
    flight_number: '',
    departure_airport: '',
    airline: '',
    departure_time: '',
    arrival_airport: '',
    arrival_time: '',
    flight_date: '',
  },
  transport: [
    {
      route_name: 'Luchthaven aankomst > Hotel stad 1',
      transport_type: '',
      transport_date: '',
      transport_time: '',
    },
    {
      route_name: 'Hotel stad 1 > Hotel stad 2',
      transport_type: '',
      transport_date: '',
      transport_time: '',
    },
    {
      route_name: 'Hotel stad 2 > Luchthaven vertrek',
      transport_type: '',
      transport_date: '',
      transport_time: '',
    },
  ],
});
```

**Conclusie:**

- ✅ Alle data zit in één object (`formData`)
- ✅ `heenvlucht` en `terugvlucht` bevatten `arrival_time` en `departure_time`
- ✅ `cities` bevat `check_in_time` en `check_out_time`
- ⚠️ **Er is GEEN automatische koppeling tussen vluchttijden en hotel tijden**

---

## 3. Data Flow

### State Updates

Data wordt bijgewerkt via specifieke handlers:

```tsx
// Voor basisvelden
const handleInputChange = (field: string, value: any) => {
  setFormData((prev) => ({
    ...prev,
    [field]: value,
  }));
};

// Voor steden/hotels
const handleCityChange = (index: number, field: string, value: string) => {
  setFormData((prev) => ({
    ...prev,
    cities: prev.cities.map((city, i) => (i === index ? { ...city, [field]: value } : city)),
  }));
};

// Voor vluchten
const handleFlightChange = (type: 'heen' | 'terug', field: string, value: string) => {
  setFormData((prev) => ({
    ...prev,
    [type === 'heen' ? 'heenvlucht' : 'terugvlucht']: {
      ...prev[type === 'heen' ? 'heenvlucht' : 'terugvlucht'],
      [field]: value,
    },
  }));
};
```

### Data Doorgeven aan Stappen

**Geen props.** Alle stappen hebben directe toegang tot `formData` via closure, omdat ze allemaal in dezelfde component zitten.

**Voorbeeld (Step 4 - Cities and Hotels):**

```tsx
{
  currentStep === 4 && (
    <div className="space-y-8">
      {formData.cities.slice(0, formData.aantal_steden).map((city, index) => (
        <div key={index} className="rounded-lg border border-gray-200 p-6">
          {/* ... */}
          <input
            type="time"
            value={city.check_in_time}
            onChange={(e) => handleCityChange(index, 'check_in_time', e.target.value)}
            className="w-full border-b-2 border-yellow-400 px-3 py-2 focus:border-yellow-500 focus:outline-none"
          />
          {/* ... */}
        </div>
      ))}
    </div>
  );
}
```

**Conclusie:**

- ✅ Data is direct beschikbaar in alle stappen
- ⚠️ Er is **geen automatische logica** die vluchttijden gebruikt als defaults voor hotel tijden

---

## 4. Huidige Logica

### Automatische Data Kopiëren

**❌ GEEN.** Er is momenteel geen logica die data van de ene stap naar de andere kopieert.

### Welke Data Zou Logisch Zijn?

1. **Stap 4 (Hotels) - Check-in tijd voor eerste stad:**
   - Zou kunnen worden afgeleid van `heenvlucht.arrival_time` (aankomsttijd op bestemming)
   - Plus eventueel buffer tijd (bijv. +2 uur voor transfer naar hotel)

2. **Stap 4 (Hotels) - Check-out tijd voor laatste stad:**
   - Zou kunnen worden afgeleid van `terugvlucht.departure_time` (vertrektijd vanaf luchthaven)
   - Minus eventueel buffer tijd (bijv. -3 uur voor transfer naar luchthaven)

3. **Stap 5 (Transport) - Transport tijd "Luchthaven aankomst > Hotel stad 1":**
   - Zou kunnen worden afgeleid van `heenvlucht.arrival_time`

4. **Stap 5 (Transport) - Transport tijd "Hotel stad 2 > Luchthaven vertrek":**
   - Zou kunnen worden afgeleid van `terugvlucht.departure_time`

### Huidige Flow Probleem

**Stapvolgorde:**

1. Stap 1: Reisgegevens
2. Stap 2: Heenvlucht (met `arrival_time`)
3. Stap 3: Terugvlucht (met `departure_time`)
4. Stap 4: Steden en hotels (moet `check_in_time` en `check_out_time` handmatig invullen)
5. Stap 5: Transport

**Probleem:** Gebruiker moet in Stap 4 terugdenken aan de tijden uit Stap 2 en 3.

---

## 5. Render Methode (Hoofdcomponent)

### Step Navigation

```tsx
const [currentStep, setCurrentStep] = useState(1);

const nextStep = () => {
  if (currentStep < 5) {
    setCurrentStep(currentStep + 1);
  }
};

const prevStep = () => {
  if (currentStep > 1) {
    setCurrentStep(currentStep - 1);
  }
};
```

### Conditionele Rendering

```tsx
return (
  <div className="min-h-screen bg-gray-50">
    <OrganisatorHeader currentPage="reizen" />

    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <PageTitle
        title="Nieuwe reis aanmaken"
        subtitle={`Stap ${currentStep} van 5 - ${
          currentStep === 1
            ? 'Reisgegevens'
            : currentStep === 2
              ? 'Heenvlucht'
              : currentStep === 3
                ? 'Terugvlucht'
                : currentStep === 4
                  ? 'Steden en hotels'
                  : 'Transport'
        }`}
      />

      <div className="rounded-lg bg-white p-8 shadow">
        {/* Step 1: Basic Trip Info */}
        {currentStep === 1 && (
          <div className="space-y-6">
            {/* Form fields voor reisnaam, startdatum, einddatum, etc. */}
          </div>
        )}

        {/* Step 2: Outbound Flight */}
        {currentStep === 2 && <div className="space-y-6">{/* Form fields voor heenvlucht */}</div>}

        {/* Step 3: Return Flight */}
        {currentStep === 3 && <div className="space-y-6">{/* Form fields voor terugvlucht */}</div>}

        {/* Step 4: Cities and Hotels */}
        {currentStep === 4 && (
          <div className="space-y-8">
            {formData.cities.slice(0, formData.aantal_steden).map((city, index) => (
              <div key={index}>
                {/* Form fields voor stad, hotel, check-in/out dates en times */}
              </div>
            ))}
          </div>
        )}

        {/* Step 5: Transport */}
        {currentStep === 5 && (
          <div className="space-y-8">
            {formData.transport.map((transport, index) => (
              <div key={index}>{/* Form fields voor transport */}</div>
            ))}
          </div>
        )}

        {/* Navigation Buttons */}
        <div className="mt-8 flex justify-between">
          {currentStep > 1 && <button onClick={prevStep}>Vorige</button>}
          {currentStep < 5 ? (
            <button onClick={nextStep}>Verder</button>
          ) : (
            <button onClick={handleSubmit}>Aanmaken</button>
          )}
        </div>
      </div>
    </div>
  </div>
);
```

---

## 6. Aanbevelingen voor UX Optimalisatie

### Optie 1: Auto-fill bij Step Navigation

Wanneer gebruiker van Step 3 naar Step 4 gaat, automatisch:

- `cities[0].check_in_time` = `heenvlucht.arrival_time` + 2 uur buffer
- `cities[last].check_out_time` = `terugvlucht.departure_time` - 3 uur buffer

**Implementatie:**

```tsx
const nextStep = () => {
  if (currentStep < 5) {
    // Auto-fill logic wanneer we naar Step 4 gaan
    if (currentStep === 3) {
      setFormData((prev) => {
        const updated = { ...prev };

        // Eerste stad: check-in tijd = heenvlucht aankomst + 2 uur
        if (updated.heenvlucht.arrival_time && updated.cities.length > 0) {
          const arrivalTime = new Date(`2000-01-01T${updated.heenvlucht.arrival_time}`);
          arrivalTime.setHours(arrivalTime.getHours() + 2);
          updated.cities[0].check_in_time = arrivalTime.toTimeString().slice(0, 5);
        }

        // Laatste stad: check-out tijd = terugvlucht vertrek - 3 uur
        if (updated.terugvlucht.departure_time && updated.cities.length > 0) {
          const lastIndex = updated.cities.length - 1;
          const departureTime = new Date(`2000-01-01T${updated.terugvlucht.departure_time}`);
          departureTime.setHours(departureTime.getHours() - 3);
          updated.cities[lastIndex].check_out_time = departureTime.toTimeString().slice(0, 5);
        }

        return updated;
      });
    }

    setCurrentStep(currentStep + 1);
  }
};
```

### Optie 2: Read-only Display + Edit Button

Toon vluchttijden als suggestie in Step 4, met mogelijkheid om te bewerken:

```tsx
{
  currentStep === 4 && (
    <div className="space-y-8">
      {formData.cities.map((city, index) => (
        <div key={index}>
          {/* Check-in tijd met suggestie */}
          <div>
            <label>Check-in tijd</label>
            {index === 0 && formData.heenvlucht.arrival_time && (
              <div className="mb-1 text-sm text-gray-500">
                Suggestie: {formData.heenvlucht.arrival_time} (aankomst vlucht) + 2 uur
              </div>
            )}
            <input
              type="time"
              value={city.check_in_time || (index === 0 ? calculateCheckInTime() : '')}
              onChange={(e) => handleCityChange(index, 'check_in_time', e.target.value)}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
```

### Optie 3: useEffect Hook

Automatisch bijwerken wanneer vluchttijden veranderen:

```tsx
useEffect(() => {
  if (formData.heenvlucht.arrival_time && formData.cities[0] && !formData.cities[0].check_in_time) {
    // Auto-fill eerste stad check-in tijd
    const arrivalTime = new Date(`2000-01-01T${formData.heenvlucht.arrival_time}`);
    arrivalTime.setHours(arrivalTime.getHours() + 2);
    handleCityChange(0, 'check_in_time', arrivalTime.toTimeString().slice(0, 5));
  }
}, [formData.heenvlucht.arrival_time]);
```

---

## 7. Conclusie

### Huidige Situatie

- ✅ Alle data zit in één state object (`formData`)
- ✅ Data is direct beschikbaar in alle stappen
- ❌ **GEEN automatische koppeling** tussen vluchttijden en hotel tijden
- ❌ Gebruiker moet handmatig tijden invullen in Step 4, terwijl deze logisch kunnen worden afgeleid

### Aanbevolen Aanpak

1. **Implementeer auto-fill logica** in `nextStep()` wanneer gebruiker van Step 3 naar Step 4 gaat
2. **Toon suggesties** in Step 4 met mogelijkheid om te bewerken
3. **Gebruik buffer tijden** (bijv. +2 uur voor check-in, -3 uur voor check-out)
4. **Maak tijden bewerkbaar** zodat gebruiker ze kan aanpassen indien nodig

### Code Locaties

- **Hoofdcomponent:** `app/dashboard/organisator/reizen/nieuw/page.tsx`
- **State definitie:** Regel 73-108
- **Step navigation:** Regel 281-291
- **Step 4 render:** Regel 829-914
- **Handlers:** Regel 146-200
