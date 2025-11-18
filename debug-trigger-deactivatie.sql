-- ============================================
-- Debug: Waarom werkt deactivatie niet?
-- ============================================

-- Test 1: Check of trigger functie correct is
SELECT 
    proname AS function_name,
    prosrc AS function_source
FROM pg_proc
WHERE proname = 'update_pilgrim_status_for_trip';

-- Test 2: Simuleer deactivatie scenario
-- Vind trips die al voorbij zijn (einddatum + auto_deactiveer_pelgrims_dagen_na_reis < current_date)
-- Let op: trigger werkt alleen voor trips met status 'actief' of 'gepland'
SELECT 
    t.id AS trip_id,
    t.reisnaam,
    t.startdatum,
    t.einddatum,
    t.toon_reisschema_dagen_voor_vertrek,
    t.auto_deactiveer_pelgrims_dagen_na_reis,
    t.status,
    (t.startdatum - COALESCE(t.toon_reisschema_dagen_voor_vertrek, 0)) AS window_start,
    (t.einddatum + COALESCE(t.auto_deactiveer_pelgrims_dagen_na_reis, 0)) AS window_end,
    (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Amsterdam')::DATE AS current_date_local,
    CASE 
        WHEN (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Amsterdam')::DATE BETWEEN 
            (t.startdatum - COALESCE(t.toon_reisschema_dagen_voor_vertrek, 0)) AND
            (t.einddatum + COALESCE(t.auto_deactiveer_pelgrims_dagen_na_reis, 0))
        THEN 'BINNEN window'
        ELSE 'BUITEN window'
    END AS window_status,
    CASE 
        WHEN t.status IN ('actief', 'gepland') THEN '✅ Trigger werkt voor deze trip'
        ELSE '⚠️ Trigger SKIPT deze trip (status niet actief/gepland)'
    END AS trigger_status
FROM trips t
WHERE t.startdatum IS NOT NULL
  AND t.einddatum IS NOT NULL
  AND (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Amsterdam')::DATE > 
      (t.einddatum + COALESCE(t.auto_deactiveer_pelgrims_dagen_na_reis, 0))
ORDER BY 
    CASE WHEN t.status IN ('actief', 'gepland') THEN 0 ELSE 1 END, -- Actieve trips eerst
    t.einddatum DESC
LIMIT 10;

-- Test 3: Check pelgrims van een trip die buiten window zou moeten zijn
-- (Vervang <trip_id> met een trip die al voorbij is)
SELECT 
    u.id AS user_id,
    u.status AS huidige_status,
    p.voornaam,
    p.achternaam,
    t.id AS trip_id,
    t.reisnaam,
    t.startdatum,
    t.einddatum,
    t.auto_deactiveer_pelgrims_dagen_na_reis,
    (t.startdatum - COALESCE(t.toon_reisschema_dagen_voor_vertrek, 0)) AS window_start,
    (t.einddatum + COALESCE(t.auto_deactiveer_pelgrims_dagen_na_reis, 0)) AS window_end,
    (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Amsterdam')::DATE AS current_date,
    CASE 
        WHEN (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Amsterdam')::DATE BETWEEN 
            (t.startdatum - COALESCE(t.toon_reisschema_dagen_voor_vertrek, 0)) AND
            (t.einddatum + COALESCE(t.auto_deactiveer_pelgrims_dagen_na_reis, 0))
        THEN 'actief'
        ELSE 'inactief'
    END AS verwachte_status,
    -- Check of pelgrim andere actieve trips heeft
    (
        SELECT COUNT(*)
        FROM trip_pilgrims tp2
        JOIN trips t2 ON tp2.trip_id = t2.id
        WHERE tp2.pilgrim_id = p.id
          AND t2.id != t.id
          AND t2.status IN ('actief', 'gepland')
          AND t2.organisatie_id = t.organisatie_id
          AND t2.startdatum IS NOT NULL
          AND t2.einddatum IS NOT NULL
          AND (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Amsterdam')::DATE BETWEEN 
            (t2.startdatum - COALESCE(t2.toon_reisschema_dagen_voor_vertrek, 0)) AND
            (t2.einddatum + COALESCE(t2.auto_deactiveer_pelgrims_dagen_na_reis, 0))
    ) AS andere_actieve_trips_count
FROM trip_pilgrims tp
JOIN pilgrims p ON tp.pilgrim_id = p.id
JOIN users u ON u.auth_user_id = p.auth_user_id 
             AND u.organisatie_id = p.organisatie_id
JOIN trips t ON tp.trip_id = t.id
WHERE tp.trip_id = '<trip_id>'
  AND (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Amsterdam')::DATE > 
      (t.einddatum + COALESCE(t.auto_deactiveer_pelgrims_dagen_na_reis, 0));

-- Test 4: Check of trigger is aangeroepen
SELECT * FROM pilgrim_status_updates_log
WHERE update_type = 'trigger'
ORDER BY created_at DESC
LIMIT 10;

