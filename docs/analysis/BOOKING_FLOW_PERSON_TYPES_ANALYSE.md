# Booking Flow - Person Types Analyse

## 1. Database Schema & Types

### 1.1 `organization_booking_settings` Tabel

**Locatie:** `migrations/create-booking-module-tables.sql` (regel 19-43)

```sql
CREATE TABLE IF NOT EXISTS organization_booking_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organisatie_id UUID NOT NULL UNIQUE REFERENCES organisaties(id) ON DELETE CASCADE,
    ...
    persons_config JSONB,  -- Default person types configuratie
    ...
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);
```

**Belangrijk:** `persons_config` is een JSONB kolom zonder database-level validatie.

### 1.2 `trip_booking_settings` Tabel

**Locatie:** `migrations/create-booking-module-tables.sql` (regel 45-67)

```sql
CREATE TABLE IF NOT EXISTS trip_booking_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trip_id UUID NOT NULL UNIQUE REFERENCES trips(id) ON DELETE CASCADE,
    use_organisation_branding BOOLEAN DEFAULT true,
    persons_config_override JSONB,  -- Trip-specifieke override van persons_config
    ...
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);
```

**Belangrijk:** `persons_config_override` kan de organisatie-default overschrijven.

### 1.3 `booking_pilgrims` Tabel

**Locatie:** `migrations/create-booking-module-tables.sql` (regel 90-106)

```sql
CREATE TABLE IF NOT EXISTS booking_pilgrims (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    pilgrim_id UUID REFERENCES pilgrims(id) ON DELETE SET NULL,
    type TEXT NOT NULL CHECK (type IN ('main', 'additional')),
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    birthdate DATE,
    gender TEXT,
    email TEXT,
    phone TEXT,
    preferred_roomtype TEXT,
    address TEXT,           -- Toegevoegd in migratie 20250225_add_address_fields_to_booking_pilgrims.sql
    postal_code TEXT,        -- Toegevoegd in migratie 20250225_add_address_fields_to_booking_pilgrims.sql
    city TEXT,               -- Toegevoegd in migratie 20250225_add_address_fields_to_booking_pilgrims.sql
    country TEXT,             -- Toegevoegd in migratie 20250225_add_address_fields_to_booking_pilgrims.sql
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);
```

**Belangrijk:**

- `type` is hardcoded als `'main'` of `'additional'` (geen link naar person type config)
- Er is **geen kolom** die het person type (Volwassene/Kind/Baby) opslaat
- Person type wordt momenteel **afgeleid** uit `birthdate` in de frontend

### 1.4 Persons Config Structuur (JSONB)

**Gevonden in:** `app/(public)/book/[orgSlug]/[tripSlug]/PersonsSection.tsx` (regel 16-49)

```typescript
// Voorbeeld structuur (gebaseerd op code):
interface PersonType {
  name: string; // Bijv. "Volwassenen", "Kinderen", "Baby's"
  description?: string; // Bijv. "Vanaf 12 jaar", "2 t/m 11 jaar"
  active?: boolean; // Default: true (filtered out if false)
  sortOrder?: number; // Of "order" (fallback)
  order?: number; // Alternatieve naam voor sortOrder
}

// Voorbeeld JSONB waarde:
[
  {
    name: 'Volwassenen',
    description: 'Vanaf 12 jaar',
    active: true,
    sortOrder: 1,
  },
  {
    name: 'Kinderen',
    description: '2 t/m 11 jaar',
    active: true,
    sortOrder: 2,
  },
  {
    name: "Baby's",
    description: '0 t/m 1 jaar',
    active: true,
    sortOrder: 3,
  },
];
```

**Opmerking:** Er zijn **geen** `min_age` of `max_age` velden in de huidige structuur. Alleen `description` bevat leeftijdsinformatie als tekst.

---

## 2. Frontend Data Fetching (De Bron)

### 2.1 Server Component: `app/(public)/book/[orgSlug]/[tripSlug]/page.tsx`

**Organisatie Settings Ophalen (regel 115):**

```typescript
const { data: orgSettings } = await supabase
  .from('organization_booking_settings')
  .select(
    'branding_background_color, branding_header_background_color, branding_logo_url, branding_secondary_color, branding_header_image_url, branding_text_color, branding_button_color, modal_config, longinfo_default, faq_default, persons_config, deposit_enabled_default, deposit_percentage_default, roomtypes_config, default_room_config, extras_config, payment_providers_default',
  )
  .eq('organisatie_id', organisation.id)
  .maybeSingle();
```

**Trip Settings Ophalen (regel 146-150):**

```typescript
const { data: tripSettings } = await supabase
  .from('trip_booking_settings')
  .select(
    'modal_config_override, longinfo_override, faq, persons_config_override, deposit_enabled, deposit_percentage, roomtypes_config_override, extras_config_override, payment_providers, enable_booking_url, trip_is_bookable',
  )
  .eq('trip_id', trip.id)
  .maybeSingle();
```

**Merge Logica (regel 165-166):**

```typescript
// Merge personsConfig: trip override OR org default
const personsConfig = tripSettings?.persons_config_override || orgSettings?.persons_config || null;
```

**TypeScript Interface (afgeleid uit code):**

```typescript
// personsConfig kan zijn:
// - null (geen config)
// - string (JSON string die geparsed moet worden)
// - Array<PersonType> (direct array)

// PersonType interface (afgeleid):
interface PersonType {
  name: string; // Verplicht: "Volwassenen", "Kinderen", etc.
  description?: string; // Optioneel: "Vanaf 12 jaar"
  active?: boolean; // Default: true
  sortOrder?: number; // Of "order"
  order?: number; // Fallback voor sortOrder
}
```

---

## 3. Frontend State & Submit Logica (De Selectie)

### 3.1 State Initialisatie: `app/(public)/book/[orgSlug]/[tripSlug]/TabNavigation.tsx`

**State Declaratie (regel 94):**

```typescript
const [travelers, setTravelers] = useState<Record<string, number>>({});
```

**Type:** `Record<string, number>` - Object met person type naam als key en aantal als value.

**Voorbeeld:**

```typescript
{
  "Volwassenen": 2,
  "Kinderen": 1,
  "Baby's": 0
}
```

**Initialisatie Logica (regel 188-224):**

```typescript
useEffect(() => {
  if (!personsConfig) {
    // Fallback: hardcoded defaults
    const defaultPersons = ['Volwassenen', 'Kinderen', "Baby's"];
    const initial: Record<string, number> = {};
    defaultPersons.forEach((name) => {
      initial[name] = 0;
    });
    setTravelers(initial);
    return;
  }

  let parsed: any = personsConfig;
  if (typeof personsConfig === 'string') {
    try {
      parsed = JSON.parse(personsConfig);
    } catch (e) {
      return;
    }
  }

  if (Array.isArray(parsed)) {
    const filtered = parsed
      .filter((person: any) => person.active !== false)
      .sort((a: any, b: any) => {
        const orderA = a.sortOrder ?? a.order ?? 999;
        const orderB = b.sortOrder ?? b.order ?? 999;
        return orderA - orderB;
      });

    const initial: Record<string, number> = {};
    filtered.forEach((person: any) => {
      initial[person.name] = 0; // Key = person.name (bijv. "Volwassenen")
    });
    setTravelers(initial);
  }
}, [personsConfig]);
```

**Belangrijk:** De state gebruikt de `name` property als key, niet een ID of code.

### 3.2 Submit Logica: `handleBooking` Functie

**Locatie:** `app/(public)/book/[orgSlug]/[tripSlug]/TabNavigation.tsx` (regel 380-500)

**Relevante Code Snippets:**

```typescript
const handleBooking = async () => {
  // ... validatie ...

  // Calculate total travelers (excluding babies)
  const totalTravelersCount = getTotalTravelers(); // Helper functie die travelers optelt

  // Prepare main booker data
  const mainBooker = {
    aanhef,
    voornaam,
    achternaam,
    adres,
    postcode,
    plaats,
    land,
    geboortedatum,
    telefoon,
    emailadres,
    gender: aanhef === 'heer' ? 'man' : aanhef === 'mevrouw' ? 'vrouw' : null,
  };

  // Prepare booking data
  const bookingData = {
    trip_id: tripId,
    organisation_id: organisationId,
    main_booker: mainBooker,
    travelers, // <-- Wordt doorgestuurd naar API
    room_selection: roomSelection,
    extras_selection: extrasSelection,
    calculated_amounts: {
      total_amount: total,
      rooms_amount: roomsTotal,
      extras_amount: extrasTotal,
      deposit_amount: depositAmount,
    },
    payment_method: paymentRegulation,
    payment_provider: paymentProvider,
    pilgrims_count: totalTravelersCount,
  };

  // API call naar /api/booking/create
  const response = await fetch('/api/booking/create', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(bookingData),
  });
};
```

**Belangrijk:**

- `travelers` object wordt **direct** doorgestuurd naar de API
- Er is **geen mapping** van person type naam naar ID of code
- De API gebruikt `travelers` alleen om `pilgrims_count` te berekenen (exclusief babies)

### 3.3 API Route: `app/api/booking/create/route.ts`

**Travelers Verwerking (regel 93-104):**

```typescript
// Calculate pilgrims_count if not provided
const calculatedPilgrimsCount =
  pilgrims_count ||
  (() => {
    // Sum all travelers except babies
    const total = Object.entries(travelers || {}).reduce(
      (sum: number, [name, count]: [string, any]) => {
        // Exclude babies from count
        if (name.toLowerCase().includes('baby') || name.toLowerCase().includes("baby's")) {
          return sum;
        }
        return sum + (typeof count === 'number' ? count : 0);
      },
      0,
    );
    return total;
  })();
```

**Belangrijk:**

- Hardcoded logica: "baby" in de naam = uitsluiten
- Geen gebruik van person type config om te bepalen wie meetelt
- `travelers` wordt **niet** opgeslagen in de database

**RPC Call (regel 338-352):**

```typescript
const { data: bookingResult, error: rpcError } = await supabaseAdmin.rpc(
  'rpc_create_booking_with_pilgrims',
  {
    p_organisation_id: organisation_id,
    p_trip_id: trip_id,
    p_trip_reiscode: trip.reiscode || '',
    p_main_booker: transformedMainBooker, // Alleen hoofdboeker data
    p_room_selection: roomSelectionWithPrice,
    p_pilgrims_count: calculatedPilgrimsCount, // Totaal aantal (exclusief babies)
    p_payment_method: normalizedPaymentMethod,
    p_calculated_amounts: calculated_amounts,
    p_extras_selection: extrasSelectionWithPrice || null,
    p_payment_provider: payment_provider || null,
  },
);
```

**Belangrijk:**

- `travelers` wordt **niet** doorgegeven aan de RPC functie
- Alleen `p_pilgrims_count` (totaal aantal) wordt gebruikt
- De RPC functie maakt `booking_pilgrims` records aan zonder person type informatie

---

## 4. Huidige RPC Definitie

### 4.1 `rpc_create_booking_with_pilgrims`

**Locatie:** `migrations/20250225_rpc_create_booking_with_pilgrims_room_locking.sql`

**Functie Signature:**

```sql
CREATE OR REPLACE FUNCTION public.rpc_create_booking_with_pilgrims(
    p_organisation_id UUID,
    p_trip_id UUID,
    p_trip_reiscode TEXT,
    p_main_booker JSONB,              -- Hoofdboeker data (first_name, last_name, email, etc.)
    p_room_selection JSONB,           -- Array van geselecteerde kamers
    p_pilgrims_count INTEGER,          -- Totaal aantal pelgrims (exclusief babies)
    p_payment_method TEXT,
    p_calculated_amounts JSONB,
    p_extras_selection JSONB DEFAULT NULL
)
RETURNS TABLE (
    booking_id UUID,
    booking_number TEXT,
    created_at TIMESTAMPTZ,
    payment_status TEXT,
    booking_status TEXT,
    version INTEGER,
    rooms_amount NUMERIC,
    extras_amount NUMERIC,
    total_amount NUMERIC,
    deposit_amount NUMERIC
)
```

**p_main_booker Structuur (uit code):**

```typescript
{
  first_name: string;
  last_name: string;
  birthdate: string | null;
  gender: string;
  email: string;
  phone: string | null;
  address: string | null; // Toegevoegd in migratie
  postcode: string | null; // Toegevoegd in migratie
  city: string | null; // Toegevoegd in migratie
  country: string | null; // Toegevoegd in migratie
}
```

**Belangrijk:**

- **Geen** `person_type` of `person_type_name` veld in `p_main_booker`
- De RPC functie maakt alleen `booking_pilgrims` records aan met `type: 'main'` of `type: 'additional'`
- Person type (Volwassene/Kind) wordt **niet** opgeslagen

**Booking Pilgrims Aanmaak (regel 192-202):**

```sql
-- Add main booker
v_pilgrims_to_create := array_append(v_pilgrims_to_create, jsonb_build_object(
    'booking_id', v_booking_id,
    'type', 'main',
    'first_name', p_main_booker->>'first_name',
    'last_name', p_main_booker->>'last_name',
    'birthdate', NULLIF(p_main_booker->>'birthdate', 'null'),
    'gender', p_main_booker->>'gender',
    'email', p_main_booker->>'email',
    'phone', NULLIF(p_main_booker->>'phone', 'null'),
    'address', NULLIF(p_main_booker->>'address', 'null'),
    'postal_code', NULLIF(p_main_booker->>'postcode', 'null'),
    'city', NULLIF(p_main_booker->>'city', 'null'),
    'country', NULLIF(p_main_booker->>'country', 'null'),
    'preferred_roomtype', v_main_booker_room_type
));
```

**Additional Pilgrims Aanmaak (regel 214-226):**

```sql
-- Create N additional pilgrim records for this room
FOR v_i IN 1..v_persons_for_room LOOP
    v_pilgrims_to_create := array_append(v_pilgrims_to_create, jsonb_build_object(
        'booking_id', v_booking_id,
        'type', 'additional',
        'first_name', '',
        'last_name', '',
        'birthdate', NULL,
        'gender', NULL,
        'email', NULL,
        'phone', NULL,
        'address', NULL,
        'postal_code', NULL,
        'city', NULL,
        'country', NULL,
        'preferred_roomtype', v_room_item->>'room_type_label'
    ));
END LOOP;
```

**Belangrijk:**

- Additional pilgrims krijgen placeholder namen ("Mede-reiziger", "(Nog invullen)")
- **Geen** person type informatie wordt opgeslagen
- Person type wordt later **afgeleid** uit `birthdate` in de frontend

---

## 5. Huidige Problemen & Gaps

### 5.1 Person Type Opslag

**Probleem:**

- Person type (Volwassene/Kind/Baby) wordt **niet** opgeslagen in `booking_pilgrims`
- Wordt alleen afgeleid uit `birthdate` in de frontend (`CompleteProfileForm.tsx` regel 476-480)

**Impact:**

- Als `birthdate` ontbreekt, wordt standaard "Volwassene" aangenomen
- Geen garantie dat de person type configuratie consistent is tussen booking en complete-profile

### 5.2 Travelers Object

**Probleem:**

- `travelers` object wordt **niet** opgeslagen in de database
- Wordt alleen gebruikt om `pilgrims_count` te berekenen
- Verloren informatie: welke person types zijn geselecteerd en in welke aantallen

**Impact:**

- Kan niet achterhalen welke person types er geboekt zijn na het aanmaken van de boeking
- Betaaloverzicht moet person types afleiden uit geboortedatums

### 5.3 Hardcoded Logica

**Probleem:**

- "Baby" detectie is hardcoded: `name.toLowerCase().includes('baby')`
- Person type labels zijn hardcoded in meerdere plaatsen ("Volwassenen", "Kinderen", "Baby's")

**Impact:**

- Niet flexibel voor andere person types
- Moeilijk te onderhouden

---

## 6. Aanbevelingen voor Refactoring

### 6.1 Database Schema Wijzigingen

1. **Voeg `person_type_name` kolom toe aan `booking_pilgrims`:**

   ```sql
   ALTER TABLE booking_pilgrims
   ADD COLUMN person_type_name TEXT;
   ```

2. **Sla `travelers` op in `bookings` tabel (optioneel, voor historie):**
   ```sql
   ALTER TABLE bookings
   ADD COLUMN travelers_selection JSONB;
   ```

### 6.2 RPC Functie Wijzigingen

1. **Accepteer `travelers` object als parameter:**

   ```sql
   p_travelers JSONB  -- { "Volwassenen": 2, "Kinderen": 1 }
   ```

2. **Wijs person types toe bij het aanmaken van `booking_pilgrims`:**
   - Main booker: bepaal person type uit `travelers` (eerste niet-baby type)
   - Additional pilgrims: verdeel over person types volgens greedy allocation

### 6.3 Frontend Wijzigingen

1. **Stuur `travelers` object mee naar RPC functie**
2. **Gebruik opgeslagen `person_type_name` in plaats van afleiden uit `birthdate`**

---

## 7. Code Snippets Referenties

### 7.1 Persons Config Parsing

**Locatie:** `app/(public)/book/[orgSlug]/[tripSlug]/PersonsSection.tsx` (regel 16-49)

### 7.2 Travelers State Management

**Locatie:** `app/(public)/book/[orgSlug]/[tripSlug]/TabNavigation.tsx` (regel 94, 188-224)

### 7.3 Submit Handler

**Locatie:** `app/(public)/book/[orgSlug]/[tripSlug]/TabNavigation.tsx` (regel 380-500)

### 7.4 API Route

**Locatie:** `app/api/booking/create/route.ts` (regel 16-400)

### 7.5 RPC Functie

**Locatie:** `migrations/20250225_rpc_create_booking_with_pilgrims_room_locking.sql`

### 7.6 Person Type Afleiding (Frontend)

**Locatie:** `app/booking/complete-profile/CompleteProfileForm.tsx` (regel 476-500)
