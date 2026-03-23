-- ============================================
-- Stap 4.6: Verificatie Queries
-- ============================================
-- Gebruik deze queries om te verifiëren dat de Edge Function cronjob correct werkt

-- ============================================
-- 1. Check of er updates zijn gelogd
-- ============================================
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
LIMIT 20;

-- ============================================
-- 2. Check recente status updates (laatste 24 uur)
-- ============================================
SELECT 
  COUNT(*) AS total_updates,
  COUNT(DISTINCT user_id) AS unique_users_updated,
  COUNT(DISTINCT organisatie_id) AS unique_organisations,
  MIN(created_at) AS first_update,
  MAX(created_at) AS last_update
FROM pilgrim_status_updates_log
WHERE update_type = 'cronjob'
  AND created_at >= NOW() - INTERVAL '24 hours';

-- ============================================
-- 3. Check welke pelgrims recent zijn geupdate
-- ============================================
SELECT 
  u.id AS user_id,
  u.email,
  u.status AS huidige_status,
  p.voornaam,
  p.achternaam,
  o.bedrijfsnaam AS organisatie_naam,
  log.oude_status,
  log.nieuwe_status,
  log.created_at AS update_tijd
FROM pilgrim_status_updates_log log
JOIN users u ON u.id = log.user_id
JOIN pilgrims p ON p.auth_user_id = u.auth_user_id AND p.organisatie_id = u.organisatie_id
JOIN organisaties o ON o.id = log.organisatie_id
WHERE log.update_type = 'cronjob'
  AND log.created_at >= NOW() - INTERVAL '24 hours'
ORDER BY log.created_at DESC
LIMIT 20;

-- ============================================
-- 4. Check of er pelgrims zijn die geupdate MOETEN worden
-- ============================================
-- Dit checkt of er pelgrims zijn die binnen het trip window vallen
-- maar nog niet de juiste status hebben

WITH current_date_local AS (
  SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Amsterdam')::DATE AS today
),
pelgrim_trips AS (
  SELECT DISTINCT
    u.id AS user_id,
    u.status AS huidige_status,
    t.id AS trip_id,
    t.startdatum,
    t.einddatum,
    t.toon_reisschema_dagen_voor_vertrek,
    t.auto_deactiveer_pilgrims_dagen_na_reis,
    (t.startdatum - COALESCE(t.toon_reisschema_dagen_voor_vertrek, 0)) AS window_start,
    (t.einddatum + COALESCE(t.auto_deactiveer_pilgrims_dagen_na_reis, 0)) AS window_end
  FROM users u
  JOIN pilgrims p ON u.auth_user_id = p.auth_user_id 
                  AND u.organisatie_id = p.organisatie_id
  JOIN trip_pilgrims tp ON tp.pilgrim_id = p.id
  JOIN trips t ON tp.trip_id = t.id
  CROSS JOIN current_date_local cdl
  WHERE t.startdatum IS NOT NULL
    AND t.einddatum IS NOT NULL
    AND cdl.today <= ((t.einddatum + COALESCE(t.auto_deactiveer_pilgrims_dagen_na_reis, 0)) + INTERVAL '30 days')
),
pelgrim_windows AS (
  SELECT
    user_id,
    MAX(huidige_status) AS huidige_status,
    BOOL_OR((SELECT today FROM current_date_local) BETWEEN window_start AND window_end) AS binnen_window
  FROM pelgrim_trips
  GROUP BY user_id
)
SELECT
  pw.user_id,
  u.email,
  pw.huidige_status,
  CASE 
    WHEN pw.binnen_window THEN 'actief'::VARCHAR(20)
    ELSE 'inactief'::VARCHAR(20)
  END AS moet_actief_zijn_status,
  CASE 
    WHEN pw.huidige_status != CASE 
      WHEN pw.binnen_window THEN 'actief'::VARCHAR(20)
      ELSE 'inactief'::VARCHAR(20)
    END THEN '❌ Moet geupdate worden'
    ELSE '✅ Status is correct'
  END AS status_check
FROM pelgrim_windows pw
JOIN users u ON u.id = pw.user_id
WHERE pw.huidige_status != CASE 
  WHEN pw.binnen_window THEN 'actief'::VARCHAR(20)
  ELSE 'inactief'::VARCHAR(20)
END
ORDER BY pw.user_id
LIMIT 20;

-- ============================================
-- 5. Check cronjob execution history (via logs)
-- ============================================
-- Deze query toont wanneer de cronjob voor het laatst heeft gedraaid
-- op basis van de logs

SELECT 
  DATE(created_at) AS execution_date,
  COUNT(*) AS total_updates,
  COUNT(DISTINCT user_id) AS unique_users,
  COUNT(DISTINCT organisatie_id) AS unique_organisations,
  MIN(created_at) AS first_update_time,
  MAX(created_at) AS last_update_time
FROM pilgrim_status_updates_log
WHERE update_type = 'cronjob'
GROUP BY DATE(created_at)
ORDER BY execution_date DESC
LIMIT 10;

-- ============================================
-- 6. Check voor errors in de logs
-- ============================================
-- Als er veel errors zijn, kan dit wijzen op problemen

SELECT 
  reden,
  COUNT(*) AS error_count,
  MAX(created_at) AS last_occurrence
FROM pilgrim_status_updates_log
WHERE update_type = 'cronjob'
  AND reden LIKE '%error%' OR reden LIKE '%Error%' OR reden LIKE '%ERROR%'
GROUP BY reden
ORDER BY error_count DESC;

