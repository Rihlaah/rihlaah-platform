# Supabase Edge Function Setup voor Cronjob

## 📋 Overzicht

We gebruiken Supabase Edge Functions met de ingebouwde **Edge Function Scheduler** voor de cronjob. Dit heeft de volgende voordelen:
- ✅ Volledig binnen Supabase ecosysteem
- ✅ Werkt op alle tiers (inclusief Free Tier)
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

Het `config.toml` bestand is al aangemaakt met het juiste schedule:
- **Schedule**: `"1 23 * * *"` (dagelijks om 23:01 UTC = 00:01 CET winter, 01:01 CEST zomer)

### Stap 6: Deploy Edge Function

```bash
supabase functions deploy update-pilgrim-status
```

**Dat is alles!** Supabase zorgt automatisch dat de functie dagelijks wordt uitgevoerd volgens het schedule in `config.toml`.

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

