# Webhook 401 Probleem - Samenvatting voor Analyse

## 🔍 Probleem Beschrijving

**Error:** `401 Unauthorized - Missing authorization header`

**Symptomen:**

- Webhook wordt ontvangen door Supabase Edge Function
- Status code: `401`
- `execution_id: null` - **Code wordt NIET uitgevoerd**
- Error message: `"Missing authorization header"`

**Context:**

- Stripe webhook endpoint: `https://wtukjbzgkimqfrotrneg.supabase.co/functions/v1/webhook-stripe`
- Edge Function: `webhook-stripe`
- Stripe webhooks sturen **geen** Authorization header mee
- `booking_status` en `payment_status` worden niet bijgewerkt

---

## ✅ Wat We Hebben Geprobeerd

### 1. Anon Key als Query Parameter

**Aanpak:**

- Webhook URL aangepast naar: `.../webhook-stripe?apikey=ANON_KEY`
- Code aangepast om `apikey` query parameter te lezen en te valideren

**Resultaat:** ❌ Nog steeds 401 error, `execution_id: null`

**Conclusie:** Supabase blokkeert de request **voordat** de code wordt uitgevoerd, dus code validatie wordt nooit bereikt.

---

### 2. Config.toml met `verify_jwt = false`

**Aanpak:**

- Bestand aangemaakt: `supabase/functions/webhook-stripe/config.toml`
- Inhoud:
  ```toml
  [functions.webhook-stripe]
  verify_jwt = false
  ```
- Edge Function opnieuw gedeployed

**Resultaat:** ❌ Nog steeds 401 error, `execution_id: null`

**Conclusie:** `config.toml` lijkt niet te werken of wordt niet correct toegepast.

---

### 3. Code Aanpassingen

**Aanpak:**

- Authenticatie validatie code toegevoegd aan Edge Function
- Code om `apikey` query parameter te lezen

**Resultaat:** ❌ Code wordt nooit uitgevoerd (`execution_id: null`)

**Conclusie:** Supabase's authenticatie middleware blokkeert de request op platform niveau, voordat de Edge Function code wordt uitgevoerd.

---

## 🔍 Technische Details

### Edge Function Code

**Bestand:** `supabase/functions/webhook-stripe/index.ts`

**Huidige implementatie:**

- Gebruikt `serve()` van Deno
- Valideert Stripe signature (maar wordt nooit bereikt)
- Gebruikt `SUPABASE_SERVICE_ROLE_KEY` voor database operaties

**Code structuur:**

```typescript
serve(async (req) => {
  // CORS preflight
  if (req.method === "OPTIONS") { ... }

  if (req.method !== "POST") { ... }

  try {
    // Initialize Supabase client
    const supabase = createClient(...)

    // Get webhook signature
    const signature = req.headers.get("stripe-signature")

    // Verify signature
    // ... rest of code
  }
})
```

### Config.toml

**Bestand:** `supabase/functions/webhook-stripe/config.toml`

**Inhoud:**

```toml
[functions.webhook-stripe]
verify_jwt = false
```

**Status:** Bestand bestaat, maar lijkt niet te werken.

---

## 🎯 Kernprobleem

**Het probleem:**
Supabase Edge Functions vereisen standaard JWT authenticatie. Zelfs met `config.toml` met `verify_jwt = false` wordt de request nog steeds geblokkeerd op platform niveau, **voordat** de Edge Function code wordt uitgevoerd.

**Bewijs:**

- `execution_id: null` - code wordt niet uitgevoerd
- `execution_time_ms: 1553` - Supabase verwerkt de request, maar blokkeert deze
- Error komt van Supabase platform, niet van onze code

---

## 🤔 Mogelijke Oorzaken

### 1. Config.toml wordt niet correct toegepast

- Misschien moet de functie op een andere manier worden gedeployed
- Misschien is de syntax verkeerd
- Misschien werkt `verify_jwt = false` niet zoals verwacht

### 2. Supabase Platform Configuratie

- Misschien is er een andere configuratie nodig in Supabase Dashboard
- Misschien moet de functie expliciet als "public" worden gemarkeerd
- Misschien is er een andere manier om JWT verificatie uit te schakelen

### 3. Deploy Probleem

- Misschien is de functie niet correct gedeployed na het toevoegen van `config.toml`
- Misschien moet de functie opnieuw worden gedeployed met een specifieke flag

### 4. Supabase Versie/Configuratie

- Misschien is er een versie mismatch
- Misschien werkt deze feature niet op de huidige Supabase versie

---

## 📋 Huidige Status

**Bestanden:**

- ✅ `supabase/functions/webhook-stripe/index.ts` - Edge Function code
- ✅ `supabase/functions/webhook-stripe/config.toml` - Config met `verify_jwt = false`
- ✅ Edge Function is gedeployed

**Webhook Configuratie:**

- ✅ Stripe webhook is geconfigureerd
- ✅ Endpoint URL: `https://wtukjbzgkimqfrotrneg.supabase.co/functions/v1/webhook-stripe`
- ✅ Events: `checkout.session.completed`, `payment_intent.payment_failed`
- ✅ Webhook secret is geconfigureerd in Supabase Edge Function Secrets

**Probleem:**

- ❌ Webhook krijgt nog steeds 401 error
- ❌ Code wordt niet uitgevoerd
- ❌ `booking_status` en `payment_status` worden niet bijgewerkt

---

## 🎯 Vraag voor Analyse

**Hoe kunnen we ervoor zorgen dat:**

1. Supabase Edge Function de webhook request accepteert zonder Authorization header?
2. De Edge Function code wordt uitgevoerd (niet meer `execution_id: null`)?
3. De `config.toml` met `verify_jwt = false` correct wordt toegepast?

**Alternatieve vragen:**

- Is er een andere manier om JWT verificatie uit te schakelen?
- Moet de functie op een andere manier worden gedeployed?
- Is er een Supabase Dashboard configuratie die we moeten aanpassen?
- Werkt `verify_jwt = false` überhaupt voor Edge Functions?

---

## 📝 Extra Informatie

**Supabase Project:**

- Project ID: `wtukjbzgkimqfrotrneg`
- Edge Function: `webhook-stripe`
- Deployment ID: `wtukjbzgkimqfrotrneg_163e8462-c53f-4418-9aad-c69eb825a580_5`

**Stripe:**

- Account: `acct_1SawKXPGGyL4Y6sQ` (connected account)
- Platform Account: `acct_1SavYePGGyQdN6sL`
- Test Mode: `livemode: false`

**Request Details:**

- Method: `POST`
- Headers: Geen Authorization header (zoals verwacht voor Stripe webhooks)
- User Agent: `Stripe/1.0 (+https://stripe.com/docs/webhooks)`
- Content Length: `4178`

---

## 🔧 Mogelijke Oplossingen om te Proberen

1. **Check Supabase Dashboard Configuratie**
   - Is er een "Public" of "No Auth" optie voor Edge Functions?
   - Moet de functie expliciet worden gemarkeerd als publiek?

2. **Deploy met Flag**
   - Probeer: `supabase functions deploy webhook-stripe --no-verify-jwt`
   - Of: `supabase functions deploy webhook-stripe --verify-jwt=false`

3. **Check Config.toml Syntax**
   - Is de syntax correct?
   - Moet het anders worden geformatteerd?

4. **Alternatieve Aanpak**
   - Gebruik een Next.js API route in plaats van Edge Function?
   - Gebruik een andere Supabase feature voor webhooks?

---

**Eindvraag:** Wat is de correcte manier om een Supabase Edge Function te configureren zodat deze webhook requests accepteert zonder Authorization header?
