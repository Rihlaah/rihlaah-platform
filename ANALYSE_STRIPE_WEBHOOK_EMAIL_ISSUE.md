# 🔍 Analyse: Stripe Webhook Email Verzending Probleem

## Probleem

De Stripe webhook werkt (database wordt geüpdatet), maar de bevestigingsmail wordt **niet** verstuurd.

## Code Analyse: `supabase/functions/webhook-stripe/index.ts`

### Volgorde van Operaties ✅

**Regel 264-336:** Database update via RPC

```typescript
const { data: result, error: rpcError } = await supabase.rpc(
  "rpc_process_checkout_session_completed",
  { ... }
);
// Database wordt hier geüpdatet
```

**Regel 339-405:** Email verzending (NA database update)

```typescript
// Step 6: Send booking confirmation email
try {
  // Email flow hier
}
```

✅ **Conclusie:** De volgorde is correct - email wordt verstuurd NA de database update.

---

## Root Cause: Meerdere "Silent Failures"

### Probleem 1: `organisationId` Check (Regel 344-349)

**Code:**

```typescript
const organisationId = booking.organisation_id;
if (!organisationId) {
  console.error(`[Webhook] No organisation_id found in booking ${returnedBookingId}`);
  // Don't fail the webhook if email fails, just log it
} else {
  // Email flow hier
}
```

**Issue:**

- ❌ Als `organisationId` ontbreekt, wordt de email **NIET** verstuurd
- ❌ Er wordt alleen een error gelogd, maar de webhook faalt niet
- ❌ Geen error wordt gegooid, dus Stripe denkt dat alles OK is

**Impact:** Als de booking geen `organisation_id` heeft (orphan booking), wordt de email stil genegeerd.

---

### Probleem 2: Token Check (Regel 351-365)

**Code:**

```typescript
const { data: tokenData, error: tokenError } = await supabase
  .from('booking_completion_tokens')
  .select('token')
  .eq('booking_id', returnedBookingId)
  .is('used_at', null)
  .order('created_at', { ascending: false })
  .limit(1)
  .maybeSingle();

if (tokenError) {
  console.error(`[Webhook] Error fetching completion token:`, tokenError);
  // Don't fail the webhook if token fetch fails
} else if (!tokenData || !tokenData.token) {
  console.warn(`[Webhook] No active completion token found for booking ${returnedBookingId}`);
  // Don't fail the webhook if no token found
} else {
  // Email wordt hier verstuurd
}
```

**Issues:**

1. ❌ **Als token fetch faalt:** Email wordt niet verstuurd, alleen gelogd
2. ❌ **Als geen token gevonden:** Email wordt niet verstuurd, alleen gewaarschuwd
3. ❌ **Geen fallback mechanisme:** Als token ontbreekt, wordt email niet verstuurd

**Impact:**

- Als het token niet bestaat (bijv. niet aangemaakt tijdens checkout)
- Als het token al gebruikt is (`used_at IS NOT NULL`)
- Als er een database error is bij het ophalen van het token

**Dan wordt de email NIET verstuurd, maar de webhook faalt niet.**

---

### Probleem 3: Email API Call Errors worden "Ingeslikt" (Regel 374-399)

**Code:**

```typescript
try {
  const emailResponse = await fetch(apiUrl, {
    method: 'POST',
    headers: { ... },
    body: JSON.stringify({
      bookingId: returnedBookingId,
      token: tokenData.token,
      organisationId: organisationId,
    }),
  });

  if (!emailResponse.ok) {
    const errorText = await emailResponse.text();
    console.error(`[Webhook] Email API returned error: ${emailResponse.status} - ${errorText}`);
    // ❌ Don't fail the webhook if email fails, just log it
  } else {
    const emailResult = await emailResponse.json();
    console.log(`[Webhook] Booking confirmation email sent successfully:`, emailResult);
  }
} catch (emailError: any) {
  console.error(`[Webhook] Error calling email API:`, emailError);
  // ❌ Don't fail the webhook if email API call fails, just log it
}
```

**Issues:**

1. ❌ **Als email API niet OK is (4xx/5xx):** Alleen gelogd, webhook faalt niet
2. ❌ **Als fetch call faalt (network error):** Alleen gelogd, webhook faalt niet
3. ❌ **Geen retry mechanisme:** Als email faalt, wordt het niet opnieuw geprobeerd

**Impact:**

- Als de email API down is
- Als er een authenticatie fout is (`x-admin-secret` incorrect)
- Als er een network error is
- Als de email API een 500 error geeft

**Dan wordt de email NIET verstuurd, maar de webhook faalt niet.**

---

### Probleem 4: Outer Try/Catch "Ins likt" Alles (Regel 341-405)

**Code:**

```typescript
try {
  // Hele email flow hier
  // - organisationId check
  // - Token fetch
  // - Email API call
} catch (emailFlowError: any) {
  console.error(`[Webhook] Unexpected error in email flow:`, emailFlowError);
  // ❌ Don't fail the webhook if email flow fails, just log it
}
```

**Issue:**

- ❌ **Alle errors in de email flow worden "ingeslikt"**
- ❌ Geen error wordt gegooid naar de webhook handler
- ❌ Webhook retourneert altijd `200 OK` aan Stripe

**Impact:** Zelfs als er een onverwachte error is (bijv. undefined variable, type error), wordt deze stil genegeerd.

---

## Samenvatting: Waar gaat het mis?

### Meest Waarschijnlijke Oorzaken (in volgorde van waarschijnlijkheid):

1. **Token ontbreekt** (Regel 363-365)
   - Token is niet aangemaakt tijdens checkout
   - Token is al gebruikt (`used_at IS NOT NULL`)
   - Token query faalt (database error)

2. **Email API call faalt** (Regel 388-391 of 396-399)
   - Email API is down
   - `ADMIN_SECRET` is incorrect
   - Network error tussen Edge Function en Next.js API
   - Email API retourneert 4xx/5xx error

3. **Organisation ID ontbreekt** (Regel 346-348)
   - Booking heeft geen `organisation_id` (orphan booking)
   - Database query faalt

4. **Onverwachte error** (Regel 402-405)
   - JavaScript error in email flow
   - Type error, undefined variable, etc.

---

## Debugging Aanbevelingen

### Check 1: Token Bestaan

```sql
SELECT * FROM booking_completion_tokens
WHERE booking_id = '<booking_id>'
  AND used_at IS NULL
ORDER BY created_at DESC
LIMIT 1;
```

### Check 2: Email API Logs

- Check Next.js logs voor `/api/internal/send-booking-confirmation` calls
- Check of `x-admin-secret` header correct is
- Check of de API überhaupt wordt aangeroepen

### Check 3: Webhook Logs

- Check Supabase Edge Function logs voor:
  - `[Webhook] No active completion token found`
  - `[Webhook] Email API returned error`
  - `[Webhook] Error calling email API`

### Check 4: Organisation ID

```sql
SELECT id, organisation_id FROM bookings WHERE id = '<booking_id>';
```

---

## Conclusie

**De "breuk" zit in regel 341-405:** De hele email flow zit in een try/catch die **alle errors inslikt** zonder de webhook te laten falen.

**Specifieke problemen:**

1. ✅ Token check faalt stil (regel 363-365)
2. ✅ Email API call errors worden genegeerd (regel 388-391, 396-399)
3. ✅ Organisation ID check faalt stil (regel 346-348)
4. ✅ Outer try/catch vangt alles op (regel 402-405)

**Resultaat:** Database wordt geüpdatet (want RPC call faalt niet), maar email wordt niet verstuurd (want email flow faalt stil).

**Fix nodig:**

- Voeg betere error logging toe
- Voeg fallback mechanisme toe (bijv. token genereren als ontbreekt)
- Overweeg email retry mechanisme
- Of: Gooi error als email kritiek is (maar dan moet Stripe retry doen)
