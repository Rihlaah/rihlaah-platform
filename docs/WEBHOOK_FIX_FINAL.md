# Webhook 401 Fix - Finale Oplossing

## 🔍 Probleem

De Edge Function code wordt **niet uitgevoerd** (`execution_id: null`), wat betekent dat Supabase's authenticatie middleware de request blokkeert **voordat** de code wordt uitgevoerd.

**Dit betekent:**

- ❌ De code die we net hebben toegevoegd wordt niet bereikt
- ❌ Supabase blokkeert de request op platform niveau
- ❌ We moeten de Edge Function configureren om geen authenticatie te vereisen

---

## ✅ Oplossing: Voeg SUPABASE_ANON_KEY toe als Secret

Supabase Edge Functions kunnen worden geconfigureerd om geen authenticatie te vereisen, maar we moeten de anon key als environment variable toevoegen zodat de code deze kan valideren.

### Stap 1: Voeg SUPABASE_ANON_KEY toe aan Edge Function Secrets

**Ga naar:**

- Supabase Dashboard → Edge Functions → `webhook-stripe` → Settings → Secrets

**Voeg toe:**

- **Name:** `SUPABASE_ANON_KEY`
- **Value:** Je Supabase anon key (uit Settings → API → Project API keys → anon)

**Save**

---

### Stap 2: Deploy de Edge Function opnieuw

**De Edge Function code is al aangepast** om de `apikey` query parameter te valideren. Nu moeten we de functie opnieuw deployen:

```bash
# In je terminal, vanuit de project root
supabase functions deploy webhook-stripe
```

**Of via Supabase Dashboard:**

- Edge Functions → `webhook-stripe` → Code tab
- Klik op "Deploy" of "Save"

---

### Stap 3: Test de Webhook

1. **Maak een nieuwe test boeking**
2. **Check Supabase Edge Function Logs:**
   - Ga naar: Edge Functions → `webhook-stripe` → Logs
   - Je zou nu logs moeten zien (niet meer `execution_id: null`)
3. **Check Stripe Dashboard:**
   - Webhooks → Je webhook → Recent events
   - Status moet nu "Success" zijn (200 OK)
4. **Check Database:**
   - `booking_status` moet `'confirmed'` zijn
   - `payment_status` moet `'paid'` zijn

---

## 🔒 Beveiliging

**Waarom is dit veilig?**

- ✅ Stripe signature verificatie valideert dat de request echt van Stripe komt
- ✅ Anon key validatie voorkomt ongeautoriseerde calls
- ✅ Database operaties gebruiken service_role key (veilig)
- ✅ Webhook secret voorkomt ongeautoriseerde calls

**De beveiliging bestaat uit meerdere lagen:**

1. **Anon key validatie** - Alleen requests met correcte anon key worden geaccepteerd
2. **Stripe signature verificatie** - Alleen requests met geldige Stripe signature worden verwerkt
3. **Service role key** - Database operaties gebruiken service_role key (veilig)

---

## 📝 Samenvatting

**Probleem:** Supabase blokkeert webhook requests voordat code wordt uitgevoerd
**Oplossing:**

1. Voeg `SUPABASE_ANON_KEY` toe als Edge Function Secret
2. Deploy Edge Function opnieuw
3. Code valideert nu `apikey` query parameter tegen anon key
   **Waarom:** Anon key validatie + Stripe signature = veilige webhook handler
