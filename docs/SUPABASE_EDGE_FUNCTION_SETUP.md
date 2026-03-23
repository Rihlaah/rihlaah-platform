# Supabase Edge Function Setup voor Cronjob

## ⚠️ BELANGRIJKE UPDATE

**Supabase Edge Function Scheduler via `config.toml` werkt NIET op Free Tier.**

De "Crons" tab is niet beschikbaar in het Supabase Dashboard op Free Tier, waardoor de `config.toml` cron scheduler niet wordt geactiveerd.

**HUIDIGE OPLOSSING**: We gebruiken **GitHub Actions** als scheduler.

- Zie: `.github/workflows/update-pilgrim-status-cronjob.yml`
- Zie ook: `GITHUB-ACTIONS-CRONJOB-PLAN.md` voor volledige setup instructies

**Deze documentatie blijft behouden voor:**

- Referentie voor toekomstige upgrades naar betaalde tiers
- Documentatie van de originele aanpak
- Als Supabase Edge Function Scheduler beschikbaar wordt op Free Tier

---

## 📋 Overzicht (Originele Aanpak - Niet Actief op Free Tier)

De originele aanpak gebruikte Supabase Edge Functions met de ingebouwde **Edge Function Scheduler** voor de cronjob. Dit heeft de volgende voordelen:

- ✅ Volledig binnen Supabase ecosysteem
- ❌ Werkt **NIET** op Free Tier (alleen op betaalde tiers)
- ✅ Geen pg_cron of externe services nodig
- ✅ Eenvoudige configuratie via `config.toml`
- ✅ Directe toegang tot Supabase database
- ✅ Betere performance (runt dichter bij de database)

---

## 🎯 Supabase Edge Function Scheduler (Aanbevolen)

Supabase heeft een ingebouwde scheduler voor Edge Functions die werkt via `config.toml`. Dit is de officiële, moderne manier om scheduled tasks te draaien.

### Stap 1: Installeer Supabase CLI (als je die nog niet hebt)

```bash
npm install -g supabase
# Of via Homebrew (macOS)
brew install supabase/tap/supabase
```

### Stap 2: Login bij Supabase

```bash
supabase login
```

### Stap 3: Link je project

```bash
supabase link --project-ref your-project-ref
```

Je project ref vind je in Supabase Dashboard → Settings → General → Reference ID

### Stap 4: Edge Function is al aangemaakt

De Edge Function staat al in: `supabase/functions/update-pilgrim-status/`

### Stap 5: Configureer het Cron Schedule

⚠️ **LET OP**: Het `config.toml` bestand is **GEARCHIVEERD** en wordt momenteel **NIET gebruikt** op Free Tier.

Het originele schedule was:

- **Schedule**: `"1 23 * * *"` (dagelijks om 23:01 UTC = 00:01 CET winter, 01:01 CEST zomer)

Zie `supabase/functions/update-pilgrim-status/config.toml` voor de gearchiveerde configuratie.

### Stap 6: Deploy Edge Function

```bash
supabase functions deploy update-pilgrim-status
```

⚠️ **BELANGRIJK**: Na deployment zal de cron scheduler **NIET automatisch** worden geactiveerd op Free Tier. Je zult de "Crons" tab niet zien in het Supabase Dashboard.

**Huidige Oplossing**: Gebruik GitHub Actions workflow (zie `GITHUB-ACTIONS-CRONJOB-PLAN.md`)

---

## ✅ Verificatie

Na deployment:

1. Check Supabase Dashboard → Edge Functions → update-pilgrim-status
2. Check de logs na de eerste run (volgende dag om 00:01 Europe/Amsterdam)
3. Check `pilgrim_status_updates_log` tabel voor updates

---

## 🔧 Edge Function Implementatie

De Edge Function zal:

1. Direct de database functie `get_pilgrims_with_trip_windows()` aanroepen
2. Status updates uitvoeren
3. Logging toevoegen aan `pilgrim_status_updates_log`

**Voordelen**:

- Geen HTTP calls tussen services nodig
- Directe database toegang
- Betere error handling
- Logging binnen Supabase

---

## 📝 Volgende Stappen

1. Check of `pg_cron` en `pg_net` beschikbaar zijn in je Supabase project
2. Als ja: gebruik Optie 1 (Database Cron)
3. Als nee: gebruik Optie 2 (Externe Cron)
4. Implementeer de Edge Function
5. Test en deploy
