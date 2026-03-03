# Overzicht: Zod Schema's voor Booking Flow

## 📋 Samenvatting

Dit document geeft een overzicht van alle bestanden waar Zod schema's voor de boekingsflow zijn gedefinieerd en gebruikt.

---

## 📁 Hoofdbestand: Gedeelde Schema's

### `supabase/functions/_shared/booking/booking.schemas.ts`

**Locatie:** `/supabase/functions/_shared/booking/booking.schemas.ts`

**Beschrijving:** Centraal bestand met alle Zod schema's voor de booking module.

**Gedefinieerde Schema's:**

#### 1. **Room Selection Schema's**

- `BookingRoomSelectionItemSchema`
  - `room_type_count_id`: UUID (verplicht)
  - `room_type_label`: string (min 1, trimmed)
  - `quantity`: integer (positief, min 1)
  - `occupancy`: integer (positief, min 1)

- `BookingRoomSelectionSchema`
  - Array van `BookingRoomSelectionItemSchema`
  - Minimaal 1 kamer vereist
  - Validatie: alle quantities moeten positief zijn

#### 2. **Extras Selection Schema's**

- `BookingExtraSelectionItemSchema`
  - `extra_code`: string (min 1, trimmed)
  - `name`: string (min 1, trimmed)
  - `unit_price`: number (non-negatief, min 0)
  - `price_type`: enum ("per_person" | "per_booking")
  - `quantity`: integer (positief, min 1)
  - `total_price`: number (non-negatief, min 0)

- `BookingExtraSelectionSchema`
  - Optionele array van `BookingExtraSelectionItemSchema`
  - Validatie: alle quantities moeten positief zijn

#### 3. **Price Calculation Schema**

- `BookingCalculateInputSchema`
  - `trip_id`: UUID (verplicht)
  - `organisation_id`: UUID (verplicht)
  - `room_selection`: `BookingRoomSelectionSchema` (verplicht)
  - `extras_selection`: `BookingExtraSelectionSchema` (optioneel)
  - `pilgrims_count`: integer (positief, min 1)
  - `payment_method`: enum ("full" | "deposit")
  - **Cross-field validatie:** `pilgrims_count` moet gelijk zijn aan som van `room_selection` quantities
  - **Validatie:** Minimaal 1 kamer vereist

#### 4. **Booking Create Schema's**

- `MainBookerSchema`
  - `gender`: string (verplicht, min 1) ⚠️ **REQUIRED**
  - `first_name`: string (min 1)
  - `last_name`: string (min 1)
  - `email`: string (email format)
  - `phone`: string (optioneel)
  - `birthdate`: string (optioneel)
  - `address`: string (optioneel)
  - `postcode`: string (optioneel)
  - `city`: string (optioneel)
  - `country`: string (optioneel)

- `BookingCreateInputSchema`
  - `trip_id`: UUID (verplicht)
  - `organisation_id`: UUID (verplicht)
  - `room_selection`: `BookingRoomSelectionSchema` (verplicht)
  - `extras_selection`: `BookingExtraSelectionSchema` (optioneel)
  - `pilgrims_count`: integer (positief)
  - `payment_method`: enum ("full" | "deposit")
  - `main_booker`: `MainBookerSchema` (verplicht)

#### 5. **Booking Checkout Schema**

- `BookingCheckoutInputSchema`
  - `booking_id`: UUID (verplicht)
  - `payment_method`: enum ("full" | "deposit")

#### 6. **Booking Complete Schema's**

- `PilgrimDataSchema`
  - `booking_pilgrim_id`: UUID (verplicht)
  - `first_name`: string (min 1)
  - `last_name`: string (min 1)
  - `birthdate`: string (optioneel)
  - `gender`: string (verplicht, min 1) ⚠️ **REQUIRED**
  - `nationaliteit`: string (optioneel)
  - `paspoortnummer`: string (optioneel)
  - `paspoort_vervaldatum`: string (optioneel)
  - `visum_status`: string (optioneel)
  - `noodcontact_naam`: string (optioneel)
  - `noodcontact_mobiel`: string (optioneel)
  - `noodcontact_relatie`: string (optioneel)
  - `voorkeursmethode_contact`: string (optioneel)

- `BookingCompleteInputSchema`
  - `token`: string (min 1, verplicht)
  - `pilgrims`: array van `PilgrimDataSchema` (verplicht)

---

## 🔗 Gebruik in Edge Functions

### 1. `booking-calculate/index.ts`

**Gebruikt:** `BookingCalculateInputSchema`

```typescript
import { BookingCalculateInputSchema } from '../_shared/booking/booking.schemas.ts';
const validated = BookingCalculateInputSchema.parse(body);
```

### 2. `booking-create/index.ts`

**Gebruikt:** `BookingCreateInputSchema`

```typescript
import { BookingCreateInputSchema } from '../_shared/booking/booking.schemas.ts';
const validated = BookingCreateInputSchema.parse(body);
```

### 3. `booking-checkout/index.ts`

**Gebruikt:** `BookingCheckoutInputSchema`

```typescript
import { BookingCheckoutInputSchema } from '../_shared/booking/booking.schemas.ts';
const validated = BookingCheckoutInputSchema.parse(body);
```

### 4. `booking-complete/index.ts`

**Gebruikt:** `BookingCompleteInputSchema`

```typescript
import { BookingCompleteInputSchema } from '../_shared/booking/booking.schemas.ts';
const validated = BookingCompleteInputSchema.parse(body);
```

---

## 📝 Lokaal Gedefinieerde Schema's

### `organizer-booking-notes/index.ts`

**Locatie:** `/supabase/functions/organizer-booking-notes/index.ts`

**Lokaal Schema:**

- `BookingNoteInputSchema`
  - `note_text`: string (min 1, verplicht)

**Opmerking:** Dit schema is lokaal gedefinieerd in de Edge Function en niet gedeeld via `booking.schemas.ts`.

---

## 🧪 Test Bestanden

### `booking-gender-validation.test.ts`

**Locatie:** `/supabase/functions/_shared/booking/booking-gender-validation.test.ts`

**Beschrijving:** Test cases voor gender validatie in booking schema's.

**Test Cases:**

- `BookingCreateInputSchema: gender is required`
  - Test: valid input met gender
  - Test: invalid input zonder gender (moet falen)
  - Test: empty gender string (moet falen)

- `BookingCompleteInputSchema: gender is required for each pilgrim`
  - Test: valid input met gender voor alle pilgrims
  - Test: invalid input zonder gender (moet falen)
  - Test: empty gender string (moet falen)

---

## 📊 Schema Overzicht Tabel

| Schema                        | Gebruikt in               | Verplichte Velden                                                                     | Opmerkingen                                                          |
| ----------------------------- | ------------------------- | ------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `BookingCalculateInputSchema` | `booking-calculate`       | trip_id, organisation_id, room_selection, pilgrims_count, payment_method              | Cross-field validatie: pilgrims_count = sum(room_selection.quantity) |
| `BookingCreateInputSchema`    | `booking-create`          | trip_id, organisation_id, room_selection, pilgrims_count, payment_method, main_booker | main_booker.gender is verplicht                                      |
| `BookingCheckoutInputSchema`  | `booking-checkout`        | booking_id, payment_method                                                            | -                                                                    |
| `BookingCompleteInputSchema`  | `booking-complete`        | token, pilgrims                                                                       | pilgrims[].gender is verplicht                                       |
| `BookingNoteInputSchema`      | `organizer-booking-notes` | note_text                                                                             | Lokaal gedefinieerd                                                  |

---

## 🔑 Belangrijke Validaties

### Gender Validatie

- **Verplicht in:**
  - `MainBookerSchema.gender` (booking-create)
  - `PilgrimDataSchema.gender` (booking-complete)
- **Validatie:** `z.string().min(1, "Gender is required")`
- **Normalisatie:** Wordt genormaliseerd via `normalizeGender()` utility (zie `gender.utils.ts`)

### Cross-Field Validaties

- **`pilgrims_count` validatie:** Moet gelijk zijn aan de som van alle `room_selection` quantities
- **Room selection validatie:** Minimaal 1 kamer vereist
- **Quantity validaties:** Alle quantities moeten positief zijn (min 1)

### UUID Validaties

- Alle ID velden (`trip_id`, `organisation_id`, `booking_id`, `room_type_count_id`, `booking_pilgrim_id`) worden gevalideerd als UUID's

---

## 📂 Bestand Structuur

```
supabase/functions/
├── _shared/
│   └── booking/
│       ├── booking.schemas.ts          ⭐ HOOFDBESTAND (alle gedeelde schema's)
│       └── booking-gender-validation.test.ts  (test bestand)
├── booking-calculate/
│   └── index.ts                        (gebruikt BookingCalculateInputSchema)
├── booking-create/
│   └── index.ts                        (gebruikt BookingCreateInputSchema)
├── booking-checkout/
│   └── index.ts                        (gebruikt BookingCheckoutInputSchema)
├── booking-complete/
│   └── index.ts                        (gebruikt BookingCompleteInputSchema)
└── organizer-booking-notes/
    └── index.ts                        (lokaal BookingNoteInputSchema)
```

---

## ✅ Checklist voor Schema Wijzigingen

Bij het wijzigen van schema's:

- [ ] Update `booking.schemas.ts` voor gedeelde schema's
- [ ] Update alle Edge Functions die het schema gebruiken
- [ ] Update test bestanden (`booking-gender-validation.test.ts`)
- [ ] Controleer cross-field validaties
- [ ] Test alle Edge Functions met nieuwe schema's
- [ ] Documenteer breaking changes

---

**Laatste update:** 2025-02-25  
**Aantal schema's:** 9 (8 gedeeld + 1 lokaal)  
**Aantal Edge Functions die schema's gebruiken:** 5
