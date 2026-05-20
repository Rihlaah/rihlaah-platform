# 🔍 Bug Analyse: Dataverlies en Falende E-mails bij Boekingen met Kortingscodes

## Probleem Samenvatting

Bij boekingen met een geldige kortingscode en betaalmethode "Contant":

1. ✅ Boeking wordt aangemaakt in database
2. ❌ `discount_code_id` en `discount_amount` blijven `NULL` in database
3. ❌ Bevestigingsmail wordt NIET verstuurd

---

## 1. Frontend → Backend Data Flow

### Locatie: `app/(public)/book/[orgSlug]/[tripSlug]/TabNavigation.tsx`

**Probleem Gevonden:** ❌ **DISCOUNT DATA WORDT NIET MEEGESTUURD**

In de `handleBooking` functie (regel 382-581) wordt de `bookingData` payload voorbereid, maar **`discount_code_id` en `discount_amount` ontbreken volledig**.

**Relevante Code:**

```typescript
// Regel 472-522: bookingData wordt voorbereid
const bookingData = {
  trip_id: tripId,
  organisation_id: organisationId,
  main_booker: mainBooker,
  travelers,
  room_selection: roomSelection,
  extras_selection: extrasSelection,
  calculated_amounts: {
    total_amount: total,  // ✅ Dit bevat al de discount (subTotal - discountAmount)
    rooms_amount: ...,
    extras_amount: ...,
    deposit_amount: ...
  },
  payment_method: paymentRegulation,
  payment_provider: paymentProvider,
  pilgrims_count: totalTravelersCount
  // ❌ MISSING: discount_code_id
  // ❌ MISSING: discount_amount
}
```

**Waar zit de discount state?**

- De discount state (`discountCodeId`, `discountAmount`) wordt bewaard in `BookingSummary.tsx` (regel 60-68)
- **MAAR:** Deze state wordt **NIET** doorgegeven aan `TabNavigation` component
- `TabNavigation` heeft geen toegang tot de discount state

**Bewijs:**

- `BookingSummary` props (regel 5-31): Geen callback functies om discount state te delen
- `TabNavigation` gebruikt `calculatePrices()` (regel 408) die alleen `total`, `subTotal`, `discount` retourneert, maar geen `discountCodeId`

---

## 2. Backend API Route

### Locatie: `app/api/booking/create/route.ts`

**Probleem Gevonden:** ⚠️ **API ACCEPTEERT GEEN DISCOUNT PARAMETERS**

De API route extract alleen deze velden (regel 21-32):

```typescript
const {
  trip_id,
  organisation_id,
  main_booker,
  travelers,
  room_selection,
  extras_selection,
  calculated_amounts,
  payment_method,
  payment_provider,
  pilgrims_count,
  // ❌ discount_code_id ontbreekt
  // ❌ discount_amount ontbreekt
} = body;
```

**Zelfs als frontend de data zou sturen, wordt het genegeerd.**

---

## 3. Database RPC Functie

### Locatie: `supabase/migrations/20251219_fix_booking_status_and_deposit_logic.sql`

**Probleem Gevonden:** ❌ **RPC FUNCTIE ACCEPTEERT GEEN DISCOUNT PARAMETERS**

De `rpc_create_booking_with_pilgrims` functie signature (regel 33-44):

```sql
CREATE OR REPLACE FUNCTION public.rpc_create_booking_with_pilgrims(
    p_organisation_id UUID,
    p_trip_id UUID,
    p_trip_reiscode TEXT,
    p_main_booker JSONB,
    p_room_selection JSONB,
    p_pilgrims_count INTEGER,
    p_payment_method TEXT,
    p_calculated_amounts JSONB,
    p_extras_selection JSONB DEFAULT NULL,
    p_payment_provider TEXT DEFAULT NULL
    -- ❌ MISSING: p_discount_code_id
    -- ❌ MISSING: p_discount_amount
)
```

**INSERT Statement (regel 162-196):**

```sql
INSERT INTO public.bookings (
    booking_number,
    organisation_id,
    trip_id,
    main_pilgrim_id,
    pilgrims_count,
    total_amount,
    rooms_amount,
    extras_amount,
    deposit_amount,
    room_selection,
    extras_selection,
    payment_method,
    payment_provider,
    booking_status,
    payment_status,
    version
    -- ❌ discount_code_id ontbreekt
    -- ❌ discount_amount ontbreekt
) VALUES (...)
```

**Database Schema Check:**

- Volgens `database_dump.sql` (regel 3360-3383) heeft de `bookings` tabel **GEEN** `discount_code_id` of `discount_amount` kolommen
- TypeScript types (`lib/types.ts` regel 595-596) definiëren deze velden wel, maar de database heeft ze niet

---

## 4. Email Verzend Flow (De Crash)

### Locatie: `app/(public)/booking/success/page.tsx` + `app/api/internal/send-booking-confirmation/route.ts`

**Probleem Gevonden:** ⚠️ **EMAIL WORDT VERSTUURD, MAAR MOGELIJK MET VERKEERDE TOTAL**

**Cash Payment Flow:**

1. `TabNavigation.tsx` regel 543-546: Redirect naar `/booking/success?booking_id=${bookingId}&method=cash`
2. `booking/success/page.tsx` regel 281: Check `if (params.method === 'cash')`
3. Regel 320-331: Fetch naar `/api/internal/send-booking-confirmation`

**Email API (`app/api/internal/send-booking-confirmation/route.ts`):**

- Regel 237-258: Haalt booking op uit database
- Regel 325: `const totalAmount = Number(booking.total_amount) || 0;`
- **Probleem:** Als `total_amount` in database al de discount bevat (wat het zou moeten), dan is dit correct
- **MAAR:** Als de discount niet is toegepast, dan is `total_amount` te hoog

**Waarom faalt de email mogelijk?**

- De email wordt verstuurd met `totalAmount` uit database
- Als er een berekening misgaat met `discount_amount` die `NULL` is, kan dit een error veroorzaken
- **MAAR:** In de code zie ik geen directe crash door NULL discount_amount
- De email gebruikt `booking.total_amount` direct, geen berekening met discount

**Hypothese:**

- De email faalt mogelijk NIET door de discount, maar door een andere reden
- Mogelijk wordt de email niet verstuurd omdat de `completionToken` niet wordt gegenereerd of de fetch faalt
- Check regel 333-340: Errors worden gelogd maar niet gethrowd, dus de pagina blijft werken

---

## 5. Data Gap Analyse

### Waar verdwijnt de kortings-data?

**STAP 1: Frontend State** ✅

- `BookingSummary.tsx` bewaart `discountCodeId` en `discountAmount` in state (regel 62-63)
- Deze state is lokaal en wordt niet gedeeld met `TabNavigation`

**STAP 2: Frontend → Backend** ❌ **BREUK HIER**

- `TabNavigation.tsx` `handleBooking()` stelt `bookingData` samen
- **`discount_code_id` en `discount_amount` worden NIET toegevoegd aan payload**

**STAP 3: Backend API** ❌ **BREUK HIER**

- `app/api/booking/create/route.ts` extract de velden uit body
- **`discount_code_id` en `discount_amount` worden niet geëxtract**

**STAP 4: Backend → Database RPC** ❌ **BREUK HIER**

- RPC functie accepteert geen discount parameters
- **Zelfs als API ze zou doorgeven, worden ze genegeerd**

**STAP 5: Database INSERT** ❌ **BREUK HIER**

- INSERT statement bevat geen `discount_code_id` of `discount_amount` kolommen
- **Database schema heeft deze kolommen niet**

---

## 6. Email Fout Analyse

### Waarom wordt de email niet verstuurd?

**Mogelijke Oorzaken:**

1. **Token Generatie Faalt (Minder Waarschijnlijk)**
   - `booking/success/page.tsx` regel 301-311: Token generatie
   - Als dit faalt, wordt email niet verstuurd (regel 315: `if (completionToken)`)
   - Error wordt gelogd maar niet gethrowd (regel 307)

2. **Email API Fetch Faalt (Waarschijnlijk)**
   - Regel 320-331: Fetch naar email API
   - Als fetch faalt, wordt error gelogd maar niet gethrowd (regel 339-340)
   - **De gebruiker ziet geen error, maar email wordt niet verstuurd**

3. **Email API Retourneert Error (Mogelijk)**
   - `app/api/internal/send-booking-confirmation/route.ts` kan een error retourneren
   - Regel 333-340: Error wordt gelogd maar niet gethrowd
   - **Geen visuele feedback voor gebruiker**

**Conclusie:**

- De email flow heeft **geen error handling die de gebruiker informeert**
- Errors worden "ingeslikt" (swallowed) zonder te falen
- De pagina blijft werken, maar email wordt niet verstuurd

---

## 7. Code Snippets (Bewijs)

### Frontend: Missing Discount in Payload

**Bestand:** `app/(public)/book/[orgSlug]/[tripSlug]/TabNavigation.tsx`
**Regel:** 472-522

```typescript
const bookingData = {
  // ... andere velden ...
  calculated_amounts: {
    total_amount: total, // ✅ Bevat discount (subTotal - discountAmount)
    // ... andere amounts ...
  },
  // ❌ discount_code_id: MISSING
  // ❌ discount_amount: MISSING
};
```

### Backend API: Missing Discount Extraction

**Bestand:** `app/api/booking/create/route.ts`
**Regel:** 21-32

```typescript
const {
  trip_id,
  organisation_id,
  // ... andere velden ...
  // ❌ discount_code_id: MISSING
  // ❌ discount_amount: MISSING
} = body;
```

### Database RPC: Missing Discount Parameters

**Bestand:** `supabase/migrations/20251219_fix_booking_status_and_deposit_logic.sql`
**Regel:** 33-44

```sql
CREATE OR REPLACE FUNCTION public.rpc_create_booking_with_pilgrims(
    -- ... parameters ...
    -- ❌ p_discount_code_id: MISSING
    -- ❌ p_discount_amount: MISSING
)
```

**Regel:** 162-196

```sql
INSERT INTO public.bookings (
    -- ... kolommen ...
    -- ❌ discount_code_id: MISSING
    -- ❌ discount_amount: MISSING
) VALUES (...)
```

### Email: Silent Error Handling

**Bestand:** `app/(public)/booking/success/page.tsx`
**Regel:** 333-340

```typescript
if (!emailResponse.ok) {
  const errorText = await emailResponse.text();
  console.error('[booking/success] Email API returned error:', emailResponse.status, errorText);
  // ❌ Error wordt gelogd maar niet gethrowd
  // ❌ Gebruiker ziet geen feedback
} else {
  console.log('[booking/success] Confirmation email sent successfully');
}
```

---

## 8. Samenvatting van Problemen

### Data Verlies Probleem:

1. ❌ **Frontend:** Discount state wordt niet meegestuurd in booking payload
2. ❌ **Backend API:** Discount velden worden niet geaccepteerd
3. ❌ **Database RPC:** Discount parameters ontbreken
4. ❌ **Database Schema:** `discount_code_id` en `discount_amount` kolommen bestaan niet

### Email Probleem:

1. ⚠️ **Silent Failures:** Errors worden gelogd maar niet gethrowd
2. ⚠️ **Geen User Feedback:** Gebruiker ziet niet dat email niet is verstuurd
3. ⚠️ **Mogelijke Crash:** Als email API faalt, wordt dit niet duidelijk gecommuniceerd

---

## 9. Aanbevolen Fix Strategie

### Prioriteit 1: Database Schema

- Voeg `discount_code_id UUID` en `discount_amount NUMERIC` kolommen toe aan `bookings` tabel
- Voeg foreign key constraint toe: `discount_code_id REFERENCES discount_codes(id)`

### Prioriteit 2: RPC Functie

- Voeg `p_discount_code_id UUID DEFAULT NULL` en `p_discount_amount NUMERIC DEFAULT NULL` parameters toe
- Update INSERT statement om deze kolommen te vullen

### Prioriteit 3: Backend API

- Extract `discount_code_id` en `discount_amount` uit request body
- Geef deze door aan RPC functie

### Prioriteit 4: Frontend

- Deel discount state tussen `BookingSummary` en `TabNavigation` (via props of context)
- Voeg `discount_code_id` en `discount_amount` toe aan `bookingData` payload

### Prioriteit 5: Email Error Handling

- Verbeter error handling in `booking/success/page.tsx`
- Toon gebruikersvriendelijke error message als email niet kan worden verstuurd
- Overweeg retry mechanisme

---

**Einde Analyse - Wacht op instructies voor implementatie van fixes**
