# Stap 4: Supabase Edge Function Scheduler Setup

## ⚠️ BELANGRIJKE UPDATE

**Supabase Edge Function Scheduler via `config.toml` werkt NIET op Free Tier.**

De "Crons" tab is niet beschikbaar in het Supabase Dashboard op Free Tier, waardoor de `config.toml` cron scheduler niet wordt geactiveerd.

**HUIDIGE OPLOSSING**: We gebruiken **GitHub Actions** als scheduler.

- ✅ Zie: `.github/workflows/update-pilgrim-status-cronjob.yml`
- ✅ Zie ook: `GITHUB-ACTIONS-CRONJOB-PLAN.md` voor volledige setup instructies
- ✅ Status: Actief en werkend

**Deze documentatie blijft behouden voor:**

- Referentie voor toekomstige upgrades naar betaalde tiers
- Documentatie van de originele aanpak
- Als Supabase Edge Function Scheduler beschikbaar wordt op Free Tier

---

## 📋 Overzicht (Originele Aanpak - Niet Actief op Free Tier)

De originele aanpak gebruikte de **Supabase Edge Function Scheduler** (niet pg_cron!). Dit is de officiële, moderne manier om scheduled tasks te draaien, maar werkt **NIET op Free Tier** (alleen op betaalde tiers).

---

## ✅ Stap 4.1: Check of Edge Function bestaat

**Doel**: Verifiëren dat de Edge Function al is aangemaakt.

**Actie**:

1. Check of de folder `supabase/functions/update-pilgrim-status/` bestaat
2. Check of `index.ts` en `config.toml` bestaan

**Verwachte structuur**:

```
supabase/
  functions/
    update-pilgrim-status/
      index.ts          # Edge Function code
      config.toml       # Cron schedule configuratie
```

---

## ⚙️ Stap 4.2: Check config.toml

**Doel**: Verifiëren dat het cron schedule correct is geconfigureerd.

**Actie**:

1. Open `supabase/functions/update-pilgrim-status/config.toml`
2. Check of het schedule correct is:
   ```toml
   [crons.update-pilgrim-status-daily]
   schedule = "1 23 * * *"
   ```

**Uitleg**:

- `"1 23 * * *"` = Dagelijks om 23:01 UTC
- = 00:01 CET (wintertijd)
- = 01:01 CEST (zomertijd)

**Als je een andere tijd wilt**:

- Pas de cron syntax aan in `config.toml`
- Cron syntax: `minuut uur dag maand dag-van-week`
- Voor 00:01 Europe/Amsterdam (winter): `"1 23 * * *"` (aanbevolen)
- Voor 00:01 Europe/Amsterdam (zomer): `"1 22 * * *"` (maar dit werkt niet in winter)

---

## 🔧 Stap 4.3: Installeer Supabase CLI (als nodig)

**Doel**: Zorg dat Supabase CLI is geïnstalleerd.

**Actie**:

```bash
# Check of Supabase CLI is geïnstalleerd
supabase --version

# Als niet geïnstalleerd:
npm install -g supabase
# Of via Homebrew (macOS):
brew install supabase/tap/supabase
```

---

## 🔐 Stap 4.4: Login en Link Project

**Doel**: Verbind Supabase CLI met je project.

**Actie**:

1. **Login bij Supabase**:

   ```bash
   supabase login
   ```

   - Dit opent een browser voor authenticatie
   - Volg de instructies in de browser

2. **Link je project**:

   ```bash
   supabase link --project-ref your-project-ref
   ```

   - Vervang `your-project-ref` met je Project Reference ID
   - Je Project Reference ID vind je in: Supabase Dashboard → Settings → General → Reference ID

**Verwachte output**:

```
✅ Linked to project your-project-ref
```

---

## 🚀 Stap 4.5: Deploy Edge Function

**Doel**: Deploy de Edge Function naar Supabase.

**Actie**:

```bash
supabase functions deploy update-pilgrim-status
```

**Verwachte output**:

```
Deploying function update-pilgrim-status...
✅ Function update-pilgrim-status deployed successfully
```

**Belangrijk**:

- ⚠️ De `config.toml` wordt automatisch meegedeployed, maar de cron scheduler wordt **NIET geactiveerd op Free Tier**
- ⚠️ Je zult de "Crons" tab **NIET zien** in het Supabase Dashboard op Free Tier
- ✅ **Huidige Oplossing**: Gebruik GitHub Actions workflow (zie `GITHUB-ACTIONS-CRONJOB-PLAN.md`)

---

## ✅ Stap 4.6: Verificatie

**Doel**: Verifiëren dat alles correct is geconfigureerd.

**Actie**:

1. **Check in Supabase Dashboard**:
   - Ga naar: Supabase Dashboard → Edge Functions → update-pilgrim-status
   - Check of de functie zichtbaar is
   - Check de "Crons" tab om het schedule te zien

2. **Test handmatig** (optioneel):

   ```bash
   # Test de Edge Function handmatig
   curl -X POST \
     -H "Authorization: Bearer YOUR_SERVICE_ROLE_KEY" \
     https://YOUR_PROJECT_REF.supabase.co/functions/v1/update-pilgrim-status
   ```

   - Vervang `YOUR_SERVICE_ROLE_KEY` met je Service Role Key
   - Vervang `YOUR_PROJECT_REF` met je Project Reference ID

3. **Check logs**:
   - Ga naar: Supabase Dashboard → Edge Functions → update-pilgrim-status → Logs
   - Check of er geen errors zijn

4. **Check database**:
   ```sql
   -- Check of er updates zijn gelogd
   SELECT
     user_id,
     organisatie_id,
     oude_status,
     nieuwe_status,
     reden,
     update_type,
     created_at
   FROM pilgrim_status_updates_log
   WHERE update_type = 'cronjob'
   ORDER BY created_at DESC
   LIMIT 10;
   ```

---

## 📅 Wanneer draait de cronjob?

De cronjob draait automatisch:

- **Dagelijks om 23:01 UTC**
- = **00:01 CET** (wintertijd, UTC+1)
- = **01:01 CEST** (zomertijd, UTC+2)

**Let op**: Er is 1 uur verschil tussen winter en zomer. Als je exact 00:01 Europe/Amsterdam wilt in beide seizoenen, moet je handmatig aanpassen bij tijdswisseling, of accepteer het 1 uur verschil in zomer.

---

## 🔧 Troubleshooting

### Edge Function wordt niet uitgevoerd

- Check of de functie correct is gedeployed
- Check of `config.toml` correct is geconfigureerd
- Check Edge Function logs in Supabase Dashboard

### Edge Function geeft errors

- Check Edge Function logs in Supabase Dashboard
- Check of Service Role Key correct is geconfigureerd in de Edge Function
- Check of de database functie `get_pilgrims_with_trip_windows` bestaat

### Cron schedule werkt niet

- Check of `config.toml` correct is geconfigureerd
- Check of de functie is gedeployed na wijzigingen aan `config.toml`
- Check Supabase Dashboard → Edge Functions → Crons tab

---

## ✅ Checklist

Na het voltooien van alle stappen:

- [ ] Supabase CLI is geïnstalleerd
- [ ] Je bent ingelogd bij Supabase CLI
- [ ] Project is gelinkt
- [ ] Edge Function is gedeployed
- [ ] `config.toml` is correct geconfigureerd
- [ ] Cron schedule is zichtbaar in Supabase Dashboard
- [ ] Handmatige test is succesvol (optioneel)
- [ ] Edge Function logs tonen geen errors

---

## 📚 Volgende Stappen

Na het voltooien van deze setup:

1. De cronjob draait automatisch dagelijks om 00:01 Europe/Amsterdam
2. Check regelmatig de logs om te verifiëren dat alles werkt
3. Monitor `pilgrim_status_updates_log` voor status updates
