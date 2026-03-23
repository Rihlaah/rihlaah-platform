-- ============================================
-- Test: update_pilgrim_status_for_user functie handmatig
-- ============================================
-- Vervang de UUIDs met de juiste waarden uit jouw database

-- Test 1: Check huidige status en trips
SELECT 
  u.id AS user_id,
  u.status AS huidige_status,
  u.organisatie_id,
  p.id AS pilgrim_id,
  p.voornaam,
  p.achternaam,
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
FROM users u
JOIN pilgrims p ON u.auth_user_id = p.auth_user_id 
                AND u.organisatie_id = p.organisatie_id
JOIN trip_pilgrims tp ON tp.pilgrim_id = p.id
JOIN trips t ON tp.trip_id = t.id
WHERE u.id = '3947c588-00a1-45e9-8d6b-c2eca62e7df6' -- Vervang met user_id
  AND u.organisatie_id = '5a415c4b-e327-4056-a504-7f3e55c7e19c'; -- Vervang met organisatie_id

-- Test 2: Test de functie logica handmatig
DO $$
DECLARE
  test_user_id UUID := '3947c588-00a1-45e9-8d6b-c2eca62e7df6'; -- Vervang met user_id
  test_organisatie_id UUID := '5a415c4b-e327-4056-a504-7f3e55c7e19c'; -- Vervang met organisatie_id
  current_date_local DATE;
  binnen_window BOOLEAN;
  oude_status VARCHAR(20);
  nieuwe_status VARCHAR(20);
BEGIN
  current_date_local := (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Amsterdam')::DATE;
  
  RAISE NOTICE '=== TEST update_pilgrim_status_for_user ===';
  RAISE NOTICE 'Current date (Europe/Amsterdam): %', current_date_local;
  RAISE NOTICE 'User ID: %', test_user_id;
  RAISE NOTICE 'Organisatie ID: %', test_organisatie_id;
  
  -- Haal huidige status op
  SELECT status INTO oude_status
  FROM users
  WHERE id = test_user_id
    AND organisatie_id = test_organisatie_id;
  
  RAISE NOTICE 'Huidige status: %', oude_status;
  
  -- Check of pelgrim binnen het toegangswindow valt
  SELECT COALESCE(BOOL_OR(
    current_date_local BETWEEN 
      (t.startdatum - COALESCE(t.toon_reisschema_dagen_voor_vertrek, 0)) AND
      (t.einddatum + COALESCE(t.auto_deactiveer_pelgrims_dagen_na_reis, 0))
  ), false) INTO binnen_window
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
  
  -- Bepaal nieuwe status
  IF binnen_window THEN
    nieuwe_status := 'actief';
  ELSE
    nieuwe_status := 'inactief';
  END IF;
  
  RAISE NOTICE 'Nieuwe status: %', nieuwe_status;
  RAISE NOTICE 'Status moet worden geüpdatet: %', (oude_status != nieuwe_status);
  
  -- Roep de functie aan
  PERFORM update_pilgrim_status_for_user(test_user_id, test_organisatie_id);
  
  RAISE NOTICE 'Functie uitgevoerd';
  
  -- Check status na update
  SELECT status INTO oude_status
  FROM users
  WHERE id = test_user_id
    AND organisatie_id = test_organisatie_id;
  
  RAISE NOTICE 'Status na update: %', oude_status;
END $$;

-- Test 3: Check status na functie call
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

-- Test 4: Check log entries
SELECT *
FROM pilgrim_status_updates_log
WHERE user_id = '3947c588-00a1-45e9-8d6b-c2eca62e7df6' -- Vervang met user_id
ORDER BY created_at DESC
LIMIT 5;

