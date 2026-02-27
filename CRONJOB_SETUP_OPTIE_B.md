# Cronjob Setup: Optie B - Externe Cron Service

## 📋 Overzicht

**⚠️ UPDATE**: We gebruiken nu **Supabase Edge Functions** in plaats van Next.js API routes. Zie `SUPABASE_EDGE_FUNCTION_SETUP.md` voor de nieuwe aanpak.

Deze guide is alleen relevant als je geen Supabase Edge Functions wilt gebruiken.

---

## 🎯 NIEUWE AANBEVOLEN AANPAK: Supabase Edge Functions

Zie `SUPABASE_EDGE_FUNCTION_SETUP.md` voor de volledige setup met Supabase Edge Functions.

**Voordelen**:

- ✅ Volledig binnen Supabase ecosysteem
- ✅ Geen afhankelijkheid van externe services
- ✅ Directe database toegang
- ✅ Betere performance

---

## 📋 Oude Aanpak (Next.js API Routes)

Omdat Supabase `pg_cron` niet beschikbaar is, gebruiken we een externe cron service om dagelijks om 00:01 (Europe/Amsterdam) de API route aan te roepen.

---

## 🎯 Optie B.1: Vercel Cron (Aanbevolen als je Vercel gebruikt)

### Stap 1: Maak `vercel.json` configuratie

**Locatie**: Maak een bestand `vercel.json` in de root directory van je project.

**Inhoud**:

```json
{
  "crons": [
    {
      "path": "/api/cron/update-pilgrim-status",
      "schedule": "1 0 * * *"
    }
  ]
}
```

**⚠️ Belangrijk**:

- De schedule `"1 0 * * *"` is in **UTC tijd**
- 00:01 UTC = 01:01 CET (winter) of 02:01 CEST (zomer)
- Voor 00:01 Europe/Amsterdam moet je aanpassen naar `"1 23 * * *"` (23:01 UTC = 00:01 CET) of gebruik een andere tijd

**Voor 00:01 Europe/Amsterdam (wintertijd = CET = UTC+1)**:

```json
{
  "crons": [
    {
      "path": "/api/cron/update-pilgrim-status",
      "schedule": "1 23 * * *"
    }
  ]
}
```

**Voor 00:01 Europe/Amsterdam (zomertijd = CEST = UTC+2)**:

```json
{
  "crons": [
    {
      "path": "/api/cron/update-pilgrim-status",
      "schedule": "0 22 * * *"
    }
  ]
}
```

**⚠️ Probleem**: Vercel Cron gebruikt UTC en kan niet automatisch wisselen tussen winter/zomertijd.

**Oplossing**: Gebruik een tijd die altijd werkt, of pas handmatig aan bij tijdswisseling.

**Aanbevolen**: Gebruik `"1 23 * * *"` (23:01 UTC = 00:01 CET in winter, 01:01 CEST in zomer - 1 uur verschil is acceptabel)

### Stap 2: Voeg Authorization Header toe

Vercel Cron voegt automatisch een `x-vercel-cron` header toe. We moeten de API route aanpassen om dit te accepteren.

**Update `app/api/cron/update-pilgrim-status/route.ts`**:

```typescript
// Check API key (indien geconfigureerd) OF Vercel Cron header
const authHeader = req.headers.get('authorization');
const vercelCronHeader = req.headers.get('x-vercel-cron');

if (CRON_SECRET) {
  // Als CRON_SECRET is geconfigureerd, check deze OF Vercel Cron header
  if (vercelCronHeader || (authHeader && authHeader === `Bearer ${CRON_SECRET}`)) {
    // OK - Vercel Cron of correct secret
  } else {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
} else {
  // Als CRON_SECRET niet is geconfigureerd, accepteer alleen Vercel Cron
  if (!vercelCronHeader) {
    console.warn('[Cronjob] WARNING: No CRON_SECRET and no Vercel Cron header');
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
}
```

### Stap 3: Deploy naar Vercel

1. Commit `vercel.json` naar git
2. Push naar je repository
3. Vercel detecteert automatisch de cron configuratie
4. De cronjob wordt automatisch geactiveerd

### Stap 4: Verificatie

- Check Vercel Dashboard → Project → Settings → Cron Jobs
- Je zou de cronjob moeten zien met schedule `1 23 * * *`
- Check logs na de eerste run

---

## 🎯 Optie B.2: GitHub Actions

### Stap 1: Maak GitHub Actions Workflow

**Locatie**: Maak een bestand `.github/workflows/cronjob-update-pilgrim-status.yml`

**Inhoud**:

```yaml
name: Update Pilgrim Status Daily

on:
  schedule:
    # Dagelijks om 00:01 Europe/Amsterdam
    # Cron syntax: minuut uur dag maand dag-van-week
    # 00:01 CET = 23:01 UTC (winter) of 22:01 UTC (zomer)
    # We gebruiken 23:01 UTC (werkt voor beide, 1 uur verschil in zomer is acceptabel)
    - cron: '1 23 * * *'
  workflow_dispatch: # Optioneel: handmatig triggeren

jobs:
  update-pilgrim-status:
    runs-on: ubuntu-latest
    steps:
      - name: Call API Route
        run: |
          curl -X GET \
            -H "Authorization: Bearer ${{ secrets.CRON_SECRET }}" \
            ${{ secrets.API_URL }}/api/cron/update-pilgrim-status
```

### Stap 2: Voeg Secrets toe aan GitHub

1. Ga naar je GitHub repository
2. Ga naar **Settings** → **Secrets and variables** → **Actions**
3. Klik op **New repository secret**
4. Voeg toe:
   - **Name**: `CRON_SECRET`
   - **Value**: Je secret key
5. Voeg toe:
   - **Name**: `API_URL`
   - **Value**: Je production URL (bijv. `https://your-app.vercel.app`)

### Stap 3: Verificatie

- Check GitHub Actions tab → Workflows
- De workflow zou dagelijks moeten draaien
- Check de logs na de eerste run

---

## 🎯 Optie B.3: Andere Externe Services

### Cron-job.org

- Website: https://cron-job.org
- Gratis plan beschikbaar
- Configureer:
  - URL: `https://your-domain.com/api/cron/update-pilgrim-status`
  - Schedule: Dagelijks om 00:01 (selecteer timezone: Europe/Amsterdam)
  - Method: GET
  - Headers: `Authorization: Bearer <CRON_SECRET>`

### EasyCron

- Website: https://www.easycron.com
- Betaalde service
- Configureer vergelijkbaar met cron-job.org

### UptimeRobot / Pingdom

- Deze services kunnen ook HTTP requests doen op schedule
- Configureer als monitoring + cronjob

---

## ✅ Aanbevolen: Vercel Cron

Als je Vercel gebruikt, is **Optie B.1 (Vercel Cron)** de beste keuze omdat:

- ✅ Geïntegreerd in je deployment
- ✅ Automatisch beschikbaar
- ✅ Geen extra services nodig
- ✅ Gratis voor hobby projects

---

## 🔧 API Route Aanpassen voor Vercel Cron

Als je Vercel Cron gebruikt, moet je de API route aanpassen om de `x-vercel-cron` header te accepteren. Zie hieronder de update.
