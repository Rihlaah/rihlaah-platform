-- ============================================
-- Setup: pg_cron voor Edge Function Scheduling
-- ============================================
-- Dit script configureert pg_cron om de Edge Function dagelijks aan te roepen
-- Dit is de echte manier om cronjobs binnen Supabase te doen (niet via config.toml)

-- ============================================
-- Stap 1: Check of pg_cron extensie beschikbaar is
-- ============================================
SELECT 
  extname,
  extversion,
  CASE 
    WHEN extname = 'pg_cron' THEN '✅ pg_cron is beschikbaar'
    ELSE '❌ pg_cron is NIET beschikbaar'
  END AS status
FROM pg_extension 
WHERE extname = 'pg_cron';

-- Als er geen resultaat is, moet je pg_cron activeren via Supabase Dashboard:
-- Database → Extensions → Zoek "pg_cron" → Enable

-- ============================================
-- Stap 2: Check of pg_net extensie beschikbaar is
-- ============================================
SELECT 
  extname,
  extversion,
  CASE 
    WHEN extname = 'pg_net' THEN '✅ pg_net is beschikbaar'
    ELSE '❌ pg_net is NIET beschikbaar'
  END AS status
FROM pg_extension 
WHERE extname = 'pg_net';

-- Als er geen resultaat is, moet je pg_net activeren via Supabase Dashboard:
-- Database → Extensions → Zoek "pg_net" → Enable

-- ============================================
-- Stap 3: Activeer extensies (als ze nog niet actief zijn)
-- ============================================
-- Uncomment de volgende regels als de extensies nog niet actief zijn:

-- CREATE EXTENSION IF NOT EXISTS pg_cron;
-- CREATE EXTENSION IF NOT EXISTS pg_net;

-- ============================================
-- Stap 4: Check of er al een cronjob bestaat
-- ============================================
SELECT 
  jobid,
  jobname,
  schedule,
  command,
  active,
  nodename
FROM cron.job
WHERE jobname = 'update-pilgrim-status-daily';

-- ============================================
-- Stap 5: Verwijder bestaande cronjob (indien nodig)
-- ============================================
-- Uncomment de volgende regel als je de bestaande cronjob wilt verwijderen:
-- SELECT cron.unschedule('update-pilgrim-status-daily');

-- ============================================
-- Stap 6: Maak nieuwe cronjob
-- ============================================
-- ⚠️ BELANGRIJK: Vervang de volgende waarden VOORDAT je dit script uitvoert:
-- - PROJECT_REF: Je Supabase Project Reference ID (bijv. wtukjbzgkimqfrotrneg)
--   → Vind je in: Dashboard → Settings → General → Reference ID
-- - SERVICE_ROLE_KEY: Je Supabase Service Role Key
--   → Vind je in: Dashboard → Settings → API → service_role key (secret)
--
-- Schedule: "1 23 * * *" = Dagelijks om 23:01 UTC (= 00:01 CET winter, 01:01 CEST zomer)

-- ⚠️ VERVANG DEZE WAARDEN:
DO $$
DECLARE
  project_ref TEXT := 'wtukjbzgkimqfrotrneg'; -- ⚠️ VERVANG MET JE PROJECT REF
  service_role_key TEXT := 'YOUR_SERVICE_ROLE_KEY_HERE'; -- ⚠️ VERVANG MET JE SERVICE ROLE KEY
  edge_function_url TEXT;
BEGIN
  -- Bouw de Edge Function URL
  edge_function_url := 'https://' || project_ref || '.supabase.co/functions/v1/update-pilgrim-status';
  
  -- Maak de cronjob
  PERFORM cron.schedule(
    'update-pilgrim-status-daily',
    '1 23 * * *', -- Dagelijks om 23:01 UTC (= 00:01 Europe/Amsterdam winter, 01:01 zomer)
    format($$
      SELECT net.http_post(
        url := '%s',
        headers := jsonb_build_object(
          'Authorization', 'Bearer %s',
          'Content-Type', 'application/json'
        ),
        body := '{}'::jsonb
      ) AS request_id;
    $$, edge_function_url, service_role_key)
  );
  
  RAISE NOTICE '✅ Cronjob "update-pilgrim-status-daily" is aangemaakt!';
  RAISE NOTICE 'Schedule: Dagelijks om 23:01 UTC (00:01 Europe/Amsterdam winter, 01:01 zomer)';
END $$;

-- ============================================
-- Stap 7: Verificatie - Check of cronjob is aangemaakt
-- ============================================
SELECT 
  jobid,
  jobname,
  schedule,
  command,
  active,
  nodename,
  CASE 
    WHEN active THEN '✅ Cronjob is ACTIEF'
    ELSE '❌ Cronjob is INACTIEF'
  END AS status
FROM cron.job
WHERE jobname = 'update-pilgrim-status-daily';

-- ============================================
-- Stap 8: Test de HTTP call handmatig (optioneel)
-- ============================================
-- ⚠️ VERVANG SERVICE_ROLE_KEY VOORDAT JE DIT UITVOERT:
/*
DO $$
DECLARE
  project_ref TEXT := 'wtukjbzgkimqfrotrneg'; -- ⚠️ VERVANG MET JE PROJECT REF
  service_role_key TEXT := 'YOUR_SERVICE_ROLE_KEY_HERE'; -- ⚠️ VERVANG MET JE SERVICE ROLE KEY
  edge_function_url TEXT;
  test_result BIGINT;
BEGIN
  edge_function_url := 'https://' || project_ref || '.supabase.co/functions/v1/update-pilgrim-status';
  
  SELECT net.http_post(
    url := edge_function_url,
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || service_role_key,
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb
  ) INTO test_result;
  
  RAISE NOTICE '✅ Test HTTP call uitgevoerd. Request ID: %', test_result;
END $$;
*/

-- ============================================
-- Stap 9: Check cronjob execution history
-- ============================================
-- Check wanneer de cronjob voor het laatst heeft gedraaid:
SELECT 
  j.jobid,
  j.jobname,
  j.schedule,
  jr.runid,
  jr.job_pid,
  jr.database,
  jr.username,
  jr.command,
  jr.status,
  jr.return_message,
  jr.start_time,
  jr.end_time,
  jr.end_time - jr.start_time AS duration
FROM cron.job j
LEFT JOIN cron.job_run_details jr ON j.jobid = jr.jobid
WHERE j.jobname = 'update-pilgrim-status-daily'
ORDER BY jr.start_time DESC
LIMIT 10;

-- ============================================
-- Troubleshooting
-- ============================================
-- Als de cronjob niet werkt:
-- 1. Check of pg_cron en pg_net extensies zijn geactiveerd
-- 2. Check of de Edge Function URL correct is
-- 3. Check of de Service Role Key correct is
-- 4. Check cron.job_run_details voor error messages
-- 5. Test de Edge Function handmatig via curl of de test query hierboven

