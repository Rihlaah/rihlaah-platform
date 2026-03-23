# Stripe Event Destination Setup - Stap voor Stap

## 📋 Wat je moet kiezen in Stripe Dashboard

### Stap 1: Selecteer Account Type

**Kies:** ✅ **"Connected and v2 accounts"**

**Waarom:**

- Rihlaah gebruikt **Stripe Connect** (connected accounts voor organisaties)
- Betalingen worden gedaan via de **connected account** van de organisatie (niet via het platform account)
- Webhook events worden getriggerd op de connected account, niet op het platform account
- Daarom moet de webhook luisteren naar events van connected accounts

**Niet kiezen:** ❌ "Your account" (dit is alleen voor platform-level events)

---

### Stap 2: Selecteer Events

**Kies de volgende events:**

#### Verplicht:

1. ✅ **`checkout.session.completed`**
   - Wordt getriggerd wanneer een betaling succesvol is afgerond
   - **Dit is de belangrijkste event** voor het updaten van booking status

#### Aanbevolen:

2. ✅ **`payment_intent.payment_failed`**
   - Wordt getriggerd wanneer een betaling faalt
   - Handig voor error handling en notificaties

#### Optioneel (voor later):

3. ⚪ **`charge.refunded`** (optioneel)
   - Als je refunds wilt afhandelen in de toekomst

**Hoe te vinden:**

- Klik op de tab **"All events"** (niet "Suggested")
- Zoek in de search bar: `checkout.session.completed`
- Zoek ook: `payment_intent.payment_failed`
- Vink beide events aan

**Of via categorieën:**

- Scroll naar **"Checkout"** categorie → vink `checkout.session.completed` aan
- Scroll naar **"Payment Intents"** categorie → vink `payment_intent.payment_failed` aan

---

### Stap 3: API Version

**Laat staan:** De standaard API version (bijv. `2025-11-17.clover`) is prima.

**Waarom:**

- De Edge Function code is compatibel met deze API version
- Geen aanpassingen nodig

---

### Stap 4: Klik op "Continue"

Na het selecteren van de events, klik op de **"Continue"** knop rechtsonder.

---

## 📝 Volgende Stappen (na "Continue")

### Stap 5: Kies Destination Type

**Kies:** ✅ **"Webhook endpoint"**

**Waarom:**

- Je wilt events naar je Supabase Edge Function sturen
- Dit is een webhook endpoint (niet een cloud service zoals AWS SQS, etc.)

---

### Stap 6: Configureer Webhook Endpoint

**Endpoint URL:**

```
https://[your-project-id].supabase.co/functions/v1/webhook-stripe
```

**Vervang `[your-project-id]` met je Supabase project ID:**

- Ga naar Supabase Dashboard → Settings → General
- Kopieer je "Reference ID" (bijv. `wtukjbzgkimqfrotrneg`)
- Voorbeeld: `https://wtukjbzgkimqfrotrneg.supabase.co/functions/v1/webhook-stripe`

**Beschrijving (optioneel):**

```
Rihlaah Booking Webhook
```

---

### Stap 7: Kopieer Signing Secret

Na het aanmaken van de webhook:

1. Klik op de webhook in de lijst
2. Scroll naar **"Signing secret"**
3. Klik op **"Reveal"** of **"Click to reveal"**
4. Kopieer de secret (begint met `whsec_...`)
5. **⚠️ BELANGRIJK:** Dit is een **andere** secret dan je Stripe CLI secret!

---

### Stap 8: Zet Secret in Supabase

1. Ga naar Supabase Dashboard → Edge Functions → webhook-stripe → Settings → Secrets
2. Voeg toe: `STRIPE_WEBHOOK_SECRET` = (de secret die je net hebt gekopieerd)
3. Save

---

## ✅ Checklist

- [ ] Account type: **"Connected and v2 accounts"** geselecteerd
- [ ] Event: **`checkout.session.completed`** geselecteerd
- [ ] Event: **`payment_intent.payment_failed`** geselecteerd (aanbevolen)
- [ ] Destination type: **"Webhook endpoint"** gekozen
- [ ] Endpoint URL: Correct Supabase URL ingevuld
- [ ] Signing secret gekopieerd uit Stripe Dashboard
- [ ] Secret gezet in Supabase Edge Function Secrets
- [ ] Edge Function gedeployed (als nodig)

---

## 🔍 Waarom "Connected and v2 accounts"?

**Stripe Connect Flow:**

1. Organisatie heeft een **connected account** (via Stripe Connect onboarding)
2. Checkout session wordt aangemaakt op de **connected account** (`stripeAccount: organisation.stripe_account_id`)
3. Betaling wordt gedaan op de **connected account**
4. Webhook events worden getriggerd op de **connected account**
5. Daarom moet de webhook luisteren naar events van **connected accounts**

**Als je "Your account" kiest:**

- ❌ Webhook ontvangt alleen events van het platform account
- ❌ Events van connected accounts worden niet ontvangen
- ❌ Booking status wordt niet bijgewerkt

---

## 🚨 Belangrijk

- **Twee verschillende secrets:** Stripe CLI secret ≠ Stripe Dashboard secret
- **Twee verschillende webhooks:** Lokale (CLI) ≠ Productie (Dashboard)
- **Account type:** Moet "Connected and v2 accounts" zijn voor Stripe Connect
