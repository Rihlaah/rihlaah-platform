# Fix: Webhook 401 Unauthorized Error

## 🔍 Probleem Geïdentificeerd

**Error:** `401 Unauthorized - Missing authorization header`

**Oorzaak:**

- Supabase Edge Functions vereisen standaard een `Authorization` header
- Stripe webhooks sturen **geen** Authorization header mee
- Supabase's ingebouwde authenticatie middleware blokkeert de request voordat de code wordt uitgevoerd

**Bewijs:**

- Webhook wordt ontvangen (invocations zijn zichtbaar)
- Maar krijgt 401 error voordat de code wordt uitgevoerd
- Geen logs in Edge Function (code wordt niet bereikt)

---

## ✅ Oplossing: Gebruik Anon Key in Webhook URL

Supabase Edge Functions kunnen worden aangeroepen met de **anon key** in plaats van een Authorization header. Dit maakt de functie publiek toegankelijk, maar beveiligd via Stripe signature verificatie.

### Stap 1: Update Webhook URL in Stripe

**Huidige URL (verkeerd):**

```
https://wtukjbzgkimqfrotrneg.supabase.co/functions/v1/webhook-stripe
```

**Nieuwe URL (correct):**

```
https://wtukjbzgkimqfrotrneg.supabase.co/functions/v1/webhook-stripe?apikey=YOUR_ANON_KEY
```

**Of met Authorization header in URL (alternatief):**

```
https://wtukjbzgkimqfrotrneg.supabase.co/functions/v1/webhook-stripe
```

En voeg in Stripe Dashboard een custom header toe:

- Header name: `Authorization`
- Header value: `Bearer YOUR_ANON_KEY`

**Maar:** Stripe webhooks ondersteunen geen custom headers, dus we moeten de query parameter methode gebruiken.

---

### Stap 2: Vind je Supabase Anon Key

**Ga naar:**

- Supabase Dashboard → Settings → API
- Scroll naar **"Project API keys"**
- Kopieer de **"anon"** key (niet de "service_role" key!)
- Deze begint meestal met `eyJ...`

---

### Stap 3: Update Webhook URL in Stripe Dashboard

1. **Ga naar Stripe Dashboard:**
   - Developers → Webhooks
   - Klik op je webhook endpoint

2. **Klik op "Edit" of het potlood icoon**

3. **Update Endpoint URL:**
   - **Oud:** `https://wtukjbzgkimqfrotrneg.supabase.co/functions/v1/webhook-stripe`
   - **Nieuw:** `https://wtukjbzgkimqfrotrneg.supabase.co/functions/v1/webhook-stripe?apikey=YOUR_ANON_KEY`
   - Vervang `YOUR_ANON_KEY` met je anon key uit Supabase

4. **Save**

---

### Stap 4: Update Edge Function Code (Optioneel - voor extra beveiliging)

Je kunt de Edge Function code aanpassen om expliciet de anon key te accepteren, maar dit is niet strikt nodig als je de query parameter gebruikt.

**Alternatief:** Als je de anon key niet in de URL wilt, kun je de Edge Function aanpassen om de anon key te gebruiken voor de Supabase client:

```typescript
// In plaats van service_role, gebruik anon key voor webhook
const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_ANON_KEY')!, // Gebruik anon key
);
```

**Maar:** Dit werkt niet voor database operaties die service_role nodig hebben. De huidige implementatie met service_role is correct.

---

## 🎯 Aanbevolen Oplossing

**Gebruik de query parameter methode:**

1. ✅ Update webhook URL in Stripe met `?apikey=YOUR_ANON_KEY`
2. ✅ De Edge Function code blijft hetzelfde (gebruikt service_role voor database)
3. ✅ Supabase accepteert de request omdat anon key wordt meegegeven
4. ✅ Stripe signature verificatie blijft de beveiliging

---

## 🔒 Beveiliging

**Waarom is dit veilig?**

- ✅ Stripe signature verificatie valideert dat de request echt van Stripe komt
- ✅ Anon key geeft alleen toegang tot de Edge Function, niet tot de database
- ✅ Database operaties gebruiken service_role key (veilig)
- ✅ Webhook secret voorkomt ongeautoriseerde calls

**Dit is de standaard manier om webhooks te beveiligen in Supabase.**

---

## 📝 Samenvatting

**Probleem:** 401 Unauthorized - Supabase vereist Authorization header
**Oplossing:** Voeg `?apikey=YOUR_ANON_KEY` toe aan webhook URL in Stripe
**Waarom:** Anon key maakt functie publiek toegankelijk, maar Stripe signature blijft beveiliging
**Actie:** Update webhook URL in Stripe Dashboard met anon key als query parameter
