# Verificatie: Werkt de Cronjob?

## Het Probleem

Je ziet geen "Crons" tab in het Supabase Dashboard. Dit kan betekenen:

1. De Crons tab is niet beschikbaar in jouw Supabase versie/tier
2. De config.toml is niet correct meegedeployed
3. De cronjob draait wel, maar is niet zichtbaar in de UI

## Oplossing: Verifieer of het werkt

We kunnen verifiëren of de cronjob werkt door:

1. **Test de Edge Function handmatig** - Als deze werkt, werkt de cronjob waarschijnlijk ook
2. **Wacht tot de eerste automatische run** - Check logs en database na 00:01 Europe/Amsterdam
3. **Gebruik alternatieve methode** - Als config.toml niet werkt, gebruik een externe cron service

## Stap 1: Test Edge Function Handmatig

Test of de Edge Function überhaupt werkt:

```bash
curl -X POST \
  -H "Authorization: Bearer YOUR_SERVICE_ROLE_KEY" \
  -H "Content-Type: application/json" \
  https://YOUR_PROJECT_REF.supabase.co/functions/v1/update-pilgrim-status
```

Als dit werkt, betekent het dat:

- ✅ Edge Function is correct gedeployed
- ✅ Edge Function kan de database bereiken
- ✅ De logica werkt

## Stap 2: Check of Cron Schedule Actief Is

Ondanks dat je de Crons tab niet ziet, kan de cronjob wel actief zijn. Check dit door:

1. **Wacht tot morgen 00:01 Europe/Amsterdam**
2. **Check Edge Function Logs** - Ga naar Edge Functions → update-pilgrim-status → Logs
3. **Check Database Logs** - Voer de verificatie queries uit

Als je morgen nieuwe logs ziet rond 00:01, werkt de cronjob!

## Stap 3: Alternatief - Externe Cron Service

Als de config.toml cronjob niet werkt, kunnen we een externe cron service gebruiken:

### Optie A: GitHub Actions (Gratis)

- Maak `.github/workflows/cronjob.yml`
- Schedule: Dagelijks om 00:01 Europe/Amsterdam
- Call de Edge Function via HTTP

### Optie B: Cron-job.org (Gratis)

- Maak account op cron-job.org
- Schedule: Dagelijks om 00:01 Europe/Amsterdam
- Call de Edge Function via HTTP

### Optie C: Vercel Cron (als je Vercel gebruikt)

- Maak `vercel.json` met cron configuratie
- Call de Edge Function via HTTP

## Aanbeveling

1. **Test eerst handmatig** - Verifieer dat de Edge Function werkt
2. **Wacht tot morgen** - Check of de cronjob automatisch draait
3. **Als het niet werkt** - Gebruik een externe cron service (GitHub Actions is het makkelijkst)
