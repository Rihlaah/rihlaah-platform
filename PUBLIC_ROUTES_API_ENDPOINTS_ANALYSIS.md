# Publieke Routes API Endpoints Analyse

**Datum:** 4 januari 2026  
**Scope:** `app/(public)` - Alle publieke pagina's en hun API dependencies

---

## Overzicht

Deze analyse identificeert alle API-endpoints die worden gebruikt door publieke pagina's (`/book`, `/booking`, `/pay`) om te bepalen welke routes publiek toegankelijk moeten zijn in de middleware.

---

## Gevonden API Endpoints

### 1. `/api/booking/create`

**Locatie:** `app/(public)/book/[orgSlug]/[tripSlug]/TabNavigation.tsx` (regel 534)  
**Methode:** `POST`  
**Gebruik:** Aanmaken van een nieuwe boeking door publieke gebruikers

**Request Body:**

```typescript
{
  trip_id: string,
  organisation_id: string,
  main_booker: {...},
  travelers: {...},
  room_selection: [...],
  extras_selection: [...],
  calculated_amounts: {...},
  payment_method: 'full' | 'deposit',
  payment_provider: string,
  pilgrims_count: number,
  discount_code_id: string | null,
  discount_amount: number
}
```

**Publiek?** ✅ **JA**

- Gebruikers zonder account moeten boekingen kunnen aanmaken
- Dit is de core functionaliteit van de publieke booking flow

**Huidige Status:** ❌ **NIET** in `publicPaths`  
**Impact:** ⚠️ **HOOG** - Blokkeert de volledige booking flow

---

### 2. `/api/booking/[bookingId]/checkout`

**Locatie:** `app/(public)/book/[orgSlug]/[tripSlug]/TabNavigation.tsx` (regel 558)  
**Methode:** `POST`  
**Gebruik:** Initiëren van Stripe Checkout sessie voor een boeking

**Request Body:**

```typescript
{
  payment_method: 'full' | 'deposit';
}
```

**Publiek?** ✅ **JA**

- Publieke gebruikers moeten kunnen betalen voor hun boeking
- Dit is een kritieke stap in de payment flow

**Huidige Status:** ❌ **NIET** in `publicPaths`  
**Impact:** ⚠️ **HOOG** - Blokkeert betalingen na boeking aanmaken

---

### 3. `/api/internal/send-booking-confirmation`

**Locatie:** `app/(public)/booking/success/page.tsx` (regel 320)  
**Methode:** `POST`  
**Gebruik:** Versturen van bevestigingsmail na succesvolle boeking

**Headers:**

```typescript
{
  'x-admin-secret': string
}
```

**Publiek?** ⚠️ **DEELS**

- Deze route wordt aangeroepen vanuit een Server Component (`booking/success/page.tsx`)
- Gebruikt `x-admin-secret` header voor authenticatie
- **BELANGRIJK:** Staat al in middleware als `/api/internal` (regel 8-12)

**Huidige Status:** ✅ **AL UITGESLOTEN** via `/api/internal` check  
**Impact:** ✅ **GEEN** - Werkt al correct

---

## Server Actions

### 4. `validateDiscountCode` (Server Action)

**Locatie:** `app/(public)/book/[orgSlug]/[tripSlug]/BookingSummary.tsx` (regel 4, 192, 244)  
**Bestand:** `lib/actions/validate-discount.ts`  
**Type:** Next.js Server Action (`'use server'`)

**Gebruik:** Valideren van kortingscodes tijdens het boeken

**Publiek?** ✅ **JA**

- Publieke gebruikers moeten kortingscodes kunnen valideren
- Dit is onderdeel van de booking flow

**Huidige Status:** ✅ **GEEN MIDDLEWARE CHECK**  
**Impact:** ✅ **GEEN** - Server Actions worden niet gecontroleerd door middleware  
**Notitie:** Server Actions gebruiken hun eigen authenticatie mechanisme (service role key in dit geval)

---

## Supabase Edge Functions

### 5. `/functions/v1/payment-checkout` (Supabase Edge Function)

**Locatie:** `app/(public)/pay/[id]/PaymentClient.tsx` (regel 25)  
**Type:** Supabase Edge Function (niet Next.js API route)  
**Methode:** `POST`

**Gebruik:** Aanmaken van Stripe Checkout sessie voor een bestaande payment

**Request Body:**

```typescript
{
  payment_id: string;
}
```

**Publiek?** ✅ **JA**

- Publieke gebruikers moeten kunnen betalen via de `/pay/[id]` pagina
- Dit is een directe betalingslink flow

**Huidige Status:** ✅ **GEEN MIDDLEWARE CHECK**  
**Impact:** ✅ **GEEN** - Supabase Edge Functions worden niet gecontroleerd door Next.js middleware  
**Notitie:** Edge Functions hebben hun eigen authenticatie/authorization logica

---

## Samenvatting Tabel

| Endpoint                                  | Type          | Publiek? | In publicPaths?             | Impact  | Actie Vereist |
| ----------------------------------------- | ------------- | -------- | --------------------------- | ------- | ------------- |
| `/api/booking/create`                     | Next.js API   | ✅ JA    | ❌ NEE                      | ⚠️ HOOG | ✅ TOEVOEGEN  |
| `/api/booking/[bookingId]/checkout`       | Next.js API   | ✅ JA    | ❌ NEE                      | ⚠️ HOOG | ✅ TOEVOEGEN  |
| `/api/internal/send-booking-confirmation` | Next.js API   | ⚠️ DEELS | ✅ JA (via `/api/internal`) | ✅ GEEN | ❌ GEEN       |
| `validateDiscountCode`                    | Server Action | ✅ JA    | ✅ N/A                      | ✅ GEEN | ❌ GEEN       |
| `/functions/v1/payment-checkout`          | Edge Function | ✅ JA    | ✅ N/A                      | ✅ GEEN | ❌ GEEN       |

---

## Aanbevolen Wijzigingen

### Optie 1: Specifieke Routes Toevoegen (Aanbevolen)

Voeg de volgende paths toe aan de `publicPaths` array in `middleware.ts`:

```typescript
const publicPaths = [
  '/login',
  '/register',
  '/api/public',
  '/api/auth',
  '/auth',
  '/booking',
  '/book',
  '/pay',
  '/api/booking/create', // ✅ NIEUW
  '/api/booking', // ✅ NIEUW (matcht /api/booking/[bookingId]/checkout)
  '/_next',
  '/favicon.ico',
];
```

**Voordeel:** Specifiek en duidelijk welke routes publiek zijn

### Optie 2: Wildcard Pattern (Alternatief)

Gebruik een wildcard pattern voor alle booking API routes:

```typescript
const publicPaths = [
  '/login',
  '/register',
  '/api/public',
  '/api/auth',
  '/auth',
  '/booking',
  '/book',
  '/pay',
  '/api/booking', // ✅ Matcht alle /api/booking/* routes
  '/_next',
  '/favicon.ico',
];
```

**Voordeel:** Automatisch toekomstige booking API routes worden meegenomen  
**Nadeel:** Minder specifiek, mogelijk security risico als nieuwe routes worden toegevoegd

---

## Flow Analyse

### Publieke Booking Flow

```
1. Gebruiker bezoekt: /book/[orgSlug]/[tripSlug]
   ✅ Route: /book/* (al in publicPaths)

2. Gebruiker vult formulier in en valideert kortingscode
   ✅ Server Action: validateDiscountCode (geen middleware check)

3. Gebruiker klikt "Boeken"
   ❌ API Call: POST /api/booking/create
   ⚠️ PROBLEEM: Route niet in publicPaths → Redirect naar /login

4. (Als cash payment) → /booking/success
   ✅ Route: /booking/* (al in publicPaths)

5. (Als Stripe payment) → API Call: POST /api/booking/[id]/checkout
   ❌ PROBLEEM: Route niet in publicPaths → Redirect naar /login

6. Stripe redirect → /booking/success
   ✅ Route: /booking/* (al in publicPaths)

7. Server Component stuurt email via /api/internal/send-booking-confirmation
   ✅ Route: /api/internal/* (al uitgesloten in middleware)
```

### Publieke Payment Flow

```
1. Gebruiker bezoekt: /pay/[id]
   ✅ Route: /pay/* (al in publicPaths)

2. Gebruiker klikt "Betalen"
   ✅ Edge Function: /functions/v1/payment-checkout (geen middleware check)

3. Stripe redirect → /booking/success
   ✅ Route: /booking/* (al in publicPaths)
```

---

## Security Overwegingen

### ✅ Veilige Endpoints

- `/api/booking/create`: Valideert input server-side, gebruikt service role key
- `/api/booking/[bookingId]/checkout`: Valideert booking status, gebruikt Stripe Connect
- Server Actions: Gebruiken service role key, geen RLS bypass issues
- Edge Functions: Hebben eigen authenticatie logica

### ⚠️ Aandachtspunten

- Zorg dat `/api/booking/*` routes server-side validatie hebben
- Controleer dat booking IDs niet gemanipuleerd kunnen worden
- Valideer dat alleen `pending` bookings kunnen worden gecheckout

---

## Conclusie

**Kritieke Endpoints die moeten worden toegevoegd:**

1. ✅ `/api/booking/create` - **VERPLICHT** voor booking flow
2. ✅ `/api/booking` - **VERPLICHT** voor checkout flow (matcht `/api/booking/[bookingId]/checkout`)

**Aanbevolen Implementatie:**
Gebruik **Optie 1** (specifieke routes) voor duidelijkheid, of **Optie 2** (wildcard) voor flexibiliteit. Beide opties zijn veilig omdat de endpoints zelf server-side validatie hebben.

**Impact:**
Zonder deze wijzigingen kunnen publieke gebruikers:

- ❌ Geen boekingen aanmaken
- ❌ Geen betalingen initiëren
- ✅ Wel pagina's bezoeken (maar functionaliteit werkt niet)
