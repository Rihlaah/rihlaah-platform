-- ============================================
-- Fase 5.3: Configureer Cronjob Scheduling
-- ============================================
-- Dit script helpt je de cronjob te configureren voor dagelijkse status updates

-- ============================================
-- Stap 1: Check of pg_cron extensie beschikbaar is
-- ============================================
SELECT 
  extname,
  extversion
FROM pg_extension 
WHERE extname = 'pg_cron';

-- Als er geen resultaat is, is pg_cron niet beschikbaar
-- Gebruik dan Optie B (externe cron service)

-- ============================================
-- Stap 2: Check of net extensie beschikbaar is (voor HTTP calls)
-- ============================================
SELECT 
  extname,
  extversion
FROM pg_extension 
WHERE extname = 'pg_net';

-- Als pg_net niet beschikbaar is, moet je Optie B gebruiken

-- ============================================
-- Optie A: Supabase pg_cron (indien beschikbaar)
-- ============================================
-- Vervang de volgende waarden:
-- - <API_URL>: Je Vercel/Next.js API URL (bijv. https://your-app.vercel.app)
-- - <CRON_SECRET>: Je CRON_SECRET environment variable waarde

-- Check of cronjob al bestaat
SELECT 
  jobid,
  schedule,
  command,
  nodename,
  nodeport,
  database,
  username,
  active
FROM cron.job
WHERE jobname = 'update-pilgrim-status-daily';

-- Als de cronjob al bestaat, verwijder deze eerst:
-- SELECT cron.unschedule('update-pilgrim-status-daily');

-- Maak nieuwe cronjob
-- ⚠️ BELANGRIJK: Vervang <API_URL> en <CRON_SECRET> met echte waarden!
/*
SELECT cron.schedule(
  'update-pilgrim-status-daily',
  '1 0 * * *', -- Dagelijks om 00:01 (CET/CEST - let op: dit is UTC tijd!)
  $$
  SELECT net.http_post(
    url := '<API_URL>/api/cron/update-pilgrim-status',
    headers := jsonb_build_object(
      'Authorization', 'Bearer <CRON_SECRET>',
      'Content-Type', 'application/json'
    )
  );
  $$
);
*/

-- ============================================
-- Verificatie: Check of cronjob is aangemaakt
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
-- Handmatige test van de cronjob functie
-- ============================================
-- Test de HTTP call handmatig (vervang <API_URL> en <CRON_SECRET>):
/*
SELECT net.http_post(
  url := '<API_URL>/api/cron/update-pilgrim-status',
  headers := jsonb_build_object(
    'Authorization', 'Bearer <CRON_SECRET>',
    'Content-Type', 'application/json'
  )
) AS test_result;
*/

-- ============================================
-- Verwijder cronjob (indien nodig)
-- ============================================
-- SELECT cron.unschedule('update-pilgrim-status-daily');

