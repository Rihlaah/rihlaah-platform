-- ============================================
-- Test: Cronjob Database Functie
-- ============================================
-- Test de database functie die door de cronjob wordt gebruikt

-- Test 1: Test functie met huidige datum
SELECT * FROM get_pilgrims_with_trip_windows(
  '5a415c4b-e327-4056-a504-7f3e55c7e19c'::UUID, -- Vervang met organisatie_id
  (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Amsterdam')::DATE
);

-- Test 2: Test functie met specifieke datum (bijv. gisteren)
SELECT * FROM get_pilgrims_with_trip_windows(
  '5a415c4b-e327-4056-a504-7f3e55c7e19c'::UUID, -- Vervang met organisatie_id
  (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Amsterdam')::DATE - INTERVAL '1 day'
);

-- Test 3: Test functie met toekomstige datum
SELECT * FROM get_pilgrims_with_trip_windows(
  '5a415c4b-e327-4056-a504-7f3e55c7e19c'::UUID, -- Vervang met organisatie_id
  (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Amsterdam')::DATE + INTERVAL '7 days'
);

-- Test 4: Check hoeveel pelgrims update nodig hebben per organisatie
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

-- Test 5: Simuleer cronjob logica voor één organisatie
DO $$
DECLARE
  test_org_id UUID := '5a415c4b-e327-4056-a504-7f3e55c7e19c'; -- Vervang met organisatie_id
  current_date_local DATE;
  pelgrim_record RECORD;
  update_count INTEGER := 0;
BEGIN
  current_date_local := (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Amsterdam')::DATE;
  
  RAISE NOTICE '=== SIMULATIE CRONJOB ===';
  RAISE NOTICE 'Current date (Europe/Amsterdam): %', current_date_local;
  RAISE NOTICE 'Organisatie ID: %', test_org_id;
  
  FOR pelgrim_record IN
    SELECT * FROM get_pilgrims_with_trip_windows(
      test_org_id,
      current_date_local
    )
  LOOP
    RAISE NOTICE 'Pelgrim %: % → %', 
      pelgrim_record.user_id, 
      pelgrim_record.huidige_status, 
      pelgrim_record.moet_actief_zijn_status;
    update_count := update_count + 1;
  END LOOP;
  
  RAISE NOTICE 'Totaal pelgrims die update nodig hebben: %', update_count;
END $$;

-- Test 6: Check recente cronjob logs
SELECT 
  id,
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

