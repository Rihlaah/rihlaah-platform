-- ============================================
-- Debug: Waarom worden pelgrims niet gedeactiveerd?
-- ============================================

-- Test 1: Check trip details
SELECT 
    t.id AS trip_id,
    t.reisnaam,
    t.status,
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
    END AS window_status,
    CASE 
        WHEN (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Amsterdam')::DATE <= 
            ((t.einddatum + COALESCE(t.auto_deactiveer_pelgrims_dagen_na_reis, 0)) + INTERVAL '30 days')
        THEN '✅ Trip is relevant'
        ELSE '❌ Trip is NIET relevant (te ver in verleden)'
    END AS trip_relevant
FROM trips t
WHERE t.id = 'b80ff3a5-575b-46ee-8406-98cc8b93350e';

-- Test 2: Check of pelgrims gekoppeld zijn aan deze trip
SELECT 
    tp.trip_id,
    tp.pilgrim_id,
    p.voornaam,
    p.achternaam,
    u.id AS user_id,
    u.status AS user_status,
    u.organisatie_id
FROM trip_pilgrims tp
JOIN pilgrims p ON tp.pilgrim_id = p.id
JOIN users u ON u.auth_user_id = p.auth_user_id 
             AND u.organisatie_id = p.organisatie_id
WHERE tp.trip_id = 'b80ff3a5-575b-46ee-8406-98cc8b93350e';

-- Test 3: Check of trigger functie de nieuwe logica heeft
SELECT 
    proname AS function_name,
    CASE 
        WHEN prosrc LIKE '%trip_is_relevant%' THEN '✅ Nieuwe logica (datum check)'
        WHEN prosrc LIKE '%status NOT IN%' THEN '❌ Oude logica (status check)'
        ELSE '⚠️ Onbekend'
    END AS logica_versie
FROM pg_proc
WHERE proname = 'update_pilgrim_status_for_trip';

-- Test 4: Check of trigger bestaat en actief is
SELECT 
    trigger_name,
    event_manipulation,
    event_object_table,
    action_timing,
    action_statement
FROM information_schema.triggers
WHERE trigger_schema = 'public'
  AND trigger_name = 'trip_dates_changed_update_pilgrim_status';

-- Test 5: Simuleer wat de trigger zou moeten doen
-- (Vervang <trip_id> met de trip ID)
DO $$
DECLARE
    trip_window_start DATE;
    trip_window_end DATE;
    current_date_local DATE;
    trip_record RECORD;
    user_record RECORD;
    nieuwe_status VARCHAR(20);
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
    
    RAISE NOTICE 'Trip ID: %', trip_record.id;
    RAISE NOTICE 'Window: % - %', trip_window_start, trip_window_end;
    RAISE NOTICE 'Current date: %', current_date_local;
    RAISE NOTICE 'Trip relevant: %', (current_date_local <= trip_window_end);
    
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
    LOOP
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
                  AND current_date_local <= (t2.einddatum + COALESCE(t2.auto_deactiveer_pelgrims_dagen_na_reis, 0))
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
        
        RAISE NOTICE 'Pelgrim %: huidige_status=%, nieuwe_status=%', user_record.user_id, user_record.huidige_status, nieuwe_status;
    END LOOP;
END $$;

-- Test 6: Check logging
SELECT * FROM pilgrim_status_updates_log
WHERE trip_id = 'b80ff3a5-575b-46ee-8406-98cc8b93350e'
ORDER BY created_at DESC
LIMIT 10;

