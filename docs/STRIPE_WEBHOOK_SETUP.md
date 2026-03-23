# Stripe Webhook Setup Instructies

## 🔍 Analyse: Waar haalt de code de webhook secret vandaan?

### Code Analyse

**Bestand:** `supabase/functions/webhook-stripe/index.ts` (regel 56)

```typescript
const webhookSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET');
```

**Conclusie:**

- ✅ De Edge Function gebruikt `Deno.env.get()` - dit leest uit **Supabase Edge Function Secrets**
- ❌ `.env.local` wordt **NIET** gebruikt door Supabase Edge Functions
- `.env.local` is alleen voor Next.js API routes (server-side), niet voor Edge Functions

### Waar moet de secret staan?

| Locatie                            | Gebruikt door               | Voor                                         |
| ---------------------------------- | --------------------------- | -------------------------------------------- |
| `.env.local`                       | Next.js API routes          | Lokaal development (Next.js)                 |
| **Supabase Edge Function Secrets** | **Supabase Edge Functions** | **Productie & Development (Edge Functions)** |

**⚠️ BELANGRIJK:** De webhook secret moet in **Supabase Edge Function Secrets** staan, niet in `.env.local`!

---

## 📋 Stap-voor-stap: Stripe Webhook Configureren

### Stap 1: Verwijder Lokale Webhook (Stripe CLI)

De webhook die je via Stripe CLI hebt aangemaakt is alleen voor **lokale development**. Deze moet je verwijderen of negeren voor productie.

**Stripe CLI webhook:**

- ✅ Handig voor lokale development/testing
- ❌ Werkt niet voor productie (alleen op je MacBook)
- ❌ Gebruikt een andere secret dan productie

**Actie:** Je kunt de lokale webhook laten staan voor development, maar je hebt een **aparte productie webhook** nodig.

---

### Stap 2: Maak Productie Webhook in Stripe Dashboard

1. **Ga naar Stripe Dashboard:**
   - Login op https://dashboard.stripe.com
   - Selecteer je **platform account** (niet de connected account)

2. **Navigeer naar Webhooks:**
   - Ga naar **Developers** → **Webhooks**
   - Klik op **"Add endpoint"** of **"+ Add"**

3. **Configureer Endpoint URL:**
   - **Endpoint URL:** `https://[your-project-id].supabase.co/functions/v1/webhook-stripe`
     - Vervang `[your-project-id]` met je Supabase project ID
     - Voorbeeld: `https://wtukjbzgkimqfrotrneg.supabase.co/functions/v1/webhook-stripe`
   - **Beschrijving (optioneel):** "Rihlaah Booking Webhook"

4. **Selecteer Events:**
   - ✅ `checkout.session.completed` - **VERPLICHT** (voor betaling success)
   - ✅ `payment_intent.payment_failed` - Aanbevolen (voor failed payments)
   - Optioneel: `charge.refunded` (als je refunds wilt afhandelen)

5. **Klik op "Add endpoint"**

6. **Kopieer Signing Secret:**
   - Na het aanmaken van de webhook, klik op de webhook in de lijst
   - Klik op **"Reveal"** naast **"Signing secret"**
   - Kopieer de secret (begint met `whsec_...`)
   - **⚠️ BELANGRIJK:** Dit is een andere secret dan je lokale Stripe CLI secret!

---

### Stap 3: Zet Webhook Secret in Supabase Edge Function Secrets

1. **Ga naar Supabase Dashboard:**
   - Login op https://supabase.com/dashboard
   - Selecteer je project

2. **Navigeer naar Edge Functions:**
   - Ga naar **Edge Functions** in het linker menu
   - Klik op **"webhook-stripe"** (of maak deze aan als deze niet bestaat)

3. **Ga naar Settings:**
   - Klik op **"Settings"** tab
   - Scroll naar **"Secrets"** sectie

4. **Voeg Secret Toe:**
   - Klik op **"Add new secret"** of **"+ Add secret"**
   - **Name:** `STRIPE_WEBHOOK_SECRET`
   - **Value:** Plak de signing secret die je hebt gekopieerd uit Stripe (begint met `whsec_...`)
   - Klik op **"Save"** of **"Add"**

5. **Verifieer:**
   - Check of `STRIPE_WEBHOOK_SECRET` nu in de lijst staat
   - De waarde moet beginnen met `whsec_...`

---

### Stap 4: Deploy Edge Function (als nodig)

Als je de Edge Function nog niet hebt gedeployed:

```bash
# In de terminal, vanuit je project root
supabase functions deploy webhook-stripe
```

**Of via Supabase Dashboard:**

- Ga naar Edge Functions → webhook-stripe
- Klik op "Deploy" of gebruik de CLI

---

### Stap 5: Test Webhook

1. **Maak een Test Boeking:**
   - Maak een nieuwe boeking via de frontend
   - Betaal met test mode in Stripe

2. **Check Stripe Dashboard:**
   - Ga naar **Developers** → **Webhooks**
   - Klik op je webhook endpoint
   - Scroll naar **"Recent events"**
   - Je zou een `checkout.session.completed` event moeten zien

3. **Check Supabase Logs:**
   - Ga naar Supabase Dashboard → Edge Functions → webhook-stripe → Logs
   - Je zou logs moeten zien van de webhook call
   - Check voor errors

4. **Verifieer Database:**
   - Check of `booking_status` is bijgewerkt naar `'confirmed'`
   - Check of `payment_status` is bijgewerkt naar `'paid'`

---

## 🔧 Troubleshooting

### Probleem: Webhook wordt niet ontvangen

**Check:**

1. ✅ Is de webhook endpoint URL correct? (moet eindigen op `/functions/v1/webhook-stripe`)
2. ✅ Is de Edge Function gedeployed?
3. ✅ Zijn de events correct geselecteerd in Stripe?
4. ✅ Gebruik je de **platform account** (niet connected account) voor webhook configuratie?

### Probleem: "Webhook secret not configured"

**Oplossing:**

- Check of `STRIPE_WEBHOOK_SECRET` in Supabase Edge Function Secrets staat
- Check of de waarde correct is (moet beginnen met `whsec_...`)
- Redeploy de Edge Function na het toevoegen van de secret

### Probleem: "Invalid webhook signature"

**Oplossing:**

- Verifieer dat je de **juiste** signing secret gebruikt (uit Stripe Dashboard, niet uit Stripe CLI)
- Check of de secret correct is gekopieerd (geen extra spaties)
- Verifieer dat je de secret van de **juiste webhook endpoint** gebruikt

### Probleem: Webhook events worden niet getriggerd

**Check:**

1. Gebruik je **test mode** of **live mode** in Stripe?
2. Zijn de events geselecteerd in de webhook configuratie?
3. Worden de events getriggerd in Stripe Dashboard? (check "Recent events")

---

## 📝 Samenvatting

### Wat je moet doen:

1. ✅ **Verwijder NIET** de lokale webhook (handig voor development)
2. ✅ **Maak een NIEUWE webhook** in Stripe Dashboard voor productie
3. ✅ **Kopieer de signing secret** uit Stripe Dashboard (niet uit Stripe CLI)
4. ✅ **Zet de secret** in Supabase Edge Function Secrets (niet in `.env.local`)
5. ✅ **Deploy de Edge Function** (als nodig)
6. ✅ **Test** met een nieuwe boeking

### Belangrijke verschillen:

| Aspect             | Lokale (Stripe CLI)         | Productie (Stripe Dashboard)                                |
| ------------------ | --------------------------- | ----------------------------------------------------------- |
| **Endpoint**       | `localhost:3000`            | `https://[project].supabase.co/functions/v1/webhook-stripe` |
| **Secret**         | `whsec_...` (CLI)           | `whsec_...` (Dashboard - **ANDERE** secret!)                |
| **Locatie Secret** | `.env.local` (voor Next.js) | **Supabase Edge Function Secrets**                          |
| **Gebruik**        | Development/testing         | Productie                                                   |

---

## ⚠️ Belangrijk

- **Twee verschillende secrets:** De Stripe CLI secret en de Stripe Dashboard secret zijn **verschillend**!
- **Twee verschillende webhooks:** Je hebt een lokale webhook (voor development) en een productie webhook (voor live)
- **Supabase Edge Functions lezen NIET uit `.env.local`:** Ze gebruiken alleen Supabase Edge Function Secrets
