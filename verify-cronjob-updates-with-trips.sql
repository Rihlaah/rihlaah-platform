-- ============================================
-- Verificatie Query: Cronjob Updates met Trip Informatie
-- ============================================
-- Deze query toont alle cronjob updates met trip informatie
-- zodat je kunt valideren of pelgrims correct zijn gedeactiveerd

SELECT 
  log.user_id,
  log.organisatie_id,
  log.oude_status,
  log.nieuwe_status,
  log.trip_id,
  t.reisnaam AS trip_naam,
  t.startdatum AS trip_startdatum,
  t.einddatum AS trip_einddatum,
  t.auto_deactiveer_pelgrims_dagen_na_reis,
  t.toon_reisschema_dagen_voor_vertrek,
  -- Bereken toegangswindow voor deze trip
  (t.startdatum - COALESCE(t.toon_reisschema_dagen_voor_vertrek, 0)) AS window_start,
  (t.einddatum + COALESCE(t.auto_deactiveer_pelgrims_dagen_na_reis, 0)) AS window_end,
  -- Check of current date binnen window valt
  CASE 
    WHEN (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Amsterdam')::DATE 
         BETWEEN (t.startdatum - COALESCE(t.toon_reisschema_dagen_voor_vertrek, 0)) 
         AND (t.einddatum + COALESCE(t.auto_deactiveer_pelgrims_dagen_na_reis, 0))
    THEN '✅ Binnen window (zou actief moeten zijn)'
    ELSE '❌ Buiten window (zou inactief moeten zijn)'
  END AS window_status_check,
  log.reden,
  log.update_type,
  log.created_at
FROM pilgrim_status_updates_log log
LEFT JOIN trips t ON t.id = log.trip_id
WHERE log.update_type = 'cronjob'
ORDER BY log.created_at DESC;

-- ============================================
-- Alternatief: Als je alleen de pelgrims wilt zien die zijn geupdate
-- ============================================
-- Deze query toont ook de pelgrim informatie

SELECT 
  log.user_id,
  u.email AS user_email,
  p.voornaam AS pelgrim_voornaam,
  p.achternaam AS pelgrim_achternaam,
  log.organisatie_id,
  o.bedrijfsnaam AS organisatie_naam,
  log.oude_status,
  log.nieuwe_status,
  log.trip_id,
  t.reisnaam AS trip_naam,
  t.startdatum AS trip_startdatum,
  t.einddatum AS trip_einddatum,
  t.auto_deactiveer_pelgrims_dagen_na_reis,
  t.toon_reisschema_dagen_voor_vertrek,
  -- Bereken toegangswindow
  (t.startdatum - COALESCE(t.toon_reisschema_dagen_voor_vertrek, 0)) AS window_start,
  (t.einddatum + COALESCE(t.auto_deactiveer_pelgrims_dagen_na_reis, 0)) AS window_end,
  -- Check of current date binnen window valt
  CASE 
    WHEN (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Amsterdam')::DATE 
         BETWEEN (t.startdatum - COALESCE(t.toon_reisschema_dagen_voor_vertrek, 0)) 
         AND (t.einddatum + COALESCE(t.auto_deactiveer_pelgrims_dagen_na_reis, 0))
    THEN '✅ Binnen window (zou actief moeten zijn)'
    ELSE '❌ Buiten window (zou inactief moeten zijn)'
  END AS window_status_check,
  log.reden,
  log.update_type,
  log.created_at
FROM pilgrim_status_updates_log log
LEFT JOIN trips t ON t.id = log.trip_id
LEFT JOIN users u ON u.id = log.user_id
LEFT JOIN pilgrims p ON p.auth_user_id = u.auth_user_id AND p.organisatie_id = u.organisatie_id
LEFT JOIN organisaties o ON o.id = log.organisatie_id
WHERE log.update_type = 'cronjob'
ORDER BY log.created_at DESC;

