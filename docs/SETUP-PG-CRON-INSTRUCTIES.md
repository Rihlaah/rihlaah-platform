# Setup pg_cron voor Edge Function Scheduling

## 📋 Probleem

De Supabase Edge Function Scheduler via `config.toml` werkt niet zoals verwacht:

- Er is geen "Crons" tab in het Supabase Dashboard
- De cronjob is niet automatisch geactiveerd na deployment
- De `config.toml` cron scheduler is in beta en mogelijk niet volledig geïntegreerd

## ✅ Oplossing: pg_cron + pg_net

We gebruiken **pg_cron** en **pg_net** extensies om de Edge Function vanuit de database aan te roepen. Dit is de officiële, betrouwbare manier om cronjobs binnen Supabase te doen.

### Hoe het werkt:

1. **pg_cron**: Plant de taak om dagelijks te draaien
2. **pg_net**: Maakt een HTTP call naar de Edge Function
3. **Edge Function**: Voert de status updates uit

## 🚀 Setup Stappen

### Stap 1: Activeer Extensies in Supabase Dashboard

1. Ga naar **Supabase Dashboard** → **Database** → **Extensions**
2. Zoek en activeer:
   - ✅ **pg_cron** - Voor het plannen van taken
   - ✅ **pg_net** - Voor HTTP calls naar Edge Functions

**Let op**: Als je deze extensies niet ziet, neem contact op met Supabase support. Ze zijn beschikbaar op alle tiers, maar moeten mogelijk worden geactiveerd.

### Stap 2: Verzamel je Project Informatie

Je hebt nodig:

- **Project Reference ID**: Vind je in Dashboard → Settings → General → Reference ID
  - Bijvoorbeeld: `wtukjbzgkimqfrotrneg`
- **Service Role Key**: Vind je in Dashboard → Settings → API → service_role key (secret)
  - ⚠️ **BELANGRIJK**: Dit is een secret key, deel deze nooit publiekelijk!

### Stap 3: Pas het SQL Script Aan

1. Open `setup-pg-cron-for-edge-function.sql`
2. Zoek naar de `DO $$` block in **Stap 6**
3. Vervang de volgende waarden:
   ```sql
   project_ref TEXT := 'wtukjbzgkimqfrotrneg'; -- ⚠️ VERVANG MET JE PROJECT REF
   service_role_key TEXT := 'YOUR_SERVICE_ROLE_KEY_HERE'; -- ⚠️ VERVANG MET JE SERVICE ROLE KEY
   ```

### Stap 4: Voer het SQL Script Uit

1. Ga naar **Supabase Dashboard** → **SQL Editor**
2. Open het bestand `setup-pg-cron-for-edge-function.sql`
3. Voer eerst **Stap 1 en 2** uit om te verifiëren dat de extensies actief zijn
4. Als de extensies actief zijn, voer dan **Stap 6** uit (met je aangepaste waarden)
5. Voer **Stap 7** uit om te verifiëren dat de cronjob is aangemaakt

### Stap 5: Verificatie

#### Check of cronjob is aangemaakt:

```sql
SELECT
  jobid,
  jobname,
  schedule,
  active,
  CASE
    WHEN active THEN '✅ Cronjob is ACTIEF'
    ELSE '❌ Cronjob is INACTIEF'
  END AS status
FROM cron.job
WHERE jobname = 'update-pilgrim-status-daily';
```

#### Check execution history:

```sql
SELECT
  j.jobname,
  jr.status,
  jr.start_time,
  jr.end_time,
  jr.return_message
FROM cron.job j
LEFT JOIN cron.job_run_details jr ON j.jobid = jr.jobid
WHERE j.jobname = 'update-pilgrim-status-daily'
ORDER BY jr.start_time DESC
LIMIT 10;
```

#### Check database logs:

```sql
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

## 📅 Wanneer draait de cronjob?

De cronjob draait automatisch:

- **Dagelijks om 23:01 UTC**
- = **00:01 CET** (wintertijd, UTC+1)
- = **01:01 CEST** (zomertijd, UTC+2)

**Let op**: Er is 1 uur verschil tussen winter en zomer. Als je exact 00:01 Europe/Amsterdam wilt in beide seizoenen, moet je handmatig aanpassen bij tijdswisseling, of accepteer het 1 uur verschil in zomer.

## 🔧 Troubleshooting

### Probleem: pg_cron of pg_net extensies zijn niet beschikbaar

**Oplossing**:

1. Check of je op een ondersteunde Supabase tier zit
2. Neem contact op met Supabase support om de extensies te activeren
3. Alternatief: Gebruik een externe cron service (zie `CRONJOB_SETUP_OPTIE_B.md`)

### Probleem: Cronjob wordt niet uitgevoerd

**Check**:

1. Is de cronjob actief? (zie verificatie query hierboven)
2. Check `cron.job_run_details` voor error messages
3. Test de Edge Function handmatig (zie Stap 8 in het SQL script)

### Probleem: Edge Function geeft errors

**Check**:

1. Edge Function logs in Supabase Dashboard → Edge Functions → update-pilgrim-status → Logs
2. Check of de Service Role Key correct is
3. Test de Edge Function handmatig via curl:
   ```bash
   curl -X POST \
     -H "Authorization: Bearer YOUR_SERVICE_ROLE_KEY" \
     https://YOUR_PROJECT_REF.supabase.co/functions/v1/update-pilgrim-status
   ```

### Probleem: Cronjob bestaat al

**Oplossing**:

```sql
-- Verwijder bestaande cronjob
SELECT cron.unschedule('update-pilgrim-status-daily');

-- Maak nieuwe cronjob (zie Stap 6 in het SQL script)
```

## ✅ Checklist

Na het voltooien van alle stappen:

- [ ] pg_cron extensie is geactiveerd
- [ ] pg_net extensie is geactiveerd
- [ ] Project Reference ID is verzameld
- [ ] Service Role Key is verzameld
- [ ] SQL script is aangepast met juiste waarden
- [ ] Cronjob is aangemaakt (Stap 7 verificatie)
- [ ] Cronjob is actief (status = ACTIEF)
- [ ] Handmatige test is succesvol (optioneel)
- [ ] Execution history toont runs (na eerste automatische run)

## 📚 Volgende Stappen

Na succesvolle setup:

1. **Monitor regelmatig**: Check de logs wekelijks om te verifiëren dat alles blijft werken
2. **Check status updates**: Monitor `pilgrim_status_updates_log` voor onverwachte updates
3. **Check execution history**: Monitor `cron.job_run_details` voor errors

## 🔒 Security Notes

- ⚠️ **Service Role Key is SECRET**: Deel deze nooit publiekelijk
- ⚠️ **SQL Script bevat secrets**: Voeg `setup-pg-cron-for-edge-function.sql` toe aan `.gitignore` als je secrets hardcoded hebt
- ✅ **Aanbevolen**: Gebruik environment variables of Supabase secrets management voor de Service Role Key (indien beschikbaar)

## 📞 Hulp Nodig?

Als je problemen tegenkomt:

1. Check de **Troubleshooting** sectie hierboven
2. Check **Edge Function Logs** in Supabase Dashboard
3. Check **cron.job_run_details** voor error messages
4. Test handmatig om te isoleren waar het probleem zit
