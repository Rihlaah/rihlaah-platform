# 🔍 Analyse: Bevestigingsmail wordt niet verstuurd na boeking

## Probleem
Er wordt **geen bevestigingsmail** meer verstuurd na een succesvolle boeking. Annuleringsmails werken wel, dus de mail-configuratie is correct.

## Flow Analyse

### 1. Booking Aanmaak Flow

**Locatie:** `app/api/booking/create/route.ts` (Next.js API) of `supabase/functions/booking-create/index.ts` (Edge Function)

**Wat gebeurt er:**
- Booking wordt aangemaakt via `rpc_create_booking_with_pilgrims`
- **GEEN email wordt verstuurd** direct na de booking
- Alleen booking data wordt geretourneerd

**Code:**
```typescript
// app/api/booking/create/route.ts:338-390
const { data: bookingResult, error: rpcError } = await supabaseAdmin.rpc(
  'rpc_create_booking_with_pilgrims',
  { ... }
)

// ... error handling ...

return NextResponse.json({
  success: true,
  booking: { ... }
})
// ❌ GEEN EMAIL VERSTUURD HIER
```

### 2. Email Verzend Flow

De email wordt **alleen** verstuurd in twee scenario's:

#### Scenario A: Cash Payments
**Locatie:** `app/(public)/booking/success/page.tsx:281-347`

**Voorwaarde:**
```typescript
if (params.method === 'cash') {
  // Email wordt verstuurd
}
```

**Probleem:** 
- De email wordt **alleen** verstuurd als `params.method === 'cash'` in de URL staat
- Als deze parameter ontbreekt of anders heet, wordt de email **NIET** verstuurd
- De booking heeft wel `payment_provider` in de database, maar de check gebruikt de URL parameter

#### Scenario B: Online Payments (Stripe)
**Locatie:** `supabase/functions/webhook-stripe/index.ts:367-400`

**Voorwaarde:**
- Stripe webhook `checkout.session.completed` wordt getriggerd
- Token wordt opgehaald uit `booking_completion_tokens`
- Email API wordt aangeroepen

**Probleem:**
- Als de webhook niet wordt getriggerd (bijv. netwerkprobleem, Stripe issue), wordt de email **NIET** verstuurd
- Errors worden "ingeslikt" (swallowed) zonder te falen

## Root Cause Analyse

### Probleem 1: Cash Payment Email Flow is Afhankelijk van URL Parameter

**Bestand:** `app/(public)/booking/success/page.tsx:281`

```typescript
if (params.method === 'cash') {
  // Email wordt verstuurd
}
```

**Issues:**
1. ✅ **Check gebruikt URL parameter** (`params.method`) in plaats van database waarde (`booking.payment_provider`)
2. ✅ **Als parameter ontbreekt**, wordt email niet verstuurd
3. ✅ **Geen fallback** naar database waarde

**Fix nodig:**
```typescript
// HUIDIG (FOUT):
if (params.method === 'cash') { ... }

// GEWENST:
const isCashPayment = params.method === 'cash' || 
                      booking.payment_provider === 'cash' || 
                      booking.payment_provider === 'contant';
if (isCashPayment) { ... }
```

### Probleem 2: Online Payment Email Flow is Afhankelijk van Webhook

**Bestand:** `supabase/functions/webhook-stripe/index.ts:367-400`

**Issues:**
1. ✅ **Email wordt alleen verstuurd als webhook wordt getriggerd**
2. ✅ **Geen fallback** als webhook faalt
3. ✅ **Errors worden "ingeslikt"** zonder te falen (regel 396-399)

**Code:**
```typescript
try {
  const emailResponse = await fetch(apiUrl, { ... });
  if (!emailResponse.ok) {
    console.error(`[Webhook] Email API returned error: ...`);
    // ❌ Webhook faalt NIET, maar email wordt niet verstuurd
  }
} catch (emailError: any) {
  console.error(`[Webhook] Error calling email API:`, emailError);
  // ❌ Webhook faalt NIET, maar email wordt niet verstuurd
}
```

### Probleem 3: Geen Email Verzending Direct Na Booking Aanmaak

**Bestand:** `app/api/booking/create/route.ts` en `supabase/functions/booking-create/index.ts`

**Issue:**
- Na succesvolle booking wordt **geen email verstuurd**
- Email wordt alleen verstuurd via:
  1. Success page (alleen voor cash, alleen als `params.method === 'cash'`)
  2. Stripe webhook (alleen voor online payments, alleen als webhook wordt getriggerd)

**Geen fallback mechanisme** als beide flows falen.

## Aanbevolen Fixes

### Fix 1: Update Success Page om Database Waarde te Checken

**Bestand:** `app/(public)/booking/success/page.tsx:281`

**Wijziging:**
```typescript
// HUIDIG:
if (params.method === 'cash') {
  // Email wordt verstuurd
}

// NIEUW:
const isCashPayment = params.method === 'cash' || 
                      booking.payment_provider === 'cash' || 
                      booking.payment_provider === 'contant';

if (isCashPayment) {
  // Email wordt verstuurd
}
```

### Fix 2: Voeg Fallback Email Verzending Toe in Success Page

**Bestand:** `app/(public)/booking/success/page.tsx`

**Wijziging:**
- Check of email al is verstuurd (bijv. via `booking_completion_tokens` met email_sent flag)
- Als email nog niet is verstuurd EN booking is succesvol, verstuur email
- Gebruik `booking.payment_provider` in plaats van alleen URL parameter

### Fix 3: Voeg Email Verzending Toe Direct Na Booking Aanmaak (Optioneel)

**Bestand:** `app/api/booking/create/route.ts` of `supabase/functions/booking-create/index.ts`

**Wijziging:**
- Na succesvolle booking, check `payment_provider`
- Als `payment_provider === 'cash'` of `'contant'`, verstuur email direct
- Voor online payments, blijf afhankelijk van webhook (maar voeg retry logic toe)

## Conclusie

**Hoofdoorzaak:** 
De email flow is te afhankelijk van:
1. URL parameters (`params.method === 'cash'`) in plaats van database waarden
2. Externe webhooks (Stripe) zonder fallback mechanisme

**Meest waarschijnlijke oorzaak:**
- Cash payments: `params.method` parameter ontbreekt in redirect URL
- Online payments: Stripe webhook wordt niet getriggerd of faalt stil

**Aanbevolen fix:**
Update `app/(public)/booking/success/page.tsx` om `booking.payment_provider` te gebruiken in plaats van alleen `params.method`.

