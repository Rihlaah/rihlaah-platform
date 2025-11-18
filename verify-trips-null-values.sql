-- ============================================
-- Verificatie: Check NULL waarden in trips.auto_deactiveer_pelgrims_dagen_na_reis
-- ============================================

-- Check 1: Totaal aantal trips
SELECT COUNT(*) AS total_trips FROM trips;

-- Check 2: Aantal trips met NULL
SELECT COUNT(*) AS trips_met_null 
FROM trips 
WHERE auto_deactiveer_pelgrims_dagen_na_reis IS NULL;

-- Check 3: Aantal trips met waarde 14
SELECT COUNT(*) AS trips_met_default_14 
FROM trips 
WHERE auto_deactiveer_pelgrims_dagen_na_reis = 14;

-- Check 4: Aantal trips met andere waarden
SELECT COUNT(*) AS trips_met_andere_waarde 
FROM trips 
WHERE auto_deactiveer_pelgrims_dagen_na_reis IS NOT NULL 
  AND auto_deactiveer_pelgrims_dagen_na_reis != 14;

-- Check 5: Toon alle trips met hun waarde (voor debugging)
SELECT 
    id,
    reisnaam,
    status,
    auto_deactiveer_pelgrims_dagen_na_reis,
    CASE 
        WHEN auto_deactiveer_pelgrims_dagen_na_reis IS NULL THEN 'NULL'
        ELSE auto_deactiveer_pelgrims_dagen_na_reis::text
    END AS waarde_display
FROM trips
ORDER BY created_at DESC;

-- Check 6: Verificatie - alle trips moeten een waarde hebben
SELECT 
    CASE 
        WHEN COUNT(*) FILTER (WHERE auto_deactiveer_pelgrims_dagen_na_reis IS NULL) = 0 
        THEN '✅ Alle trips hebben een waarde'
        ELSE format('❌ Er zijn nog %s trips met NULL', COUNT(*) FILTER (WHERE auto_deactiveer_pelgrims_dagen_na_reis IS NULL))
    END AS verificatie_status,
    COUNT(*) AS total_trips,
    COUNT(*) FILTER (WHERE auto_deactiveer_pelgrims_dagen_na_reis IS NULL) AS trips_met_null,
    COUNT(*) FILTER (WHERE auto_deactiveer_pelgrims_dagen_na_reis = 14) AS trips_met_14,
    COUNT(*) FILTER (WHERE auto_deactiveer_pelgrims_dagen_na_reis IS NOT NULL AND auto_deactiveer_pelgrims_dagen_na_reis != 14) AS trips_met_andere_waarde
FROM trips;

