# Profile Completion Reminder Flow - Setup Instructies

## 📋 Overzicht

Deze reminder flow stuurt automatisch herinneringsmails naar klanten die hun profiel nog niet hebben ingevuld. De flow bestaat uit:

1. **Database migratie** - Tracking kolommen voor verzonden reminders
2. **Email template** - `ProfileCompletionReminderEmail.tsx`
3. **Edge Function** - `cron-reminders` (verwerkt tokens en verstuurt reminders)
4. **Interne API route** - `/api/internal/send-profile-reminder` (verstuurt de emails)
5. **GitHub Actions workflow** - Dagelijkse trigger om 09:00 UTC

---

## 🔐 Secrets Configuratie

### 1. Supabase Dashboard (Edge Function Environment Variables)

Ga naar: **Supabase Dashboard → Edge Functions → `cron-reminders` → Settings → Secrets**

Voeg de volgende environment variables toe:

| Variable Name               | Waarde                               | Beschrijving                                                                                                                 |
| --------------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| `CRON_SECRET`               | `[Genereer een willekeurige string]` | Secret token voor authenticatie van GitHub Actions requests. Gebruik een lange, willekeurige string (minimaal 32 karakters). |
| `SUPABASE_URL`              | `https://[PROJECT_REF].supabase.co`  | Je Supabase project URL (meestal al ingesteld)                                                                               |
| `SUPABASE_SERVICE_ROLE_KEY` | `[Je service role key]`              | Service role key voor database queries (meestal al ingesteld)                                                                |
| `SITE_URL`                  | `https://app.rihlaah.com`            | Base URL van je Next.js applicatie (voor completion links)                                                                   |
| `NEXT_PUBLIC_SITE_URL`      | `https://app.rihlaah.com`            | Alternatief voor SITE_URL (fallback)                                                                                         |
| `ADMIN_SECRET`              | `[Zelfde als in Next.js]`            | Secret voor interne API authenticatie (moet overeenkomen met Next.js `ADMIN_SECRET`)                                         |

**⚠️ Belangrijk:**

- `CRON_SECRET` moet **exact hetzelfde** zijn als de `CRON_SECRET` in GitHub Secrets (zie hieronder)
- Gebruik een **sterke, willekeurige string** voor `CRON_SECRET` (bijv. gegenereerd met `openssl rand -hex 32`)

---

### 2. GitHub Repository Secrets

Ga naar: **GitHub Repository → Settings → Secrets and variables → Actions → New repository secret**

Voeg de volgende secrets toe:

| Secret Name            | Waarde                               | Beschrijving                                                                                      |
| ---------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------- |
| `SUPABASE_PROJECT_REF` | `[Je Supabase Project Reference ID]` | Vind je in: Supabase Dashboard → Settings → General → Reference ID (bijv. `wtukjbzgkimqfrotrneg`) |
| `CRON_SECRET`          | `[Zelfde als in Supabase]`           | **Exact hetzelfde** als de `CRON_SECRET` in Supabase Edge Function secrets                        |

**⚠️ Belangrijk:**

- `CRON_SECRET` moet **exact overeenkomen** met de waarde in Supabase Edge Function secrets
- `SUPABASE_PROJECT_REF` is je project reference ID (niet je project URL)

---

## 🚀 Deployment Stappen

### Stap 1: Database Migratie

De migratie wordt automatisch uitgevoerd wanneer je de Supabase migratie draait:

```bash
# Via Supabase CLI (als je die gebruikt)
supabase db push

# Of handmatig via Supabase Dashboard → SQL Editor
# Kopieer en plak de inhoud van: supabase/migrations/20251221_add_reminder_columns_to_tokens.sql
```

**Verificatie:**

```sql
-- Check of kolommen zijn toegevoegd
SELECT column_name, data_type, column_default
FROM information_schema.columns
WHERE table_name = 'booking_completion_tokens'
  AND column_name LIKE 'reminder_%';
```

### Stap 2: Deploy Edge Function

```bash
# Via Supabase CLI
supabase functions deploy cron-reminders

# Of via Supabase Dashboard → Edge Functions → Deploy
```

**Verificatie:**

- Test de Edge Function handmatig met een curl request:

```bash
curl -X POST \
  -H "Authorization: Bearer YOUR_CRON_SECRET" \
  -H "Content-Type: application/json" \
  "https://YOUR_PROJECT_REF.supabase.co/functions/v1/cron-reminders"
```

### Stap 3: Configureer Secrets

Zie sectie "Secrets Configuratie" hierboven.

### Stap 4: Test GitHub Actions Workflow

1. Ga naar: **GitHub Repository → Actions → "Trigger Profile Completion Reminders"**
2. Klik op **"Run workflow"** (workflow_dispatch trigger)
3. Controleer de logs om te zien of de Edge Function correct wordt aangeroepen

---

## 📧 Email Template Details

### Urgentie Niveaus

| Conditie   | Onderwerp                     | Urgentie Tekst                  |
| ---------- | ----------------------------- | ------------------------------- |
| `< 24 uur` | "URGENT: Link verloopt bijna" | "Nog minder dan 24 uur"         |
| `< 48 uur` | "Actie vereist"               | "Link verloopt binnen 2 dagen"  |
| `Anders`   | "Herinnering"                 | "We wachten nog op je gegevens" |

### Reminder Timing

| Reminder Type | Trigger Conditie                                 | Prioriteit |
| ------------- | ------------------------------------------------ | ---------- |
| **24u**       | `nu + 24u >= expires_at` && `!reminder_24h_sent` | **Hoogst** |
| **48u**       | `nu + 48u >= expires_at` && `!reminder_48h_sent` | Hoog       |
| **14d**       | `created_at < nu - 14d` && `!reminder_14d_sent`  | Medium     |
| **7d**        | `created_at < nu - 7d` && `!reminder_7d_sent`    | Laag       |

**Belangrijk:** Alleen **één reminder per token** wordt verstuurd per run (prioriteit: 24h > 48h > 14d > 7d).

---

## 🔍 Monitoring & Troubleshooting

### Logs Bekijken

**Supabase Edge Function Logs:**

- Ga naar: **Supabase Dashboard → Edge Functions → `cron-reminders` → Logs**

**GitHub Actions Logs:**

- Ga naar: **GitHub Repository → Actions → "Trigger Profile Completion Reminders" → [Run] → "call-reminders-edge-function"**

### Veelvoorkomende Problemen

1. **401 Unauthorized**
   - Controleer of `CRON_SECRET` exact overeenkomt in zowel Supabase als GitHub Secrets
   - Controleer of de Authorization header correct is: `Bearer ${CRON_SECRET}`

2. **Geen reminders verstuurd**
   - Controleer of er tokens zijn met `used_at IS NULL` en `booking_status = 'confirmed'`
   - Controleer of de reminder flags nog niet zijn gezet (`reminder_*_sent = false`)

3. **Email API errors**
   - Controleer of `ADMIN_SECRET` overeenkomt tussen Supabase Edge Function en Next.js
   - Controleer of `SITE_URL` correct is ingesteld
   - Controleer Resend API key in Next.js environment variables

---

## 📝 Testen

### Handmatige Test (via curl)

```bash
# Vervang YOUR_CRON_SECRET en YOUR_PROJECT_REF
curl -X POST \
  -H "Authorization: Bearer YOUR_CRON_SECRET" \
  -H "Content-Type: application/json" \
  "https://YOUR_PROJECT_REF.supabase.co/functions/v1/cron-reminders"
```

### Test via GitHub Actions

1. Ga naar: **GitHub Repository → Actions → "Trigger Profile Completion Reminders"**
2. Klik op **"Run workflow"** → **"Run workflow"**
3. Wacht op de run en controleer de logs

---

## ✅ Checklist

- [ ] Database migratie uitgevoerd
- [ ] Edge Function `cron-reminders` gedeployed
- [ ] Supabase Edge Function secrets geconfigureerd (`CRON_SECRET`, `ADMIN_SECRET`, etc.)
- [ ] GitHub Repository secrets geconfigureerd (`SUPABASE_PROJECT_REF`, `CRON_SECRET`)
- [ ] Handmatige test uitgevoerd (curl)
- [ ] GitHub Actions workflow getest (workflow_dispatch)
- [ ] Logs gecontroleerd voor errors

---

## 📚 Gerelateerde Bestanden

- **Database migratie:** `supabase/migrations/20251221_add_reminder_columns_to_tokens.sql`
- **Email template:** `emails/ProfileCompletionReminderEmail.tsx`
- **Edge Function:** `supabase/functions/cron-reminders/index.ts`
- **Interne API route:** `app/api/internal/send-profile-reminder/route.ts`
- **Email functie:** `lib/email.ts` (functie `sendBrandedProfileReminder`)
- **GitHub Actions workflow:** `.github/workflows/trigger-reminders.yml`
