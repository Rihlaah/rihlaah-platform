-- ============================================
-- Fix: Trigger functie voor correcte deactivatie
-- ============================================
-- Dit script update de trigger functie om deactivatie correct te laten werken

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
BEGIN
  -- Gebruik Europe/Amsterdam tijdzone
  current_date_local := (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Amsterdam')::DATE;
  
  -- Skip als trip status niet 'actief' of 'gepland' is
  IF NEW.status NOT IN ('actief', 'gepland') THEN
    RETURN NEW;
  END IF;
  
  -- Skip als startdatum of einddatum NULL is
  IF NEW.startdatum IS NULL OR NEW.einddatum IS NULL THEN
    RETURN NEW;
  END IF;
  
  -- Bereken toegangswindow voor deze trip
  trip_window_start := NEW.startdatum - COALESCE(NEW.toon_reisschema_dagen_voor_vertrek, 0);
  trip_window_end := NEW.einddatum + COALESCE(NEW.auto_deactiveer_pelgrims_dagen_na_reis, 0);
  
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
      -- Buiten window van deze trip - check of pelgrim nog andere actieve trips heeft binnen deze org
      IF EXISTS (
        SELECT 1
        FROM trip_pilgrims tp2
        JOIN trips t2 ON tp2.trip_id = t2.id
        JOIN pilgrims p2 ON tp2.pilgrim_id = p2.id
        JOIN users u2 ON u2.auth_user_id = p2.auth_user_id 
                     AND u2.organisatie_id = p2.organisatie_id
        WHERE tp2.pilgrim_id = user_record.pilgrim_id
          AND t2.id != NEW.id
          AND t2.status IN ('actief', 'gepland')
          AND t2.organisatie_id = NEW.organisatie_id
          AND t2.startdatum IS NOT NULL
          AND t2.einddatum IS NOT NULL
          AND current_date_local BETWEEN 
            (t2.startdatum - COALESCE(t2.toon_reisschema_dagen_voor_vertrek, 0)) AND
            (t2.einddatum + COALESCE(t2.auto_deactiveer_pelgrims_dagen_na_reis, 0))
          AND u2.id = user_record.user_id
      ) THEN
        -- Pelgrim heeft nog andere actieve trips - blijf actief
        nieuwe_status := 'actief';
      ELSE
        -- Geen actieve trips meer - deactiveer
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
        format('Trip %s data gewijzigd (start: %s, eind: %s, window: %s - %s, current: %s)', 
               NEW.id, NEW.startdatum, NEW.einddatum, trip_window_start, trip_window_end, current_date_local),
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
  'Update pelgrim status direct bij wijziging van trip data. Checkt toegangswindow en andere actieve trips.';

