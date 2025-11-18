-- ============================================
-- Fix: get_pilgrims_with_trip_windows - Ambiguous user_id
-- ============================================
-- Fix de ambiguous column reference error door expliciete tabel aliassen te gebruiken

CREATE OR REPLACE FUNCTION get_pilgrims_with_trip_windows(
  p_organisatie_id UUID,
  p_current_date DATE
)
RETURNS TABLE (
  user_id UUID,
  huidige_status VARCHAR(20),
  moet_actief_zijn_status VARCHAR(20)
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  WITH pelgrim_trips AS (
    SELECT DISTINCT
      u.id AS user_id,
      u.status AS huidige_status,
      t.id AS trip_id,
      t.startdatum,
      t.einddatum,
      t.toon_reisschema_dagen_voor_vertrek,
      t.auto_deactiveer_pelgrims_dagen_na_reis,
      -- Bereken toegangswindow
      (t.startdatum - COALESCE(t.toon_reisschema_dagen_voor_vertrek, 0)) AS window_start,
      (t.einddatum + COALESCE(t.auto_deactiveer_pelgrims_dagen_na_reis, 0)) AS window_end
    FROM users u
    JOIN pilgrims p ON u.auth_user_id = p.auth_user_id 
                   AND u.organisatie_id = p.organisatie_id
    JOIN trip_pilgrims tp ON tp.pilgrim_id = p.id
    JOIN trips t ON tp.trip_id = t.id
    WHERE u.organisatie_id = p_organisatie_id
      -- Check op datum, niet alleen status
      -- Trip is relevant als we binnen 30 dagen na het window eind vallen
      AND p_current_date <= ((t.einddatum + COALESCE(t.auto_deactiveer_pelgrims_dagen_na_reis, 0)) + INTERVAL '30 days')
      AND t.startdatum IS NOT NULL
      AND t.einddatum IS NOT NULL
  ),
  pelgrim_windows AS (
    SELECT
      pt.user_id,  -- Expliciet gebruik pt alias
      MAX(pt.huidige_status)::VARCHAR(20) AS huidige_status,  -- Expliciet cast naar VARCHAR(20)
      BOOL_OR(p_current_date BETWEEN pt.window_start AND pt.window_end) AS binnen_window
    FROM pelgrim_trips pt  -- Expliciete alias
    GROUP BY pt.user_id  -- Expliciet gebruik pt alias
  )
  SELECT
    pw.user_id,
    pw.huidige_status,
    CASE 
      WHEN pw.binnen_window THEN 'actief'::VARCHAR(20)
      ELSE 'inactief'::VARCHAR(20)
    END AS moet_actief_zijn_status
  FROM pelgrim_windows pw
  WHERE pw.huidige_status != CASE 
    WHEN pw.binnen_window THEN 'actief'::VARCHAR(20)
    ELSE 'inactief'::VARCHAR(20)
  END; -- Alleen return als status moet worden geüpdatet
END;
$$;

-- Voeg comment toe
COMMENT ON FUNCTION get_pilgrims_with_trip_windows(UUID, DATE) IS 
  'Bereken welke pelgrims status update nodig hebben op basis van trip toegangswindows. Checkt op datum, niet alleen status, zodat ook gearchiveerde trips worden meegenomen als ze nog relevant zijn. Fixed: ambiguous user_id column reference.';

