# Analyse: booking_status en payment_status worden niet bijgewerkt

## Probleem

Na een succesvolle iDEAL betaling via Stripe:

- ✅ Boeking wordt correct aangemaakt (`booking_status: 'pending'`, `payment_status: 'unpaid'`)
- ✅ Betaling is succesvol in Stripe Dashboard
- ❌ `booking_status` blijft op `'pending'` (verwacht: `'confirmed'`)
- ❌ `payment_status` blijft op `'unpaid'` (verwacht: `'paid'`)

## Flow Analyse

### 1. Boeking Aanmaken (✅ Werkt)

**Endpoint:** `POST /api/booking/create`

- Maakt booking aan met `booking_status: 'pending'`, `payment_status: 'unpaid'`
- Retourneert `booking_id`

### 2. Checkout Session Aanmaken (✅ Werkt)

**Endpoint:** `POST /api/booking/[bookingId]/checkout`

- Maakt Stripe Checkout Session aan
- Metadata bevat `booking_id` (regel 148)
- Success URL: `/booking/success?booking_id=${bookingId}&session_id={CHECKOUT_SESSION_ID}`

### 3. Stripe Betaling (✅ Werkt)

- Gebruiker betaalt via iDEAL
- Betaling is succesvol in Stripe Dashboard

### 4. Webhook Verwerking (❌ PROBLEEM)

**Verwachte Flow:**

- Stripe stuurt `checkout.session.completed` event naar webhook endpoint
- Webhook endpoint: `supabase/functions/webhook-stripe/index.ts`
- Webhook roept `rpc_process_checkout_session_completed` aan
- RPC functie update `booking_status` naar `'confirmed'` en `payment_status` naar `'paid'`

**Huidige Status:**

- ❌ Webhook wordt waarschijnlijk niet ontvangen of niet verwerkt

## Mogelijke Oorzaken

### 1. ⚠️ Webhook Endpoint Niet Geconfigureerd in Stripe (MEEST WAARSCHIJNLIJK)

**Probleem:** Stripe weet niet waar de webhook events naartoe moeten worden gestuurd.

**Check:**

- Ga naar Stripe Dashboard → Developers → Webhooks
- Check of er een webhook endpoint is geconfigureerd
- Check of de endpoint URL correct is:
  - **Verwacht:** `https://[your-project].supabase.co/functions/v1/webhook-stripe`
  - Of: `https://[your-domain]/api/webhooks/stripe` (als je een custom domain gebruikt)

**Oplossing:**

1. Configureer webhook endpoint in Stripe Dashboard
2. Selecteer events: `checkout.session.completed`, `payment_intent.payment_failed`
3. Kopieer webhook signing secret
4. Zet webhook secret in Supabase Edge Function secrets: `STRIPE_WEBHOOK_SECRET`

### 2. ⚠️ Webhook Secret Niet Geconfigureerd

**Probleem:** `STRIPE_WEBHOOK_SECRET` is niet gezet in Supabase Edge Function secrets.

**Check:**

- Ga naar Supabase Dashboard → Edge Functions → webhook-stripe → Settings → Secrets
- Check of `STRIPE_WEBHOOK_SECRET` bestaat

**Oplossing:**

- Zet `STRIPE_WEBHOOK_SECRET` in Supabase Edge Function secrets
- Gebruik de "Signing secret" uit Stripe Dashboard (begint met `whsec_...`)

### 3. ⚠️ Webhook Signature Verification Faalt

**Probleem:** Webhook signature verificatie faalt, waardoor de webhook wordt afgewezen.

**Check:**

- Kijk naar Supabase Edge Function logs voor `webhook-stripe`
- Zoek naar errors zoals "Invalid webhook signature" of "Webhook signature verification failed"

**Oplossing:**

- Verifieer dat `STRIPE_WEBHOOK_SECRET` correct is (moet overeenkomen met Stripe Dashboard)
- Check of de webhook endpoint URL correct is geconfigureerd in Stripe

### 4. ⚠️ Webhook Wordt Niet Aangeroepen (Connected Account Issue)

**Probleem:** Bij Stripe Connect worden webhooks naar de connected account gestuurd, niet naar de platform account.

**Check:**

- In Stripe Dashboard, check of de webhook events worden gelogd
- Check of de events worden gestuurd naar de connected account of platform account

**Oplossing:**

- Configureer webhooks voor de connected account (organisatie's Stripe account)
- Of: Configureer webhooks op platform level en filter op `stripeAccount` in de webhook handler

### 5. ⚠️ RPC Functie Faalt Stil

**Probleem:** De webhook wordt ontvangen, maar `rpc_process_checkout_session_completed` faalt zonder error.

**Check:**

- Kijk naar Supabase Edge Function logs voor errors
- Check of `rpc_process_checkout_session_completed` functie bestaat in de database
- Check of de functie correct werkt

**Oplossing:**

- Verifieer dat de RPC functie bestaat: `migrations/20250225_rpc_process_checkout_session_completed.sql`
- Test de RPC functie direct met dummy data

### 6. ⚠️ Metadata Ontbreekt

**Probleem:** `booking_id` ontbreekt in checkout session metadata, waardoor de webhook niet weet welke booking te updaten.

**Check:**

- In Stripe Dashboard, check de checkout session details
- Verifieer dat `metadata.booking_id` aanwezig is

**Oplossing:**

- De metadata wordt al correct doorgegeven in `app/api/booking/[bookingId]/checkout/route.ts` (regel 148)
- Als dit niet werkt, check of de checkout session correct wordt aangemaakt

## Debug Stappen

### Stap 1: Check Webhook Configuratie in Stripe

1. Ga naar Stripe Dashboard → Developers → Webhooks
2. Check of er een webhook endpoint is geconfigureerd
3. Check of `checkout.session.completed` event is geselecteerd
4. Check of de endpoint URL correct is

### Stap 2: Check Supabase Edge Function Secrets

1. Ga naar Supabase Dashboard → Edge Functions → webhook-stripe → Settings → Secrets
2. Verifieer dat `STRIPE_WEBHOOK_SECRET` bestaat en correct is

### Stap 3: Check Edge Function Logs

1. Ga naar Supabase Dashboard → Edge Functions → webhook-stripe → Logs
2. Zoek naar recente webhook calls
3. Check voor errors of warnings

### Stap 4: Test Webhook Manueel

1. Gebruik Stripe CLI om een test webhook te sturen:
   ```bash
   stripe listen --forward-to https://[your-project].supabase.co/functions/v1/webhook-stripe
   ```
2. Trigger een test checkout session completed event
3. Check of de webhook wordt ontvangen en verwerkt

### Stap 5: Check Database voor RPC Functie

```sql
-- Check of RPC functie bestaat
SELECT proname, pg_get_function_arguments(oid)
FROM pg_proc
WHERE proname = 'rpc_process_checkout_session_completed';
```

## Meest Waarschijnlijke Oorzaak

**Hypothese:** De webhook endpoint is niet geconfigureerd in Stripe Dashboard, waardoor Stripe geen `checkout.session.completed` events naar de Supabase Edge Function stuurt.

**Waarom:**

- De betaling is succesvol in Stripe (gebruiker heeft betaald)
- De boeking is aangemaakt (database record bestaat)
- Maar de status wordt niet bijgewerkt (webhook wordt niet verwerkt)

**Oplossing:**

1. Configureer webhook endpoint in Stripe Dashboard
2. Selecteer `checkout.session.completed` event
3. Zet webhook signing secret in Supabase Edge Function secrets
4. Test opnieuw met een nieuwe boeking

## Aanvullende Opmerkingen

- De webhook handler code ziet er correct uit (`supabase/functions/webhook-stripe/index.ts`)
- De RPC functie ziet er correct uit (`rpc_process_checkout_session_completed`)
- Het probleem is waarschijnlijk configuratie, niet code
