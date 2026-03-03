# Stap 4.6: Verificatie - Complete Guide

## 📋 Overzicht

Deze guide helpt je verifiëren dat de Edge Function cronjob correct werkt en pelgrim statussen dagelijks update.

---

## ✅ Verificatie Stap 1: Check Supabase Dashboard

### 1.1 Check Edge Function Status

1. Ga naar **Supabase Dashboard** → **Edge Functions** → **update-pilgrim-status**
2. Check of de functie zichtbaar is en actief is
3. Check de **"Crons"** tab:
   - Je zou het schedule moeten zien: `1 23 * * *`
   - Status moet **"Active"** zijn

### 1.2 Check Edge Function Logs

1. Ga naar **Edge Functions** → **update-pilgrim-status** → **Logs**
2. Check of er recente logs zijn (na deployment)
3. Check voor errors (rode entries)
4. Check voor succesvolle executions (groene entries)

**Wat te zoeken**:

- ✅ `[Edge Function] Starting pilgrim status update for date: YYYY-MM-DD`
- ✅ `[Edge Function] Completed: { success: true, ... }`
- ❌ `[Edge Function] Fatal error: ...`
- ❌ `Error fetching organisations: ...`

---

## ✅ Verificatie Stap 2: Test Handmatig (Optioneel)

Je kunt de Edge Function handmatig testen om te verifiëren dat deze werkt.

### 2.1 Vind je Project Informatie

1. Ga naar **Supabase Dashboard** → **Settings** → **General**
2. Noteer je **Project Reference ID** (bijv. `abcdefghijklmnop`)
3. Ga naar **Settings** → **API**
4. Noteer je **Service Role Key** (⚠️ **SECRET** - deel dit nooit!)

### 2.2 Test via Terminal

```bash
curl -X POST \
  -H "Authorization: Bearer YOUR_SERVICE_ROLE_KEY" \
  -H "Content-Type: application/json" \
  https://YOUR_PROJECT_REF.supabase.co/functions/v1/update-pilgrim-status
```

**Vervang**:

- `YOUR_SERVICE_ROLE_KEY` met je Service Role Key
- `YOUR_PROJECT_REF` met je Project Reference ID

**Verwachte output**:

```json
{
  "success": true,
  "message": "Pilgrim status update completed",
  "date": "2025-11-18",
  "organisations_processed": 1,
  "pilgrims_processed": 5,
  "pilgrims_updated": 2,
  "errors": null
}
```

### 2.3 Check Logs na Handmatige Test

1. Ga naar **Edge Functions** → **update-pilgrim-status** → **Logs**
2. Je zou een nieuwe log entry moeten zien met de handmatige test
3. Check of er geen errors zijn

---

## ✅ Verificatie Stap 3: Check Database Logs

### 3.1 Voer Verificatie Queries Uit

Open **Supabase Dashboard** → **SQL Editor** en voer de queries uit uit `stap-4-6-verificatie-queries.sql`.

**Query 1: Check of er updates zijn gelogd**

- Dit toont alle cronjob updates in `pilgrim_status_updates_log`
- Je zou entries moeten zien met `update_type = 'cronjob'`

**Query 2: Check recente status updates**

- Dit toont statistieken van de laatste 24 uur
- Check of `total_updates > 0` als er pelgrims zijn die geupdate moeten worden

**Query 3: Check welke pelgrims recent zijn geupdate**

- Dit toont details van recent geupdate pelgrims
- Check of de status updates logisch zijn (bijv. `actief` → `inactief` of vice versa)

**Query 4: Check of er pelgrims zijn die geupdate MOETEN worden**

- Dit toont pelgrims die binnen het trip window vallen maar nog niet de juiste status hebben
- Als er resultaten zijn, betekent dit dat de cronjob nog niet heeft gedraaid of dat er een probleem is

**Query 5: Check cronjob execution history**

- Dit toont wanneer de cronjob voor het laatst heeft gedraaid
- Check of er recente executions zijn (bijv. vandaag of gisteren)

**Query 6: Check voor errors in de logs**

- Dit toont eventuele errors in de logs
- Als er errors zijn, moet je deze onderzoeken

---

## ✅ Verificatie Stap 4: Wacht op Eerste Automatische Run

De cronjob draait automatisch **dagelijks om 23:01 UTC** (= 00:01 CET winter, 01:01 CEST zomer).

### 4.1 Wacht tot de Eerste Run

Als je net hebt gedeployed, moet je wachten tot de volgende dag om de eerste automatische run te zien.

**Alternatief**: Test handmatig (zie Stap 2) om direct te verifiëren dat alles werkt.

### 4.2 Check na Eerste Run

Na de eerste automatische run:

1. **Check Edge Function Logs**:
   - Ga naar **Edge Functions** → **update-pilgrim-status** → **Logs**
   - Je zou een nieuwe log entry moeten zien rond 00:01 Europe/Amsterdam
   - Check of er geen errors zijn

2. **Check Database Logs**:
   - Voer Query 1 en Query 5 uit uit `stap-4-6-verificatie-queries.sql`
   - Je zou nieuwe entries moeten zien met `update_type = 'cronjob'`
   - Check of de `created_at` tijd overeenkomt met het cron schedule

3. **Check Status Updates**:
   - Voer Query 3 uit om te zien welke pelgrims zijn geupdate
   - Verifieer dat de status updates logisch zijn

---

## 🔧 Troubleshooting

### Probleem: Geen logs in Edge Function

**Mogelijke oorzaken**:

- Edge Function is niet correct gedeployed
- Cron schedule is niet correct geconfigureerd
- Edge Function heeft nog niet gedraaid (wacht tot volgende dag)

**Oplossing**:

1. Check of de Edge Function correct is gedeployed: `supabase functions list`
2. Check `config.toml` voor correct schedule
3. Test handmatig (zie Stap 2) om te verifiëren dat de functie werkt

### Probleem: Edge Function geeft errors

**Mogelijke oorzaken**:

- Service Role Key is niet correct geconfigureerd
- Database functie `get_pilgrims_with_trip_windows` bestaat niet
- Database connectie problemen

**Oplossing**:

1. Check Edge Function logs voor specifieke error messages
2. Verifieer dat `SUPABASE_URL` en `SUPABASE_SERVICE_ROLE_KEY` environment variables correct zijn
3. Check of `get_pilgrims_with_trip_windows` functie bestaat in de database

### Probleem: Geen updates in database logs

**Mogelijke oorzaken**:

- Er zijn geen pelgrims die geupdate moeten worden
- Cronjob heeft nog niet gedraaid
- Database functie retourneert geen resultaten

**Oplossing**:

1. Voer Query 4 uit om te checken of er pelgrims zijn die geupdate moeten worden
2. Check of de cronjob daadwerkelijk heeft gedraaid (Query 5)
3. Test handmatig (zie Stap 2) om te verifiëren dat updates worden gelogd

### Probleem: Status updates zijn niet correct

**Mogelijke oorzaken**:

- Trip dates zijn niet correct
- `toon_reisschema_dagen_voor_vertrek` of `auto_deactiveer_pilgrims_dagen_na_reis` zijn niet correct
- Database functie logica is niet correct

**Oplossing**:

1. Check trip dates en settings voor specifieke pelgrims
2. Verifieer dat `get_pilgrims_with_trip_windows` functie correct werkt
3. Check `pilgrim_status_updates_log` voor details van updates

---

## ✅ Verificatie Checklist

Na het voltooien van alle verificatie stappen:

- [ ] Edge Function is zichtbaar en actief in Supabase Dashboard
- [ ] Cron schedule is correct geconfigureerd (`1 23 * * *`)
- [ ] Edge Function logs tonen geen errors
- [ ] Handmatige test is succesvol (optioneel)
- [ ] Database logs tonen cronjob updates (`update_type = 'cronjob'`)
- [ ] Status updates zijn logisch en correct
- [ ] Geen pelgrims die geupdate moeten worden maar nog niet zijn geupdate (Query 4)
- [ ] Cronjob execution history toont recente runs (Query 5)

---

## 📚 Volgende Stappen

Na succesvolle verificatie:

1. **Monitor regelmatig**: Check de logs wekelijks om te verifiëren dat alles blijft werken
2. **Check status updates**: Monitor `pilgrim_status_updates_log` voor onverwachte updates
3. **Update trip dates**: Als trip dates worden gewijzigd, check of de trigger ook werkt (zie implementatieplan)

---

## 📞 Hulp Nodig?

Als je problemen tegenkomt:

1. Check de **Troubleshooting** sectie hierboven
2. Check **Edge Function Logs** in Supabase Dashboard
3. Check **Database Logs** via de verificatie queries
4. Test handmatig om te isoleren waar het probleem zit
