# Stappenplan: GitHub Actions voor Edge Function Cronjob

## 📋 Huidige Situatie Analyse

### Wat werkt al:
- ✅ Edge Function `update-pilgrim-status` is gedeployed en werkt
- ✅ Edge Function logica is compleet en getest (handmatige test was succesvol)
- ✅ Database functie `get_pilgrims_with_trip_windows` bestaat en werkt
- ✅ Edge Function gebruikt environment variables: `SUPABASE_URL` en `SUPABASE_SERVICE_ROLE_KEY`

### Wat niet werkt:
- ❌ Supabase Edge Function Scheduler via `config.toml` werkt niet op Free Tier
- ❌ pg_cron is niet beschikbaar op Free Tier
- ❌ Geen automatische scheduling

### Edge Function Details:
- **URL Format**: `https://{PROJECT_REF}.supabase.co/functions/v1/update-pilgrim-status`
- **Method**: POST
- **Authentication**: Bearer token met Service Role Key
- **Response**: JSON met success status en statistieken

---

## 🎯 Doel

Implementeer GitHub Actions workflow die:
1. Dagelijks om 00:01 Europe/Amsterdam de Edge Function aanroept
2. Error handling en logging bevat
3. Notificaties stuurt bij failures (optioneel)
4. Eenvoudig te monitoren is via GitHub Actions UI

---

## 📝 Stappenplan

### Stap 1: Verzamel Benodigde Informatie

**Actie**: Verzamel de volgende informatie die nodig is voor de workflow:

1. **Supabase Project Reference ID**
   - Locatie: Supabase Dashboard → Settings → General → Reference ID
   - Voorbeeld: `wtukjbzgkimqfrotrneg`
   - Huidige waarde: `wtukjbzgkimqfrotrneg` (uit `test-edge-function.sh`)

2. **Supabase Service Role Key**
   - Locatie: Supabase Dashboard → Settings → API → service_role key (secret)
   - ⚠️ **BELANGRIJK**: Dit is een secret, moet in GitHub Secrets worden opgeslagen
   - Huidige waarde: Staat in `test-edge-function.sh` (moet worden geverifieerd)

3. **Edge Function URL**
   - Format: `https://{PROJECT_REF}.supabase.co/functions/v1/update-pilgrim-status`
   - Volledige URL: `https://wtukjbzgkimqfrotrneg.supabase.co/functions/v1/update-pilgrim-status`

**Output**: Document met alle benodigde waarden (voor verificatie)

---

### Stap 2: Configureer GitHub Secrets

**Actie**: Voeg secrets toe aan GitHub repository

1. Ga naar GitHub Repository → Settings → Secrets and variables → Actions
2. Klik op "New repository secret"
3. Voeg de volgende secrets toe:
   - `SUPABASE_PROJECT_REF`: Project Reference ID (bijv. `wtukjbzgkimqfrotrneg`)
   - `SUPABASE_SERVICE_ROLE_KEY`: Service Role Key (secret)
   - Optioneel: `SUPABASE_URL`: Volledige Supabase URL (kan ook worden opgebouwd uit PROJECT_REF)

**Verificatie**: 
- Check dat secrets zijn toegevoegd (niet zichtbaar, alleen namen)
- Documenteer welke secrets zijn toegevoegd (zonder waarden!)

**Output**: Lijst van geconfigureerde secrets

---

### Stap 3: Maak GitHub Actions Workflow Directory

**Actie**: Maak de directory structuur voor workflows

#### 3.1: Maak de directory structuur

**Via Terminal/Command Line**:
```bash
# Navigeer naar project root (als je daar nog niet bent)
cd /path/to/rihlaah-mvp

# Maak de .github directory (als deze nog niet bestaat)
mkdir -p .github/workflows

# Verifieer dat de directory is aangemaakt
ls -la .github/workflows
```

**Via File Explorer/IDE**:
1. Open je project in je IDE (VS Code, etc.)
2. Maak een nieuwe folder genaamd `.github` in de root van je project
   - **Let op**: De folder naam begint met een punt (`.`), dit is een "hidden" folder
   - In VS Code: Rechtsklik op project root → New Folder → `.github`
3. Maak binnen `.github` een nieuwe folder genaamd `workflows`
   - In VS Code: Rechtsklik op `.github` → New Folder → `workflows`

**Via Git**:
```bash
# Maak directory en voeg een placeholder toe (Git trackt geen lege directories)
mkdir -p .github/workflows
touch .github/workflows/.gitkeep
git add .github/workflows/.gitkeep
```

#### 3.2: Verifieer directory structuur

Na het aanmaken zou je de volgende structuur moeten hebben:
```
rihlaah-mvp/
  .github/
    workflows/
      (hier komt later het workflow bestand)
  ... (andere project bestanden)
```

**Verificatie commando's**:
```bash
# Check of directory bestaat
ls -la .github/workflows

# Of check de volledige structuur
tree .github  # (als tree geïnstalleerd is)
# Of
find .github -type d
```

#### 3.3: Belangrijke notities

**Git tracking**:
- De `.github` directory wordt automatisch getrackt door Git
- Workflow bestanden in `.github/workflows/` worden automatisch herkend door GitHub
- Je hoeft geen speciale Git configuratie te doen

**Directory naam**:
- ✅ Correct: `.github/workflows/` (met punt voor `.github`)
- ❌ Fout: `github/workflows/` (zonder punt)
- ❌ Fout: `.github/workflow/` (enkelvoud, moet meervoud zijn)

**Permissions**:
- Geen speciale permissions nodig
- Standaard file permissions zijn voldoende

**Bestandsstructuur**:
- Workflow bestanden moeten de extensie `.yml` of `.yaml` hebben
- Bestandsnaam kan vrij gekozen worden, maar gebruik een duidelijke naam
- Aanbevolen naam: `update-pilgrim-status-cronjob.yml`

#### 3.4: Optionele bestanden

Je kunt optioneel een `.gitkeep` bestand toevoegen om ervoor te zorgen dat de directory wordt getrackt door Git, zelfs als deze leeg is:

```bash
touch .github/workflows/.gitkeep
```

Dit is niet strikt noodzakelijk, maar kan handig zijn als je de directory structuur wilt behouden voordat je het workflow bestand toevoegt.

**Output**: Directory structuur:
```
.github/
  workflows/
    update-pilgrim-status-cronjob.yml  (wordt in Stap 4 aangemaakt)
```

**Verificatie**:
- [ ] Directory `.github/workflows/` bestaat
- [ ] Directory is zichtbaar in je IDE/file explorer
- [ ] Je kunt bestanden aanmaken in deze directory

---

### Stap 4: Maak Workflow Bestand

**Actie**: Maak `.github/workflows/update-pilgrim-status-cronjob.yml`

**Workflow Specificaties**:

1. **Name**: `Update Pilgrim Status Daily Cronjob`

2. **Trigger**: 
   - Schedule: Dagelijks om 00:01 Europe/Amsterdam
   - Cron syntax: `1 0 * * *` (in UTC, moet worden aangepast voor Europe/Amsterdam)
   - Voor 00:01 Europe/Amsterdam:
     - Winter (CET = UTC+1): `1 23 * * *` (23:01 UTC vorige dag)
     - Zomer (CEST = UTC+2): `1 22 * * *` (22:01 UTC vorige dag)
   - **Aanbeveling**: Gebruik `1 23 * * *` (werkt voor beide, 1 uur verschil in zomer is acceptabel)

3. **Jobs**:
   - Job: `call-edge-function`
   - Runs-on: `ubuntu-latest` (gratis tier)
   - Steps:
     a. Checkout repository (niet nodig, maar standaard)
     b. Call Edge Function via curl
     c. Parse response
     d. Check success status
     e. Fail workflow als Edge Function faalt

4. **Error Handling**:
   - Check HTTP status code
   - Check response body voor `success: false`
   - Fail workflow met duidelijke error message
   - Log volledige response voor debugging

5. **Logging**:
   - Log start tijd
   - Log Edge Function response
   - Log success/failure status
   - Log statistieken (aantal organisaties, pelgrims, updates)

**Workflow Template**:
```yaml
name: Update Pilgrim Status Daily Cronjob

on:
  schedule:
    # Dagelijks om 23:01 UTC (= 00:01 CET winter, 01:01 CEST zomer)
    - cron: '1 23 * * *'
  workflow_dispatch: # Optioneel: handmatig triggeren

jobs:
  call-edge-function:
    runs-on: ubuntu-latest
    steps:
      - name: Call Supabase Edge Function
        env:
          SUPABASE_PROJECT_REF: ${{ secrets.SUPABASE_PROJECT_REF }}
          SUPABASE_SERVICE_ROLE_KEY: ${{ secrets.SUPABASE_SERVICE_ROLE_KEY }}
        run: |
          # Build Edge Function URL
          EDGE_FUNCTION_URL="https://${SUPABASE_PROJECT_REF}.supabase.co/functions/v1/update-pilgrim-status"
          
          # Call Edge Function
          echo "🔄 Calling Edge Function: ${EDGE_FUNCTION_URL}"
          echo "⏰ Time: $(date -u +"%Y-%m-%d %H:%M:%S UTC")"
          
          RESPONSE=$(curl -s -w "\n%{http_code}" -X POST \
            -H "Authorization: Bearer ${SUPABASE_SERVICE_ROLE_KEY}" \
            -H "Content-Type: application/json" \
            "${EDGE_FUNCTION_URL}")
          
          # Split response body and HTTP status code
          HTTP_BODY=$(echo "$RESPONSE" | head -n -1)
          HTTP_CODE=$(echo "$RESPONSE" | tail -n 1)
          
          echo "📊 HTTP Status Code: ${HTTP_CODE}"
          echo "📄 Response Body:"
          echo "$HTTP_BODY" | jq '.' || echo "$HTTP_BODY"
          
          # Check for errors
          if [ "$HTTP_CODE" -ne 200 ]; then
            echo "❌ Error: Edge Function returned HTTP ${HTTP_CODE}"
            exit 1
          fi
          
          # Check response body for success
          SUCCESS=$(echo "$HTTP_BODY" | jq -r '.success // false')
          if [ "$SUCCESS" != "true" ]; then
            echo "❌ Error: Edge Function returned success=false"
            echo "$HTTP_BODY" | jq '.error // .message' || echo "Unknown error"
            exit 1
          fi
          
          # Log statistics
          echo "✅ Edge Function executed successfully"
          echo "$HTTP_BODY" | jq '{
            date: .date,
            organisations_processed: .organisations_processed,
            pilgrims_processed: .pilgrims_processed,
            pilgrims_updated: .pilgrims_updated
          }' || echo "Could not parse statistics"
```

**Output**: Workflow bestand `.github/workflows/update-pilgrim-status-cronjob.yml`

---

### Stap 5: Test Workflow Handmatig

**Actie**: Test de workflow voordat deze automatisch gaat draaien

1. Commit en push de workflow naar GitHub
2. Ga naar GitHub Repository → Actions tab
3. Selecteer de workflow "Update Pilgrim Status Daily Cronjob"
4. Klik op "Run workflow" → "Run workflow" (handmatige trigger)
5. Check de logs:
   - ✅ HTTP status code is 200
   - ✅ Response bevat `success: true`
   - ✅ Statistieken worden gelogd
   - ✅ Geen errors

**Verificatie**:
- Check Edge Function logs in Supabase Dashboard
- Check database logs: `pilgrim_status_updates_log` tabel
- Verifieer dat updates correct zijn uitgevoerd

**Output**: Test resultaten en verificatie

---

### Stap 6: Verwijder Oude Configuratie (Optioneel)

**Actie**: Cleanup van oude configuratie die niet werkt

1. Verwijder of archiveer `supabase/functions/update-pilgrim-status/config.toml`
   - Deze wordt niet gebruikt op Free Tier
   - Kan worden bewaard voor documentatie, maar markeer als "niet actief"

2. Update documentatie:
   - Update `SUPABASE_EDGE_FUNCTION_SETUP.md` met notitie dat config.toml niet werkt op Free Tier
   - Update `STAP-4-EDGE-FUNCTION-SCHEDULER.md` met verwijzing naar GitHub Actions

**Output**: Opgeschoond project en bijgewerkte documentatie

---

### Stap 7: Monitoring Setup (Optioneel)

**Actie**: Configureer monitoring en notificaties

**Opties**:

1. **GitHub Actions Notifications**:
   - Standaard: GitHub stuurt emails bij workflow failures
   - Configureer in GitHub Settings → Notifications → Actions

2. **Workflow Status Badge**:
   - Voeg badge toe aan README.md om workflow status te tonen
   - Format: `![Update Pilgrim Status](https://github.com/{owner}/{repo}/workflows/Update%20Pilgrim%20Status%20Daily%20Cronjob/badge.svg)`

3. **Advanced Monitoring** (optioneel):
   - Integreer met monitoring service (bijv. Sentry, Datadog)
   - Stuur notificaties naar Slack/Discord bij failures
   - Log workflow runs naar externe service

**Output**: Monitoring configuratie (indien geïmplementeerd)

---

### Stap 8: Documentatie Update

**Actie**: Update bestaande documentatie met nieuwe setup

1. **Update `SUPABASE_EDGE_FUNCTION_SETUP.md`**:
   - Voeg sectie toe over GitHub Actions setup
   - Markeer config.toml als "niet beschikbaar op Free Tier"
   - Verwijs naar GitHub Actions als aanbevolen oplossing

2. **Maak nieuwe documentatie**:
   - `GITHUB-ACTIONS-CRONJOB-SETUP.md`: Complete setup guide voor GitHub Actions
   - Include troubleshooting sectie
   - Include verificatie stappen

3. **Update README** (indien nodig):
   - Voeg sectie toe over cronjob setup
   - Verwijs naar documentatie

**Output**: Bijgewerkte documentatie

---

## ✅ Verificatie Checklist

Na implementatie, verifieer:

- [ ] GitHub Secrets zijn geconfigureerd
- [ ] Workflow bestand is aangemaakt in `.github/workflows/`
- [ ] Workflow kan handmatig worden getriggerd
- [ ] Workflow roept Edge Function correct aan
- [ ] Edge Function response wordt correct geparsed
- [ ] Error handling werkt (test met foutieve credentials)
- [ ] Logging toont alle relevante informatie
- [ ] Workflow schedule is correct (23:01 UTC = 00:01 CET)
- [ ] Database logs tonen cronjob updates na eerste run
- [ ] Documentatie is bijgewerkt

---

## 🔧 Troubleshooting

### Workflow faalt met "Secret not found"
- **Oplossing**: Check of secrets correct zijn toegevoegd in GitHub Settings → Secrets

### Workflow faalt met "HTTP 401 Unauthorized"
- **Oplossing**: Check of Service Role Key correct is in GitHub Secrets

### Workflow faalt met "HTTP 404 Not Found"
- **Oplossing**: Check of Project Reference ID correct is en Edge Function is gedeployed

### Workflow draait niet automatisch
- **Oplossing**: Check cron syntax, GitHub Actions gebruikt UTC tijd
- **Oplossing**: Check of workflow is gecommit en gepusht naar main branch

### Edge Function werkt maar workflow faalt
- **Oplossing**: Check response parsing, mogelijk JSON parsing error
- **Oplossing**: Check error handling logica

---

## 📅 Schedule Details

**Huidige Schedule**: `1 23 * * *` (23:01 UTC)

**Tijd Conversie**:
- **Winter (CET = UTC+1)**: 23:01 UTC = 00:01 CET ✅
- **Zomer (CEST = UTC+2)**: 23:01 UTC = 01:01 CEST (1 uur later)

**Alternatieven**:
- Voor exact 00:01 in beide seizoenen: Handmatig aanpassen bij tijdswisseling
- Of accepteer 1 uur verschil in zomer (aanbevolen)

---

## 🎯 Voordelen van GitHub Actions

1. ✅ **Gratis**: GitHub Actions is gratis voor publieke repositories
2. ✅ **Betrouwbaar**: Draait op GitHub's infrastructuur
3. ✅ **Zichtbaar**: Alle runs zijn zichtbaar in GitHub UI
4. ✅ **Logging**: Uitgebreide logging en error tracking
5. ✅ **Flexibel**: Eenvoudig aan te passen en te testen
6. ✅ **Monitoring**: Workflow status badges en notificaties
7. ✅ **Version Control**: Workflow code staat in repository

---

## 📚 Volgende Stappen na Implementatie

1. **Monitor eerste automatische run**: Check na eerste nacht of workflow correct draait
2. **Check database logs**: Verifieer dat updates correct zijn uitgevoerd
3. **Review workflow logs**: Check voor warnings of errors
4. **Update documentatie**: Voeg eventuele lessons learned toe
5. **Setup notificaties**: Configureer email/Slack notificaties bij failures (optioneel)

---

## 🔒 Security Best Practices

1. ✅ **Secrets in GitHub**: Gebruik GitHub Secrets, nooit hardcode in workflow
2. ✅ **Service Role Key**: Dit is een secret, deel nooit publiekelijk
3. ✅ **Workflow Permissions**: Minimal permissions (alleen nodig voor HTTP calls)
4. ✅ **Repository Settings**: Check dat secrets alleen beschikbaar zijn voor workflows

---

## 📝 Samenvatting

**Wat wordt geïmplementeerd**:
- GitHub Actions workflow die dagelijks de Edge Function aanroept
- Error handling en logging
- Monitoring via GitHub Actions UI

**Wat blijft hetzelfde**:
- Edge Function code (geen wijzigingen nodig)
- Database functie (geen wijzigingen nodig)
- Logica en business rules (geen wijzigingen nodig)

**Wat wordt verwijderd/gearchiveerd**:
- `config.toml` (niet actief op Free Tier, kan worden bewaard voor documentatie)

**Tijdsinschatting**: 1-2 uur voor volledige implementatie en testen

