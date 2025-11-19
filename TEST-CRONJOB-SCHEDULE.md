# Test Plan: Cronjob Schedule Test

## 🎯 Doel

Test de automatische GitHub Actions cronjob door de schedule tijdelijk aan te passen zodat deze over een paar minuten automatisch afgaat. Dit verifieert dat:
- ✅ De cronjob automatisch wordt getriggerd
- ✅ De Edge Function correct wordt aangeroepen
- ✅ De status updates correct worden uitgevoerd
- ✅ De monitoring werkt (badge, logs, notificaties)

---

## 📋 Stappenplan

### Stap 1: Bereid Testdata Voor

**Doel**: Zorg dat er pelgrims zijn die geüpdatet moeten worden tijdens de test.

#### 1.1: Check Huidige Situatie

Voer deze query uit in Supabase SQL Editor om te zien welke pelgrims momenteel geüpdatet moeten worden:

```sql
-- Check welke pelgrims momenteel geüpdatet moeten worden
SELECT 
  o.id AS organisatie_id,
  o.bedrijfsnaam,
  COUNT(*) AS pelgrims_met_update_nodig
FROM organisaties o
CROSS JOIN LATERAL get_pilgrims_with_trip_windows(
  o.id,
  (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Amsterdam')::DATE
) AS pelgrims
WHERE o.status = 'actief'
GROUP BY o.id, o.bedrijfsnaam
ORDER BY pelgrims_met_update_nodig DESC;
```

**Als er 0 pelgrims zijn die geüpdatet moeten worden**, moet je testdata aanmaken (zie Stap 1.2).

**Als er al pelgrims zijn die geüpdatet moeten worden**, kun je doorgaan naar Stap 2.

#### 1.2: Maak Testdata (indien nodig)

**Optie A: Pas bestaande trip data aan**

Pas een bestaande trip aan zodat pelgrims binnen het toegangswindow vallen:

```sql
-- Vind een actieve trip
SELECT 
  t.id AS trip_id,
  t.startdatum,
  t.einddatum,
  t.toon_reisschema_dagen_voor_vertrek,
  t.auto_deactiveer_pelgrims_dagen_na_reis,
  COUNT(tp.pilgrim_id) AS aantal_pelgrims
FROM trips t
JOIN trip_pilgrims tp ON tp.trip_id = t.id
WHERE t.status = 'actief'
  AND t.startdatum IS NOT NULL
  AND t.einddatum IS NOT NULL
GROUP BY t.id, t.startdatum, t.einddatum, t.toon_reisschema_dagen_voor_vertrek, t.auto_deactiveer_pelgrims_dagen_na_reis
LIMIT 5;
```

**Pas dan de trip aan zodat pelgrims binnen het window vallen:**

```sql
-- Vervang {TRIP_ID} met een trip_id uit de query hierboven
-- Pas startdatum aan zodat vandaag binnen het toegangswindow valt
UPDATE trips
SET 
  startdatum = (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Amsterdam')::DATE + INTERVAL '5 days',
  einddatum = (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Amsterdam')::DATE + INTERVAL '10 days',
  toon_reisschema_dagen_voor_vertrek = 7,  -- Window start 7 dagen voor startdatum
  auto_deactiveer_pelgrims_dagen_na_reis = 3  -- Window eind 3 dagen na einddatum
WHERE id = '{TRIP_ID}';
```

**Verifieer dat pelgrims nu geüpdatet moeten worden:**

```sql
-- Check of er nu pelgrims zijn die geüpdatet moeten worden
SELECT 
  o.id AS organisatie_id,
  o.bedrijfsnaam,
  COUNT(*) AS pelgrims_met_update_nodig
FROM organisaties o
CROSS JOIN LATERAL get_pilgrims_with_trip_windows(
  o.id,
  (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Amsterdam')::DATE
) AS pelgrims
WHERE o.status = 'actief'
GROUP BY o.id, o.bedrijfsnaam
ORDER BY pelgrims_met_update_nodig DESC;
```

**Optie B: Zet pelgrim status handmatig op verkeerde waarde**

Als er al pelgrims zijn met trips, maar ze hebben al de juiste status, kun je de status tijdelijk verkeerd zetten:

```sql
-- Vind pelgrims die binnen trip window vallen maar status 'inactief' hebben
-- (terwijl ze 'actief' zouden moeten zijn)
SELECT 
  u.id AS user_id,
  u.status AS huidige_status,
  p.id AS pilgrim_id,
  t.id AS trip_id,
  t.startdatum,
  t.einddatum
FROM users u
JOIN pilgrims p ON u.auth_user_id = p.auth_user_id AND u.organisatie_id = p.organisatie_id
JOIN trip_pilgrims tp ON tp.pilgrim_id = p.id
JOIN trips t ON tp.trip_id = t.id
WHERE u.status = 'inactief'
  AND (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Amsterdam')::DATE 
      BETWEEN (t.startdatum - COALESCE(t.toon_reisschema_dagen_voor_vertrek, 0))
      AND (t.einddatum + COALESCE(t.auto_deactiveer_pelgrims_dagen_na_reis, 0))
LIMIT 5;

-- Zet status tijdelijk op 'inactief' (als ze 'actief' zouden moeten zijn)
-- Dit zorgt ervoor dat de cronjob ze naar 'actief' update
UPDATE users
SET status = 'inactief'
WHERE id IN (
  SELECT u.id
  FROM users u
  JOIN pilgrims p ON u.auth_user_id = p.auth_user_id AND u.organisatie_id = p.organisatie_id
  JOIN trip_pilgrims tp ON tp.pilgrim_id = p.id
  JOIN trips t ON tp.trip_id = t.id
  WHERE u.status = 'actief'
    AND (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Amsterdam')::DATE 
        BETWEEN (t.startdatum - COALESCE(t.toon_reisschema_dagen_voor_vertrek, 0))
        AND (t.einddatum + COALESCE(t.auto_deactiveer_pelgrims_dagen_na_reis, 0))
  LIMIT 5
);
```

**Verificatie**:

```sql
-- Check of er nu pelgrims zijn die geüpdatet moeten worden
SELECT * FROM get_pilgrims_with_trip_windows(
  '5a415c4b-e327-4056-a504-7f3e55c7e19c'::UUID,  -- Vervang met je organisatie_id
  (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Amsterdam')::DATE
);
```

---

### Stap 2: Pas Cron Schedule Aan

**Doel**: Pas de workflow schedule aan zodat deze over 2-3 minuten automatisch afgaat.

#### 2.1: Bereken de Nieuwe Cron Tijd

**Cron syntax**: `minuut uur dag maand dag-van-week` (in UTC)

**Voorbeeld**: Als het nu 17:00 UTC is en je wilt dat de workflow over 3 minuten draait:
- Nieuwe tijd: 17:03 UTC
- Cron: `3 17 * * *`

**Bereken jouw tijd**:
1. Check huidige UTC tijd: `date -u` (in terminal) of gebruik online UTC clock
2. Tel 2-3 minuten op
3. Gebruik die tijd in cron format

**Voorbeeld berekening**:
- Huidige tijd: 17:00 UTC
- Gewenste tijd: 17:03 UTC (over 3 minuten)
- Cron: `3 17 * * *`

#### 2.2: Pas Workflow Bestand Aan

**Bestand**: `.github/workflows/update-pilgrim-status-cronjob.yml`

**Locatie**: Open het bestand in je IDE of editor

**Huidige inhoud** (regels 3-7):
```yaml
on:
  schedule:
    # Dagelijks om 23:01 UTC (= 00:01 CET winter, 01:01 CEST zomer)
    - cron: '1 23 * * *'
  workflow_dispatch: # Optioneel: handmatig triggeren
```

**Wijziging**:

1. **Vind de schedule sectie** (regel 4-6)
2. **Pas de cron tijd aan** naar jouw berekende test tijd
3. **Voeg comment toe** dat dit TEST MODE is

**Voorbeeld wijziging**:
```yaml
on:
  schedule:
    # TEST MODE: Over 3 minuten (vervang met jouw berekende tijd)
    # ⚠️ BELANGRIJK: Zet dit terug naar '1 23 * * *' na de test!
    - cron: '17 18 * * *'  # ⚠️ VERVANG MET JOUW BEREKENDE TIJD (minuut uur in UTC)
  workflow_dispatch: # Optioneel: handmatig triggeren
```

**Stap-voor-stap**:

1. **Open het bestand**:
   ```bash
   # Via terminal
   code .github/workflows/update-pilgrim-status-cronjob.yml
   
   # Of open in je IDE
   ```

2. **Zoek regel 6** (de regel met `- cron: '1 23 * * *'`)

3. **Vervang de cron waarde**:
   - **Oud**: `'1 23 * * *'`
   - **Nieuw**: `'17 18 * * *'` (of jouw berekende tijd)
   - **Format**: `'minuut uur * * *'` (alleen minuut en uur zijn belangrijk voor test)

4. **Update de comment** (regel 5):
   - **Oud**: `# Dagelijks om 23:01 UTC (= 00:01 CET winter, 01:01 CEST zomer)`
   - **Nieuw**: `# TEST MODE: Over 3 minuten (vervang met jouw berekende tijd)`

5. **Voeg waarschuwing toe** (optioneel, maar aanbevolen):
   ```yaml
   on:
     schedule:
       # TEST MODE: Over 3 minuten (vervang met jouw berekende tijd)
       # ⚠️ BELANGRIJK: Zet dit terug naar '1 23 * * *' na de test!
       - cron: '17 18 * * *'  # ⚠️ VERVANG MET JOUW BEREKENDE TIJD
     workflow_dispatch: # Optioneel: handmatig triggeren
   ```

**Cron Syntax Uitleg**:

```
'minuut uur dag maand dag-van-week'
```

- **minuut**: 0-59 (bijv. `17` = 17 minuten)
- **uur**: 0-23 (bijv. `18` = 18:00 UTC)
- **dag**: `*` = elke dag
- **maand**: `*` = elke maand
- **dag-van-week**: `*` = elke dag van de week

**Voorbeelden**:
- `'17 18 * * *'` = Elke dag om 18:17 UTC
- `'5 20 * * *'` = Elke dag om 20:05 UTC
- `'0 19 * * *'` = Elke dag om 19:00 UTC

**Bereken jouw test tijd**:

1. **Check huidige UTC tijd**:
   ```bash
   date -u
   # Output: Wed Nov 19 18:14:27 UTC 2025
   ```

2. **Tel 2-3 minuten op**:
   - Huidige tijd: 18:14 UTC
   - Test tijd: 18:17 UTC (over 3 minuten)
   - Cron: `'17 18 * * *'`

3. **Of gebruik online UTC clock**:
   - Ga naar: https://time.is/UTC
   - Tel 2-3 minuten op
   - Gebruik die tijd in cron format

**Let op**: 
- ✅ Gebruik **UTC tijd** (niet lokale tijd!)
- ✅ Cron syntax: `'minuut uur * * *'` (alleen minuut en uur zijn belangrijk)
- ✅ Voor test: gebruik vandaag's tijd + 2-3 minuten
- ⚠️ **BELANGRIJK**: Zet dit terug naar `'1 23 * * *'` na de test!

**Verificatie**:

Na het aanpassen, check of het bestand correct is:

```bash
# Check de cron regel
grep -A 2 "schedule:" .github/workflows/update-pilgrim-status-cronjob.yml
```

**Verwachte output**:
```yaml
  schedule:
    # TEST MODE: Over 3 minuten (vervang met jouw berekende tijd)
    - cron: '17 18 * * *'
```

**Foutmeldingen voorkomen**:

- ❌ **Fout**: `'17 18 * * *'` (zonder quotes) → Gebruik quotes!
- ❌ **Fout**: `'17:18 * * * *'` (met dubbele punt) → Gebruik spatie!
- ❌ **Fout**: `'17 18'` (zonder asterisken) → Gebruik `'17 18 * * *'`!
- ✅ **Correct**: `'17 18 * * *'` (met quotes en asterisken)

#### 2.3: Commit en Push

```bash
git add .github/workflows/update-pilgrim-status-cronjob.yml
git commit -m "TEST: Temporarily adjust cron schedule for testing (revert after test)"
git push origin feature/fix-edge-function-cronjob
```

**Belangrijk**: 
- Push naar `main` branch als de workflow daar staat
- Of push naar je feature branch en merge naar main

---

### Stap 3: Wacht en Monitor

**Doel**: Wacht tot de workflow automatisch draait en monitor de uitvoering.

#### 3.1: Wacht tot de Scheduled Tijd

- Wacht tot de berekende tijd (bijv. 17:03 UTC)
- Check de huidige UTC tijd: https://time.is/UTC

#### 3.2: Monitor in GitHub Actions

1. Ga naar: https://github.com/rihlaah/rihlaah-mvp/actions
2. Selecteer "Update Pilgrim Status Daily Cronjob"
3. Wacht tot je een nieuwe run ziet verschijnen (kan 1-2 minuten duren na de scheduled tijd)
4. Klik op de run om de logs te bekijken

#### 3.3: Verifieer Succes

**Check in GitHub Actions logs**:
- ✅ HTTP Status Code: 200
- ✅ Response bevat `"success": true`
- ✅ Statistieken worden gelogd
- ✅ Geen errors

**Check in Database**:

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
  AND created_at >= NOW() - INTERVAL '10 minutes'
ORDER BY created_at DESC;
```

Je zou nieuwe entries moeten zien met `update_type = 'cronjob'` en `created_at` rond de test tijd.

**Check Status Updates**:

```sql
-- Check of pelgrim statussen zijn geüpdatet
SELECT 
  u.id AS user_id,
  u.status AS huidige_status,
  p.id AS pilgrim_id
FROM users u
JOIN pilgrims p ON u.auth_user_id = p.auth_user_id AND u.organisatie_id = p.organisatie_id
WHERE u.id IN (
  SELECT user_id 
  FROM pilgrim_status_updates_log 
  WHERE update_type = 'cronjob' 
    AND created_at >= NOW() - INTERVAL '10 minutes'
);
```

---

### Stap 4: Reset Cron Schedule

**⚠️ BELANGRIJK**: Zet de cron schedule terug naar de originele tijd na de test!

#### 4.1: Pas Workflow Bestand Terug

**Bestand**: `.github/workflows/update-pilgrim-status-cronjob.yml`

**Wijziging**:
```yaml
on:
  schedule:
    # Dagelijks om 23:01 UTC (= 00:01 CET winter, 01:01 CEST zomer)
    - cron: '1 23 * * *'  # ✅ Originele tijd
  workflow_dispatch: # Optioneel: handmatig triggeren
```

#### 4.2: Commit en Push

```bash
git add .github/workflows/update-pilgrim-status-cronjob.yml
git commit -m "Revert cron schedule to production time (23:01 UTC)"
git push origin feature/fix-edge-function-cronjob
```

**Of als je op main werkt**:
```bash
git push origin main
```

---

### Stap 5: Cleanup Testdata (Optioneel)

**Als je testdata hebt aangemaakt**, kun je deze terugzetten:

#### 5.1: Reset Trip Data (als je Optie A hebt gebruikt)

```sql
-- Zet trip data terug naar originele waarden
-- (Pas aan met de originele waarden die je had)
UPDATE trips
SET 
  startdatum = '{ORIGINELE_STARTDATUM}',
  einddatum = '{ORIGINELE_EINDDATUM}',
  toon_reisschema_dagen_voor_vertrek = {ORIGINELE_WAARDE},
  auto_deactiveer_pelgrims_dagen_na_reis = {ORIGINELE_WAARDE}
WHERE id = '{TRIP_ID}';
```

#### 5.2: Reset User Status (als je Optie B hebt gebruikt)

```sql
-- Zet user statussen terug naar wat ze zouden moeten zijn
-- (Dit wordt automatisch gedaan door de cronjob, maar je kunt het handmatig doen)
UPDATE users
SET status = CASE 
  WHEN EXISTS (
    SELECT 1 
    FROM pilgrims p
    JOIN trip_pilgrims tp ON tp.pilgrim_id = p.id
    JOIN trips t ON tp.trip_id = t.id
    WHERE p.auth_user_id = users.auth_user_id
      AND p.organisatie_id = users.organisatie_id
      AND (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Amsterdam')::DATE 
          BETWEEN (t.startdatum - COALESCE(t.toon_reisschema_dagen_voor_vertrek, 0))
          AND (t.einddatum + COALESCE(t.auto_deactiveer_pelgrims_dagen_na_reis, 0))
  ) THEN 'actief'
  ELSE 'inactief'
END
WHERE id IN (
  SELECT user_id 
  FROM pilgrim_status_updates_log 
  WHERE update_type = 'cronjob' 
    AND created_at >= NOW() - INTERVAL '10 minutes'
);
```

**Let op**: Cleanup is optioneel. De cronjob zal de statussen automatisch corrigeren bij de volgende run.

---

## ✅ Verificatie Checklist

Na de test, verifieer:

- [ ] Workflow is automatisch getriggerd op de scheduled tijd
- [ ] Workflow logs tonen succesvolle uitvoering
- [ ] HTTP Status Code is 200
- [ ] Response bevat `"success": true`
- [ ] Database logs tonen nieuwe entries met `update_type = 'cronjob'`
- [ ] Pelgrim statussen zijn correct geüpdatet
- [ ] Cron schedule is teruggezet naar originele tijd (23:01 UTC)
- [ ] Workflow badge toont groene status

---

## 🔧 Troubleshooting

### Workflow draait niet automatisch

**Mogelijke oorzaken**:
- Cron tijd is verkeerd berekend (check UTC tijd)
- Workflow is niet gepusht naar main branch
- GitHub heeft de workflow nog niet gedetecteerd (wacht 1-2 minuten)

**Oplossing**:
- Verifieer UTC tijd: https://time.is/UTC
- Check of workflow op main branch staat
- Wacht 2-3 minuten na push

### Workflow draait maar er zijn geen updates

**Mogelijke oorzaken**:
- Geen pelgrims die geüpdatet moeten worden
- Testdata is niet correct voorbereid

**Oplossing**:
- Check testdata met verificatie queries
- Verifieer dat pelgrims binnen trip window vallen

### Workflow faalt

**Check**:
- GitHub Actions logs voor error messages
- Edge Function logs in Supabase Dashboard
- GitHub Secrets zijn correct geconfigureerd

---

## 📝 Notities

- **Test tijd**: Gebruik UTC tijd voor cron schedule
- **Wacht tijd**: GitHub Actions kan 1-2 minuten vertraging hebben
- **Cleanup**: Testdata cleanup is optioneel, cronjob corrigeert automatisch
- **Reset**: Vergeet niet de cron schedule terug te zetten!

---

## 🎯 Samenvatting

1. **Voorbereiden**: Maak testdata zodat er pelgrims zijn die geüpdatet moeten worden
2. **Aanpassen**: Pas cron schedule aan naar tijd over 2-3 minuten
3. **Pushen**: Commit en push naar GitHub
4. **Wachten**: Wacht tot de scheduled tijd
5. **Verifiëren**: Check GitHub Actions logs en database
6. **Resetten**: Zet cron schedule terug naar 23:01 UTC

**Tijdsduur**: Ongeveer 5-10 minuten voor de volledige test

