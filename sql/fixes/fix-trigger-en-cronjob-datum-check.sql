-- ============================================
-- Fix: Trigger en Cronjob checken op datum, niet alleen status
-- ============================================
-- Dit lost het probleem op waarbij gearchiveerde trips worden overgeslagen
-- maar nog wel relevant zijn voor deactivatie van pelgrims

-- ============================================
-- 1. Fix Trigger Functie
-- ============================================

CREATE OR REPLACE FUNCTION update_pilgrim_status_for_trip()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  trip_window_start DATE;
  trip_window_end DATE;
  current_date_local DATE;
  user_record RECORD;
  nieuwe_status VARCHAR(20);
  oude_status VARCHAR(20);
  trip_is_relevant BOOLEAN;
BEGIN
  -- Gebruik Europe/Amsterdam tijdzone
  current_date_local := (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Amsterdam')::DATE;
  
  -- Skip als startdatum of einddatum NULL is
  IF NEW.startdatum IS NULL OR NEW.einddatum IS NULL THEN
    RETURN NEW;
  END IF;
  
  -- Bereken toegangswindow voor deze trip
  trip_window_start := NEW.startdatum - COALESCE(NEW.toon_reisschema_dagen_voor_vertrek, 0);
  trip_window_end := NEW.einddatum + COALESCE(NEW.auto_deactiveer_pelgrims_dagen_na_reis, 0);
  
  -- Check of trip nog relevant is voor status updates
  -- Trip is relevant als current_date <= einddatum + auto_deactiveer_pelgrims_dagen_na_reis
  -- (dus als we nog binnen of net buiten het deactivatie window vallen)
  trip_is_relevant := current_date_local <= (trip_window_end + INTERVAL '30 days');
  
  -- Skip als trip niet meer relevant is (te ver in het verleden)
  IF NOT trip_is_relevant THEN
    RETURN NEW;
  END IF;
  
  -- Loop door alle pelgrims van deze trip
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
    WHERE tp.trip_id = NEW.id
      AND u.organisatie_id = NEW.organisatie_id
  LOOP
    oude_status := user_record.huidige_status;
    
    -- Bepaal nieuwe status op basis van deze trip
    -- Check eerst of current_date binnen window valt van deze trip
    IF current_date_local BETWEEN trip_window_start AND trip_window_end THEN
      nieuwe_status := 'actief';
    ELSE
      -- Buiten window van deze trip - check of pelgrim nog andere relevante trips heeft binnen deze org
      IF EXISTS (
        SELECT 1
        FROM trip_pilgrims tp2
        JOIN trips t2 ON tp2.trip_id = t2.id
        JOIN pilgrims p2 ON tp2.pilgrim_id = p2.id
        JOIN users u2 ON u2.auth_user_id = p2.auth_user_id 
                     AND u2.organisatie_id = p2.organisatie_id
        WHERE tp2.pilgrim_id = user_record.pilgrim_id
          AND t2.id != NEW.id
          AND t2.organisatie_id = NEW.organisatie_id
          AND t2.startdatum IS NOT NULL
          AND t2.einddatum IS NOT NULL
          -- Trip is relevant als we binnen 30 dagen na het window eind vallen
          AND current_date_local <= ((t2.einddatum + COALESCE(t2.auto_deactiveer_pelgrims_dagen_na_reis, 0)) + INTERVAL '30 days')
          -- Check of pelgrim binnen window valt van deze andere trip
          AND current_date_local BETWEEN 
            (t2.startdatum - COALESCE(t2.toon_reisschema_dagen_voor_vertrek, 0)) AND
            (t2.einddatum + COALESCE(t2.auto_deactiveer_pelgrims_dagen_na_reis, 0))
          AND u2.id = user_record.user_id
      ) THEN
        -- Pelgrim heeft nog andere relevante trips binnen window - blijf actief
        nieuwe_status := 'actief';
      ELSE
        -- Geen relevante trips meer - deactiveer
        nieuwe_status := 'inactief';
      END IF;
    END IF;
    
    -- Update alleen als status is gewijzigd
    IF oude_status != nieuwe_status THEN
      UPDATE users
      SET 
        status = nieuwe_status,
        updated_at = NOW()
      WHERE id = user_record.user_id;
      
      -- Log de update
      INSERT INTO pilgrim_status_updates_log (
        user_id,
        organisatie_id,
        oude_status,
        nieuwe_status,
        reden,
        trip_id,
        update_type
      ) VALUES (
        user_record.user_id,
        user_record.organisatie_id,
        oude_status,
        nieuwe_status,
        format('Trip %s data gewijzigd (start: %s, eind: %s, window: %s - %s, current: %s, status: %s)', 
               NEW.id, NEW.startdatum, NEW.einddatum, trip_window_start, trip_window_end, current_date_local, NEW.status),
        NEW.id,
        'trigger'
      );
    END IF;
  END LOOP;
  
  RETURN NEW;
END;
$$;

-- Voeg comment toe
COMMENT ON FUNCTION update_pilgrim_status_for_trip() IS 
  'Update pelgrim status direct bij wijziging van trip data. Checkt toegangswindow en andere relevante trips op basis van datum, niet alleen status.';

-- ============================================
-- 2. Fix Cronjob Database Functie
-- ============================================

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
      -- Trip is relevant als current_date <= einddatum + auto_deactiveer_pelgrims_dagen_na_reis
      AND p_current_date <= ((t.einddatum + COALESCE(t.auto_deactiveer_pelgrims_dagen_na_reis, 0)) + INTERVAL '30 days')
      AND t.startdatum IS NOT NULL
      AND t.einddatum IS NOT NULL
  ),
  pelgrim_windows AS (
    SELECT
      user_id,
      MAX(huidige_status) AS huidige_status, -- Neem eerste status (ze zijn allemaal hetzelfde)
      BOOL_OR(p_current_date BETWEEN window_start AND window_end) AS binnen_window
    FROM pelgrim_trips
    GROUP BY user_id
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
  'Bereken welke pelgrims status update nodig hebben op basis van trip toegangswindows. Checkt op datum, niet alleen status, zodat ook gearchiveerde trips worden meegenomen als ze nog relevant zijn.';

