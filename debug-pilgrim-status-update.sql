-- ============================================
-- Debug: Test update_pilgrim_status_for_user functie
-- ============================================
-- Gebruik dit script om te testen of de functie correct werkt

-- Test 1: Check of functie bestaat
SELECT 
  proname AS function_name,
  pg_get_function_arguments(oid) AS arguments,
  pg_get_functiondef(oid) AS definition
FROM pg_proc
WHERE proname = 'update_pilgrim_status_for_user';

-- Test 2: Test de functie met een specifieke user
-- Vervang de UUIDs met de juiste waarden
DO $$
DECLARE
  test_user_id UUID := '3947c588-00a1-45e9-8d6b-c2eca62e7df6'; -- Vervang met user_id
  test_organisatie_id UUID := '5a415c4b-e327-4056-a504-7f3e55c7e19c'; -- Vervang met organisatie_id
  current_date_local DATE;
  window_start DATE;
  window_end DATE;
  binnen_window BOOLEAN;
BEGIN
  current_date_local := (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Amsterdam')::DATE;
  
  RAISE NOTICE 'Current date (Europe/Amsterdam): %', current_date_local;
  
  -- Check alle trips voor deze user
  SELECT 
    BOOL_OR(
      current_date_local BETWEEN 
        (t.startdatum - COALESCE(t.toon_reisschema_dagen_voor_vertrek, 0)) AND
        (t.einddatum + COALESCE(t.auto_deactiveer_pelgrims_dagen_na_reis, 0))
    ),
    MIN(t.startdatum - COALESCE(t.toon_reisschema_dagen_voor_vertrek, 0)) AS earliest_window_start,
    MAX(t.einddatum + COALESCE(t.auto_deactiveer_pelgrims_dagen_na_reis, 0)) AS latest_window_end
  INTO binnen_window, window_start, window_end
  FROM trip_pilgrims tp
  JOIN trips t ON tp.trip_id = t.id
  JOIN pilgrims p ON tp.pilgrim_id = p.id
  JOIN users u ON u.auth_user_id = p.auth_user_id 
               AND u.organisatie_id = p.organisatie_id
  WHERE u.id = test_user_id
    AND u.organisatie_id = test_organisatie_id
    AND t.organisatie_id = test_organisatie_id
    AND t.startdatum IS NOT NULL
    AND t.einddatum IS NOT NULL
    AND current_date_local <= ((t.einddatum + COALESCE(t.auto_deactiveer_pelgrims_dagen_na_reis, 0)) + INTERVAL '30 days');
  
  RAISE NOTICE 'Binnen window: %', binnen_window;
  RAISE NOTICE 'Window start: %', window_start;
  RAISE NOTICE 'Window end: %', window_end;
  
  IF binnen_window THEN
    RAISE NOTICE 'Verwachte status: actief';
  ELSE
    RAISE NOTICE 'Verwachte status: inactief';
  END IF;
  
  -- Roep de functie aan
  PERFORM update_pilgrim_status_for_user(test_user_id, test_organisatie_id);
  
  RAISE NOTICE 'Functie uitgevoerd';
END $$;

-- Test 3: Check huidige status na functie call
SELECT 
  u.id,
  u.status,
  u.organisatie_id,
  p.id AS pilgrim_id,
  p.voornaam,
  p.achternaam
FROM users u
JOIN pilgrims p ON u.auth_user_id = p.auth_user_id 
                AND u.organisatie_id = p.organisatie_id
WHERE u.id = '3947c588-00a1-45e9-8d6b-c2eca62e7df6' -- Vervang met user_id
  AND u.organisatie_id = '5a415c4b-e327-4056-a504-7f3e55c7e19c'; -- Vervang met organisatie_id

-- Test 4: Check alle trips voor deze pelgrim
SELECT 
  t.id AS trip_id,
  t.reisnaam,
  t.startdatum,
  t.einddatum,
  t.toon_reisschema_dagen_voor_vertrek,
  t.auto_deactiveer_pelgrims_dagen_na_reis,
  (t.startdatum - COALESCE(t.toon_reisschema_dagen_voor_vertrek, 0)) AS window_start,
  (t.einddatum + COALESCE(t.auto_deactiveer_pelgrims_dagen_na_reis, 0)) AS window_end,
  (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Amsterdam')::DATE AS current_date,
  CASE 
    WHEN (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Amsterdam')::DATE BETWEEN 
      (t.startdatum - COALESCE(t.toon_reisschema_dagen_voor_vertrek, 0)) AND
      (t.einddatum + COALESCE(t.auto_deactiveer_pelgrims_dagen_na_reis, 0))
    THEN 'BINNEN window'
    ELSE 'BUITEN window'
  END AS window_status
FROM trip_pilgrims tp
JOIN trips t ON tp.trip_id = t.id
JOIN pilgrims p ON tp.pilgrim_id = p.id
JOIN users u ON u.auth_user_id = p.auth_user_id 
             AND u.organisatie_id = p.organisatie_id
WHERE u.id = '3947c588-00a1-45e9-8d6b-c2eca62e7df6' -- Vervang met user_id
  AND u.organisatie_id = '5a415c4b-e327-4056-a504-7f3e55c7e19c' -- Vervang met organisatie_id
  AND t.startdatum IS NOT NULL
  AND t.einddatum IS NOT NULL;

