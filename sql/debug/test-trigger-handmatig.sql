-- ============================================
-- Test: Trigger handmatig aanroepen
-- ============================================
-- Dit simuleert wat er gebeurt als je de einddatum wijzigt

-- Stap 1: Check huidige status van pelgrims VOOR wijziging
SELECT 
    u.id AS user_id,
    u.status AS huidige_status,
    p.voornaam,
    p.achternaam
FROM trip_pilgrims tp
JOIN pilgrims p ON tp.pilgrim_id = p.id
JOIN users u ON u.auth_user_id = p.auth_user_id 
             AND u.organisatie_id = p.organisatie_id
WHERE tp.trip_id = 'b80ff3a5-575b-46ee-8406-98cc8b93350e'
LIMIT 5;

-- Stap 2: Check of trigger functie de nieuwe logica heeft
SELECT 
    proname AS function_name,
    CASE 
        WHEN prosrc LIKE '%trip_window_end + INTERVAL%' THEN '✅ Nieuwe logica (30 dagen marge)'
        WHEN prosrc LIKE '%trip_is_relevant%' THEN '⚠️ Nieuwe logica maar zonder 30 dagen marge'
        WHEN prosrc LIKE '%status NOT IN%' THEN '❌ Oude logica (status check)'
        ELSE '⚠️ Onbekend'
    END AS logica_versie,
    -- Toon relevante regel
    substring(prosrc, position('trip_is_relevant' in prosrc), 200) AS relevante_code
FROM pg_proc
WHERE proname = 'update_pilgrim_status_for_trip';

-- Stap 3: Simuleer UPDATE (wijzig einddatum met 1 dag en terug)
-- Dit zou de trigger moeten aanroepen
BEGIN;
  -- Wijzig einddatum (bijv. 1 dag eerder)
  UPDATE trips
  SET einddatum = einddatum - INTERVAL '1 day'
  WHERE id = 'b80ff3a5-575b-46ee-8406-98cc8b93350e';
  
  -- Wijzig terug
  UPDATE trips
  SET einddatum = einddatum + INTERVAL '1 day'
  WHERE id = 'b80ff3a5-575b-46ee-8406-98cc8b93350e';
  
  -- Check status NA wijziging
  SELECT 
      u.id AS user_id,
      u.status AS nieuwe_status,
      p.voornaam,
      p.achternaam
  FROM trip_pilgrims tp
  JOIN pilgrims p ON tp.pilgrim_id = p.id
  JOIN users u ON u.auth_user_id = p.auth_user_id 
               AND u.organisatie_id = p.organisatie_id
  WHERE tp.trip_id = 'b80ff3a5-575b-46ee-8406-98cc8b93350e'
  LIMIT 5;
  
  -- Check logging
  SELECT * FROM pilgrim_status_updates_log
  WHERE trip_id = 'b80ff3a5-575b-46ee-8406-98cc8b93350e'
  ORDER BY created_at DESC
  LIMIT 5;
ROLLBACK; -- Of COMMIT; als je de wijziging wilt behouden

-- Stap 4: Test trigger functie handmatig
DO $$
DECLARE
    trip_window_start DATE;
    trip_window_end DATE;
    current_date_local DATE;
    trip_record RECORD;
    user_record RECORD;
    nieuwe_status VARCHAR(20);
    oude_status VARCHAR(20);
    trip_is_relevant BOOLEAN;
    updated_count INTEGER := 0;
BEGIN
    current_date_local := (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Amsterdam')::DATE;
    
    -- Haal trip op
    SELECT 
        t.id,
        t.reisnaam,
        t.startdatum,
        t.einddatum,
        t.toon_reisschema_dagen_voor_vertrek,
        t.auto_deactiveer_pelgrims_dagen_na_reis,
        t.status,
        t.organisatie_id
    INTO trip_record
    FROM trips t
    WHERE t.id = 'b80ff3a5-575b-46ee-8406-98cc8b93350e';
    
    IF trip_record.id IS NULL THEN
        RAISE NOTICE 'Trip niet gevonden';
        RETURN;
    END IF;
    
    -- Bereken window
    trip_window_start := trip_record.startdatum - COALESCE(trip_record.toon_reisschema_dagen_voor_vertrek, 0);
    trip_window_end := trip_record.einddatum + COALESCE(trip_record.auto_deactiveer_pelgrims_dagen_na_reis, 0);
    
    -- Check relevantie (met 30 dagen marge)
    trip_is_relevant := current_date_local <= (trip_window_end + INTERVAL '30 days');
    
    RAISE NOTICE '=== TRIGGER SIMULATIE ===';
    RAISE NOTICE 'Trip: %', trip_record.reisnaam;
    RAISE NOTICE 'Window: % - %', trip_window_start, trip_window_end;
    RAISE NOTICE 'Current date: %', current_date_local;
    RAISE NOTICE 'Trip relevant (met 30 dagen marge): %', trip_is_relevant;
    RAISE NOTICE 'Window eind + 30 dagen: %', (trip_window_end + INTERVAL '30 days');
    
    IF NOT trip_is_relevant THEN
        RAISE NOTICE 'Trip wordt overgeslagen (niet relevant)';
        RETURN;
    END IF;
    
    -- Loop door pelgrims
    FOR user_record IN
        SELECT DISTINCT
            u.id AS user_id,
            u.status AS huidige_status,
            u.organisatie_id,
            tp.pilgrim_id
        FROM trip_pilgrims tp
        JOIN pilgrims p ON tp.pilgrim_id = p.id
        JOIN users u ON u.auth_user_id = p.auth_user_id 
                     AND u.organisatie_id = p.organisatie_id
        WHERE tp.trip_id = trip_record.id
          AND u.organisatie_id = trip_record.organisatie_id
        LIMIT 5 -- Alleen eerste 5 voor test
    LOOP
        oude_status := user_record.huidige_status;
        
        -- Bepaal nieuwe status
        IF current_date_local BETWEEN trip_window_start AND trip_window_end THEN
            nieuwe_status := 'actief';
        ELSE
            -- Check andere trips
            IF EXISTS (
                SELECT 1
                FROM trip_pilgrims tp2
                JOIN trips t2 ON tp2.trip_id = t2.id
                JOIN pilgrims p2 ON tp2.pilgrim_id = p2.id
                JOIN users u2 ON u2.auth_user_id = p2.auth_user_id 
                             AND u2.organisatie_id = p2.organisatie_id
                WHERE tp2.pilgrim_id = user_record.pilgrim_id
                  AND t2.id != trip_record.id
                  AND t2.organisatie_id = trip_record.organisatie_id
                  AND t2.startdatum IS NOT NULL
                  AND t2.einddatum IS NOT NULL
                  AND current_date_local <= ((t2.einddatum + COALESCE(t2.auto_deactiveer_pelgrims_dagen_na_reis, 0)) + INTERVAL '30 days')
                  AND current_date_local BETWEEN 
                    (t2.startdatum - COALESCE(t2.toon_reisschema_dagen_voor_vertrek, 0)) AND
                    (t2.einddatum + COALESCE(t2.auto_deactiveer_pelgrims_dagen_na_reis, 0))
                  AND u2.id = user_record.user_id
            ) THEN
                nieuwe_status := 'actief';
            ELSE
                nieuwe_status := 'inactief';
            END IF;
        END IF;
        
        RAISE NOTICE 'Pelgrim %: huidige_status=%, nieuwe_status=%', user_record.user_id, oude_status, nieuwe_status;
        
        IF oude_status != nieuwe_status THEN
            RAISE NOTICE '  → STATUS WIJZIGING NODIG: % → %', oude_status, nieuwe_status;
            updated_count := updated_count + 1;
        END IF;
    END LOOP;
    
    RAISE NOTICE '=== EINDE SIMULATIE ===';
    RAISE NOTICE 'Totaal pelgrims die geüpdatet zouden worden: %', updated_count;
END $$;

