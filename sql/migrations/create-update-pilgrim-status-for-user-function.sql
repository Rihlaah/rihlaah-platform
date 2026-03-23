-- ============================================
-- Functie: update_pilgrim_status_for_user
-- ============================================
-- Deze functie bepaalt de status van een pelgrim op basis van alle trips
-- waar die pelgrim aan gekoppeld is binnen dezelfde organisatie.
-- 
-- Gebruik: Wordt aangeroepen na het koppelen van een pelgrim aan een trip
-- (bij import of handmatig toevoegen) om direct de juiste status te bepalen.
--
-- Logica:
-- - Als current_date binnen het toegangswindow valt van minstens één trip → 'actief'
-- - Als current_date buiten alle windows valt → 'inactief'
-- - Checkt alleen trips binnen dezelfde organisatie
-- - Checkt alleen trips die nog relevant zijn (binnen 30 dagen na window eind)

CREATE OR REPLACE FUNCTION update_pilgrim_status_for_user(
  p_user_id UUID,
  p_organisatie_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_date_local DATE;
  nieuwe_status VARCHAR(20);
  oude_status VARCHAR(20);
  binnen_window BOOLEAN;
BEGIN
  -- Gebruik Europe/Amsterdam tijdzone
  current_date_local := (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Amsterdam')::DATE;
  
  -- Haal huidige status op
  SELECT status INTO oude_status
  FROM users
  WHERE id = p_user_id
    AND organisatie_id = p_organisatie_id;
  
  -- Als user niet bestaat, stop
  IF oude_status IS NULL THEN
    RETURN;
  END IF;
  
  -- Check of pelgrim binnen het toegangswindow valt van minstens één trip
  -- Gebruik COALESCE om NULL te voorkomen als er geen trips zijn
  -- Als er geen trips zijn die voldoen, dan is binnen_window false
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
  WHERE u.id = p_user_id
    AND u.organisatie_id = p_organisatie_id
    AND t.organisatie_id = p_organisatie_id
    AND t.startdatum IS NOT NULL
    AND t.einddatum IS NOT NULL
    -- Trip is relevant als we binnen 30 dagen na het window eind vallen
    AND current_date_local <= ((t.einddatum + COALESCE(t.auto_deactiveer_pelgrims_dagen_na_reis, 0)) + INTERVAL '30 days');
  
  -- Als binnen_window NULL is (geen trips gevonden), zet naar false
  IF binnen_window IS NULL THEN
    binnen_window := false;
  END IF;
  
  -- Bepaal nieuwe status
  IF binnen_window THEN
    nieuwe_status := 'actief';
  ELSE
    nieuwe_status := 'inactief';
  END IF;
  
  -- Update alleen als status is gewijzigd
  IF oude_status != nieuwe_status THEN
    UPDATE users
    SET 
      status = nieuwe_status,
      updated_at = NOW()
    WHERE id = p_user_id
      AND organisatie_id = p_organisatie_id;
    
    -- Log de update
    INSERT INTO pilgrim_status_updates_log (
      user_id,
      organisatie_id,
      oude_status,
      nieuwe_status,
      reden,
      update_type
    ) VALUES (
      p_user_id,
      p_organisatie_id,
      oude_status,
      nieuwe_status,
      format('Status bepaald bij koppelen aan trip (current_date: %s)', current_date_local),
      'manual'
    );
  END IF;
END;
$$;

-- Voeg comment toe
COMMENT ON FUNCTION update_pilgrim_status_for_user(UUID, UUID) IS 
  'Bepaalt de status van een pelgrim op basis van alle trips waar die pelgrim aan gekoppeld is binnen dezelfde organisatie. Wordt aangeroepen na het koppelen van een pelgrim aan een trip.';

