-- ============================================
-- Fix NULL waarden in trips.auto_deactiveer_pelgrims_dagen_na_reis
-- ============================================

-- Check huidige situatie
SELECT 
    COUNT(*) AS total_trips,
    COUNT(*) FILTER (WHERE auto_deactiveer_pelgrims_dagen_na_reis IS NULL) AS trips_met_null,
    COUNT(*) FILTER (WHERE auto_deactiveer_pelgrims_dagen_na_reis IS NOT NULL) AS trips_met_waarde,
    COUNT(*) FILTER (WHERE auto_deactiveer_pelgrims_dagen_na_reis = 14) AS trips_met_default
FROM trips;

-- Toon trips met NULL
SELECT 
    id,
    reisnaam,
    startdatum,
    einddatum,
    status,
    auto_deactiveer_pelgrims_dagen_na_reis
FROM trips
WHERE auto_deactiveer_pelgrims_dagen_na_reis IS NULL
ORDER BY created_at DESC;

-- Optie 1: Update via SECURITY DEFINER functie (omzeilt RLS)
CREATE OR REPLACE FUNCTION fix_null_trips_auto_deactiveer()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  updated_count INTEGER;
BEGIN
  UPDATE trips 
  SET auto_deactiveer_pelgrims_dagen_na_reis = 14 
  WHERE auto_deactiveer_pelgrims_dagen_na_reis IS NULL;
  
  GET DIAGNOSTICS updated_count = ROW_COUNT;
  RETURN updated_count;
END;
$$;

-- Roep functie aan
SELECT fix_null_trips_auto_deactiveer() AS trips_geupdate;

-- Verwijder functie na gebruik (optioneel)
-- DROP FUNCTION IF EXISTS fix_null_trips_auto_deactiveer();

-- OF Optie 2: Update handmatig per trip ID (als functie niet werkt)
-- UPDATE trips SET auto_deactiveer_pelgrims_dagen_na_reis = 14 WHERE id = '<trip_id_1>';
-- UPDATE trips SET auto_deactiveer_pelgrims_dagen_na_reis = 14 WHERE id = '<trip_id_2>';
-- etc.

-- Verifieer dat er geen NULL waarden meer zijn
SELECT 
    COUNT(*) AS total_trips,
    COUNT(*) FILTER (WHERE auto_deactiveer_pelgrims_dagen_na_reis IS NULL) AS trips_met_null,
    COUNT(*) FILTER (WHERE auto_deactiveer_pelgrims_dagen_na_reis = 14) AS trips_met_default
FROM trips;
-- Verwachte: trips_met_null = 0

