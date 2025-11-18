# Implementatieplan: Automatische Pelgrim Status (Actief/Inactief)

## 📋 Overzicht

**Doel**: Automatisch pelgrims activeren/deactiveren op basis van trip data.

**Functionaliteit**:
- Pelgrims worden automatisch **actief** X dagen voor trip startdatum
- Pelgrims worden automatisch **inactief** X dagen na trip einddatum
- Pelgrim blijft actief zolang hij binnen toegangswindow valt van minstens één trip
- Alleen trips binnen dezelfde organisatie worden meegenomen
- Directe update bij wijziging van trip data (via database trigger)
- Dagelijkse backup update via cronjob (00:01 Europe/Amsterdam)

**Scope**:
- Database schema wijzigingen
- Database trigger voor directe updates
- Cronjob voor dagelijkse updates
- UI wijzigingen voor instellingen
- Logging voor debugging

**⚠️ Belangrijke Design Beslissing**:
- Trigger en cronjob checken op **datum**, niet alleen op **status**
- Dit betekent dat ook gearchiveerde trips worden gecheckt als ze nog relevant zijn
- Een trip is relevant als: `current_date <= (einddatum + auto_deactiveer_pelgrims_dagen_na_reis + 30 dagen)`
- De 30 dagen marge zorgt ervoor dat we ook trips checken die net buiten het window vallen (zodat we pelgrims kunnen deactiveren), maar niet te ver in het verleden
- Dit lost het probleem op waarbij pelgrims niet worden gedeactiveerd als trips automatisch worden gearchiveerd voordat de deactivatie window is verstreken
- Werkt ook bij handmatige updates van gearchiveerde trips door organisatoren

---

## ✅ Checklist

### Fase 1: Database Schema
- [x] Kolom `auto_deactiveer_pelgrims_dagen_na_reis` toegevoegd aan `trips`
- [x] Bestaande trips gemigreerd met default waarde
- [x] Default waarde toegevoegd aan `trip_settings`
- [x] Verificatie queries uitgevoerd

### Fase 2: Logging Tabel
- [x] `pilgrim_status_updates_log` tabel aangemaakt
- [x] Indexen toegevoegd voor performance
- [x] Verificatie query uitgevoerd

### Fase 3: Database Trigger
- [x] Functie `update_pilgrim_status_for_trip()` aangemaakt
- [x] Trigger `trip_dates_changed_update_pilgrim_status` aangemaakt
- [x] Trigger getest met test data
- [x] Verificatie queries uitgevoerd

### Fase 4: Trip Aanmaak Logica
- [x] `app/api/trips/route.ts` aangepast
- [x] Default waarde wordt gekopieerd uit `trip_settings`
- [x] Getest: nieuwe trip krijgt correcte default waarde

### Fase 4.5: Pelgrim Koppelen aan Trip (Extra - niet in origineel plan)
- [x] Functie `update_pilgrim_status_for_user()` aangemaakt
- [x] API route `app/api/trips/[tripId]/pilgrims/route.ts` aangemaakt
- [x] Import functionaliteit aangepast (`app/api/import/pilgrims/route.ts`)
- [x] Handmatig toevoegen aangepast (`app/dashboard/organisator/reizen/[id]/page.tsx`)
- [x] Getest: status wordt geüpdatet bij import en handmatig toevoegen

### Fase 5: Cronjob Implementatie
- [x] Edge Function `supabase/functions/update-pilgrim-status/index.ts` aangemaakt (in plaats van Next.js API route)
- [x] Database functie `get_pilgrims_with_trip_windows()` aangemaakt en gefixed (ambiguous user_id, type mismatch, kolomnaam typo)
- [x] Query logica geïmplementeerd
- [x] Logging toegevoegd
- [x] Cronjob scheduling geconfigureerd via `config.toml` (Supabase Edge Function Scheduler)
- [x] Edge Function getest: werkt correct (73 pelgrims geüpdatet in test)
- [ ] Automatische cronjob verificatie: wachten op eerste automatische run (morgen 00:01 Europe/Amsterdam)

### Fase 6: UI Wijzigingen
- [x] Standaard instellingen pagina aangepast (`components/ui/TripSettingsModal.tsx`)
- [x] Reis detail pagina aangepast (`app/dashboard/organisator/reizen/[id]/page.tsx`)
- [x] Getest: waarden kunnen worden bewerkt

### Fase 7: Testing & Validatie
- [x] Trigger test: trip wijziging update status
- [x] Edge Function test: handmatige test succesvol (73 pelgrims geüpdatet)
- [ ] Automatische cronjob test: wachten op eerste automatische run (morgen 00:01 Europe/Amsterdam)
- [ ] Edge cases getest
- [ ] Multi-org isolatie getest
- [ ] Performance getest

---

## Fase 1: Database Schema

### Stap 1.1: Voeg kolom toe aan `trips`

**Actie**: Voeg `auto_deactiveer_pelgrims_dagen_na_reis` kolom toe met default waarde 14.

**SQL Script**:
```sql
-- ============================================
-- Fase 1.1: Voeg auto_deactiveer_pelgrims_dagen_na_reis toe aan trips
-- ============================================

ALTER TABLE trips 
ADD COLUMN IF NOT EXISTS auto_deactiveer_pelgrims_dagen_na_reis INTEGER DEFAULT 14;

-- Voeg comment toe voor documentatie
COMMENT ON COLUMN trips.auto_deactiveer_pelgrims_dagen_na_reis IS 
  'Aantal dagen na einddatum van reis dat pelgrims automatisch worden gedeactiveerd. Default: 14 dagen.';
```

**Verificatie**:
```sql
-- Check of kolom bestaat
SELECT 
    column_name,
    data_type,
    column_default,
    is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'trips'
  AND column_name = 'auto_deactiveer_pelgrims_dagen_na_reis';
-- Verwachte: data_type = 'integer', column_default = '14'
```

**Acceptatie**: ✅ Kolom bestaat met default waarde 14

---

### Stap 1.2: Migreer bestaande trips

**Actie**: Zet default waarde voor bestaande trips die NULL hebben.

**SQL Script**:
```sql
-- ============================================
-- Fase 1.2: Migreer bestaande trips
-- ============================================

-- Check eerst welke trips NULL hebben
SELECT 
    id,
    reisnaam,
    status,
    auto_deactiveer_pelgrims_dagen_na_reis
FROM trips
WHERE auto_deactiveer_pelgrims_dagen_na_reis IS NULL;

-- Update alle trips die NULL hebben naar default 14
-- ⚠️ BELANGRIJK: Als RLS policies de UPDATE blokkeren, gebruik dan de SECURITY DEFINER functie hieronder

-- Optie 1: Direct UPDATE (werkt alleen als je admin rechten hebt of RLS policies toestaan)
UPDATE trips 
SET auto_deactiveer_pelgrims_dagen_na_reis = 14 
WHERE auto_deactiveer_pelgrims_dagen_na_reis IS NULL;

-- Optie 2: Via SECURITY DEFINER functie (omzeilt RLS - aanbevolen)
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
DROP FUNCTION IF EXISTS fix_null_trips_auto_deactiveer();

-- Verifieer dat er geen NULL waarden meer zijn
-- ⚠️ BELANGRIJK: Deze query toont het totaal aantal trips, niet alleen de zichtbare trips
SELECT 
    COUNT(*) AS total_trips,
    COUNT(*) FILTER (WHERE auto_deactiveer_pelgrims_dagen_na_reis IS NULL) AS trips_met_null,
    COUNT(*) FILTER (WHERE auto_deactiveer_pelgrims_dagen_na_reis = 14) AS trips_met_default_14,
    COUNT(*) FILTER (WHERE auto_deactiveer_pelgrims_dagen_na_reis IS NOT NULL AND auto_deactiveer_pelgrims_dagen_na_reis != 14) AS trips_met_andere_waarde
FROM trips;
-- Verwachte: trips_met_null = 0

-- Als trips_met_null > 0, toon dan welke trips NULL hebben:
SELECT 
    id,
    reisnaam,
    status,
    organisatie_id,
    auto_deactiveer_pelgrims_dagen_na_reis
FROM trips
WHERE auto_deactiveer_pelgrims_dagen_na_reis IS NULL
ORDER BY created_at DESC;

-- Als er nog steeds NULL waarden zijn na beide opties:
-- 1. Check welke trips NULL hebben: SELECT id, reisnaam FROM trips WHERE auto_deactiveer_pelgrims_dagen_na_reis IS NULL;
-- 2. Update handmatig per trip ID: UPDATE trips SET auto_deactiveer_pelgrims_dagen_na_reis = 14 WHERE id = '<trip_id>';
```

**Acceptatie**: ✅ Alle trips hebben een waarde (geen NULL)

---

### Stap 1.3: Voeg default toe aan `trip_settings`

**Actie**: Voeg kolom toe aan `trip_settings` voor standaard instellingen.

**SQL Script**:
```sql
-- ============================================
-- Fase 1.3: Voeg default toe aan trip_settings
-- ============================================

ALTER TABLE trip_settings 
ADD COLUMN IF NOT EXISTS auto_deactiveer_pelgrims_dagen_na_reis INTEGER DEFAULT 14;

-- Voeg comment toe voor documentatie
COMMENT ON COLUMN trip_settings.auto_deactiveer_pelgrims_dagen_na_reis IS 
  'Standaard aantal dagen na einddatum dat pelgrims automatisch worden gedeactiveerd voor nieuwe reizen. Default: 14 dagen.';

-- Update bestaande trip_settings records (indien nodig)
UPDATE trip_settings 
SET auto_deactiveer_pelgrims_dagen_na_reis = 14 
WHERE auto_deactiveer_pelgrims_dagen_na_reis IS NULL;
```

**Verificatie**:
```sql
-- Check of kolom bestaat in trip_settings
SELECT 
    column_name,
    data_type,
    column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'trip_settings'
  AND column_name = 'auto_deactiveer_pelgrims_dagen_na_reis';
-- Verwachte: data_type = 'integer', column_default = '14'
```

**Acceptatie**: ✅ Kolom bestaat in `trip_settings` met default waarde 14

---

## Fase 2: Logging Tabel

### Stap 2.1: Maak logging tabel

**Actie**: Maak tabel voor het loggen van status updates.

**SQL Script**:
```sql
-- ============================================
-- Fase 2.1: Maak logging tabel voor status updates
-- ============================================

CREATE TABLE IF NOT EXISTS pilgrim_status_updates_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    organisatie_id UUID NOT NULL REFERENCES organisaties(id) ON DELETE CASCADE,
    oude_status VARCHAR(20),
    nieuwe_status VARCHAR(20) NOT NULL,
    reden TEXT,
    trip_id UUID REFERENCES trips(id) ON DELETE SET NULL,
    update_type VARCHAR(20) NOT NULL CHECK (update_type IN ('trigger', 'cronjob', 'manual')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Voeg indexen toe voor performance
CREATE INDEX IF NOT EXISTS idx_pilgrim_status_log_user_id ON pilgrim_status_updates_log(user_id);
CREATE INDEX IF NOT EXISTS idx_pilgrim_status_log_organisatie_id ON pilgrim_status_updates_log(organisatie_id);
CREATE INDEX IF NOT EXISTS idx_pilgrim_status_log_created_at ON pilgrim_status_updates_log(created_at);
CREATE INDEX IF NOT EXISTS idx_pilgrim_status_log_trip_id ON pilgrim_status_updates_log(trip_id);

-- Voeg comment toe
COMMENT ON TABLE pilgrim_status_updates_log IS 
  'Logt alle automatische status updates van pelgrims voor debugging en audit trail.';
```

**Verificatie**:
```sql
-- Check of tabel bestaat
SELECT 
    table_name,
    column_name,
    data_type
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'pilgrim_status_updates_log'
ORDER BY ordinal_position;
```

**Acceptatie**: ✅ Tabel bestaat met alle kolommen en indexen

---

## Fase 3: Database Trigger

**📝 Wat jij doet**: SQL scripts uitvoeren in Supabase SQL Editor
**🤖 Wat ik doe**: Niets - jij voert alleen SQL uit

**Overzicht**:
- Stap 3.1: SQL functie aanmaken (jij voert uit)
- Stap 3.2: SQL trigger aanmaken (jij voert uit)
- Stap 3.3: SQL test scripts (jij voert uit)

**Geen code wijzigingen nodig in deze fase** - alleen database SQL.

---

### Stap 3.1: Maak trigger functie

**Actie**: Maak functie die status update doet bij trip wijziging.

**⚠️ BELANGRIJK**: Deze functie is aangepast om op **datum** te checken, niet alleen op **status**. Dit betekent dat ook gearchiveerde trips worden gecheckt als ze nog relevant zijn (d.w.z. als `current_date <= einddatum + auto_deactiveer_pelgrims_dagen_na_reis`). Dit lost het probleem op waarbij pelgrims niet worden gedeactiveerd als trips automatisch worden gearchiveerd voordat de deactivatie window is verstreken.

**Wat je moet doen**: Kopieer het SQL script hieronder en voer het uit in Supabase SQL Editor.

**SQL Script**:
```sql
-- ============================================
-- Fase 3.1: Maak trigger functie voor directe status updates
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
  updated_count INTEGER := 0;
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
  
  -- Update status voor alle pelgrims van deze trip
  -- Maar check eerst of ze nog andere actieve trips hebben binnen deze org
  WITH pelgrim_updates AS (
    UPDATE users u
    SET 
      status = CASE 
        WHEN current_date_local BETWEEN trip_window_start AND trip_window_end THEN 'actief'
        ELSE 'inactief'
      END,
      updated_at = NOW()
    FROM trip_pilgrims tp
    JOIN pilgrims p ON tp.pilgrim_id = p.id
    WHERE u.auth_user_id = p.auth_user_id
      AND u.organisatie_id = p.organisatie_id
      AND u.organisatie_id = NEW.organisatie_id
      AND tp.trip_id = NEW.id
      -- Check of pelgrim nog andere actieve trips heeft binnen deze org
      AND NOT EXISTS (
        SELECT 1
        FROM trip_pilgrims tp2
        JOIN trips t2 ON tp2.trip_id = t2.id
        JOIN pilgrims p2 ON tp2.pilgrim_id = p2.id
        WHERE tp2.pilgrim_id = tp.pilgrim_id
          AND t2.id != NEW.id
          AND t2.status IN ('actief', 'gepland')
          AND t2.organisatie_id = NEW.organisatie_id
          AND t2.startdatum IS NOT NULL
          AND t2.einddatum IS NOT NULL
          AND current_date_local BETWEEN 
            (t2.startdatum - COALESCE(t2.toon_reisschema_dagen_voor_vertrek, 0)) AND
            (t2.einddatum + COALESCE(t2.auto_deactiveer_pelgrims_dagen_na_reis, 0))
      )
    RETURNING 
      u.id AS user_id,
      u.organisatie_id,
      u.status AS nieuwe_status,
      (SELECT status FROM users WHERE id = u.id) AS oude_status -- Dit werkt niet, we moeten OLD status onthouden
  )
  SELECT COUNT(*) INTO updated_count FROM pelgrim_updates;
  
  -- Log de update (vereist dat we OLD status kunnen onthouden, maar dat is lastig in trigger)
  -- We loggen alleen dat er een update is geweest via trigger
  -- Gedetailleerde logging gebeurt in de cronjob
  
  RETURN NEW;
END;
$$;

-- Voeg comment toe
COMMENT ON FUNCTION update_pilgrim_status_for_trip() IS 
  'Update pelgrim status direct bij wijziging van trip data. Checkt toegangswindow en andere relevante trips op basis van datum, niet alleen status. Werkt ook voor gearchiveerde trips als ze nog relevant zijn.';
```

**⚠️ Opmerking**: De bovenstaande functie heeft een probleem - we kunnen OLD status niet makkelijk onthouden in een AFTER trigger. We moeten dit anders aanpakken.

**Verbeterde versie**:
```sql
-- ============================================
-- Fase 3.1: Verbeterde trigger functie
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
  -- Trip is relevant als we binnen 30 dagen na het window eind vallen
  -- Dit zorgt ervoor dat we ook trips checken die net buiten het window vallen
  -- (zodat we pelgrims kunnen deactiveren), maar niet te ver in het verleden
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
          -- Trip is relevant als current_date <= einddatum + auto_deactiveer_pelgrims_dagen_na_reis
          AND current_date_local <= (t2.einddatum + COALESCE(t2.auto_deactiveer_pelgrims_dagen_na_reis, 0))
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

-- ⚠️ BELANGRIJK: Deze functie checkt op datum, niet alleen status
-- Dit betekent dat ook gearchiveerde trips worden gecheckt als ze nog relevant zijn
-- (d.w.z. als current_date <= einddatum + auto_deactiveer_pelgrims_dagen_na_reis)
-- Dit lost het probleem op waarbij pelgrims niet worden gedeactiveerd als trips
-- automatisch worden gearchiveerd voordat de deactivatie window is verstreken.
```

**Verificatie**:
```sql
-- Check of functie bestaat
SELECT 
    proname AS function_name,
    prosrc AS function_source
FROM pg_proc
WHERE proname = 'update_pilgrim_status_for_trip';
```

**Acceptatie**: ✅ Functie bestaat en compileert zonder errors

---

### Stap 3.2: Maak trigger

**Actie**: Maak trigger die functie aanroept bij wijziging van trip data.

**SQL Script**:
```sql
-- ============================================
-- Fase 3.2: Maak trigger voor trip wijzigingen
-- ============================================

-- Drop bestaande trigger indien bestaat
DROP TRIGGER IF EXISTS trip_dates_changed_update_pilgrim_status ON trips;

-- Maak nieuwe trigger
CREATE TRIGGER trip_dates_changed_update_pilgrim_status
AFTER UPDATE OF startdatum, einddatum, toon_reisschema_dagen_voor_vertrek, auto_deactiveer_pelgrims_dagen_na_reis, status
ON trips
FOR EACH ROW
WHEN (
  OLD.startdatum IS DISTINCT FROM NEW.startdatum OR
  OLD.einddatum IS DISTINCT FROM NEW.einddatum OR
  OLD.toon_reisschema_dagen_voor_vertrek IS DISTINCT FROM NEW.toon_reisschema_dagen_voor_vertrek OR
  OLD.auto_deactiveer_pelgrims_dagen_na_reis IS DISTINCT FROM NEW.auto_deactiveer_pelgrims_dagen_na_reis OR
  OLD.status IS DISTINCT FROM NEW.status
)
EXECUTE FUNCTION update_pilgrim_status_for_trip();

-- Voeg comment toe
COMMENT ON TRIGGER trip_dates_changed_update_pilgrim_status ON trips IS 
  'Update pelgrim status direct bij wijziging van trip data.';
```

**Verificatie**:
```sql
-- Check of trigger bestaat
SELECT 
    trigger_name,
    event_manipulation,
    event_object_table,
    action_statement
FROM information_schema.triggers
WHERE trigger_schema = 'public'
  AND trigger_name = 'trip_dates_changed_update_pilgrim_status';
```

**Acceptatie**: ✅ Trigger bestaat en is gekoppeld aan `trips` tabel

---

### Stap 3.3: Test trigger

**Actie**: Test de trigger met test data.

**⚠️ BELANGRIJK**: Je kunt de trigger testen via:
- **Optie A**: Direct SQL (zie script hieronder)
- **Optie B**: Via UI (wijzig startdatum/einddatum van een reis in de applicatie)

**Beide opties werken** - de trigger draait op database-niveau en wordt aangeroepen bij elke UPDATE, ongeacht waar die vandaan komt.

---

**Test Optie A: Via Direct SQL**

**Test Script**:
```sql
-- ============================================
-- Fase 3.3: Test trigger via SQL
-- ============================================

-- Test 1: Wijzig startdatum van een trip
-- (Vervang <trip_id> met echte trip ID)
BEGIN;
  -- Noteer huidige status van pelgrims VOOR wijziging
  SELECT 
    u.id,
    u.status AS status_voor,
    p.id AS pilgrim_id,
    t.startdatum AS oude_startdatum,
    t.einddatum,
    t.toon_reisschema_dagen_voor_vertrek,
    t.auto_deactiveer_pelgrims_dagen_na_reis
  FROM trip_pilgrims tp
  JOIN pilgrims p ON tp.pilgrim_id = p.id
  JOIN users u ON u.auth_user_id = p.auth_user_id
  JOIN trips t ON tp.trip_id = t.id
  WHERE tp.trip_id = '<trip_id>'
  LIMIT 5;
  
  -- Wijzig startdatum (bijv. 7 dagen eerder)
  UPDATE trips
  SET startdatum = startdatum - INTERVAL '7 days'
  WHERE id = '<trip_id>';
  
  -- Check of status is geüpdatet NA wijziging
  SELECT 
    u.id,
    u.status AS status_na,
    p.id AS pilgrim_id,
    t.startdatum AS nieuwe_startdatum
  FROM trip_pilgrims tp
  JOIN pilgrims p ON tp.pilgrim_id = p.id
  JOIN users u ON u.auth_user_id = p.auth_user_id
  JOIN trips t ON tp.trip_id = t.id
  WHERE tp.trip_id = '<trip_id>'
  LIMIT 5;
  
  -- Check logging
  SELECT * FROM pilgrim_status_updates_log
  WHERE trip_id = '<trip_id>'
  ORDER BY created_at DESC
  LIMIT 5;
ROLLBACK; -- Of COMMIT; als je de wijziging wilt behouden
```

---

**Test Optie B: Via UI (Aanbevolen voor realistische test)**

**Stappen**:
1. Open een reis in de applicatie (bijv. `/dashboard/organisator/reizen/[id]`)
2. **Noteer eerst** de huidige status van pelgrims die aan deze reis gekoppeld zijn:
   ```sql
   -- Voer dit uit VOOR je de wijziging maakt in de UI
   SELECT 
     u.id,
     u.status,
     p.voornaam,
     p.achternaam,
     t.startdatum,
     t.einddatum
   FROM trip_pilgrims tp
   JOIN pilgrims p ON tp.pilgrim_id = p.id
   JOIN users u ON u.auth_user_id = p.auth_user_id
   JOIN trips t ON tp.trip_id = t.id
   WHERE tp.trip_id = '<trip_id>';
   ```
3. Wijzig in de UI de **startdatum** van de reis (bijv. 7 dagen eerder)
4. Save de wijziging
5. **Check direct daarna** of de status is geüpdatet:
   ```sql
   -- Voer dit uit NA je de wijziging hebt opgeslagen in de UI
   SELECT 
     u.id,
     u.status,
     p.voornaam,
     p.achternaam,
     t.startdatum AS nieuwe_startdatum
   FROM trip_pilgrims tp
   JOIN pilgrims p ON tp.pilgrim_id = p.id
   JOIN users u ON u.auth_user_id = p.auth_user_id
   JOIN trips t ON tp.trip_id = t.id
   WHERE tp.trip_id = '<trip_id>';
   ```
6. **Check logging**:
   ```sql
   SELECT * FROM pilgrim_status_updates_log
   WHERE trip_id = '<trip_id>'
     AND update_type = 'trigger'
   ORDER BY created_at DESC
   LIMIT 10;
   ```

**Verwachte resultaten**:
- ✅ Status van pelgrims is geüpdatet (actief/inactief op basis van nieuwe startdatum)
- ✅ Er zijn entries in `pilgrim_status_updates_log` met `update_type = 'trigger'`
- ✅ De reden in de log bevat informatie over de trip wijziging

**Acceptatie**: ✅ Trigger werkt en update status + logging (via SQL OF via UI)

---

## Fase 4: Trip Aanmaak Logica

### Stap 4.1: Update trip creation API

**Actie**: Pas `app/api/trips/route.ts` aan om default waarde te kopiëren uit `trip_settings`.

**Bestand**: `app/api/trips/route.ts`

**Wijziging**:
```typescript
// In de POST handler, na het ophalen van trip_settings:
const { data: tripSettings } = await supabaseAdmin
  .from('trip_settings')
  .select('*')
  .eq('organisatie_id', organisatieId)
  .maybeSingle();

// Voeg toe aan tripData object:
const tripData = {
  // ... bestaande velden
  auto_deactiveer_pelgrims_dagen_na_reis: tripSettings?.auto_deactiveer_pelgrims_dagen_na_reis ?? 14,
  // ... rest van velden
};
```

**Verificatie**:
1. Maak nieuwe trip via UI
2. Check database: `SELECT auto_deactiveer_pelgrims_dagen_na_reis FROM trips WHERE id = '<nieuwe_trip_id>';`
3. Verwachte: waarde komt overeen met `trip_settings` default

**Acceptatie**: ✅ Nieuwe trips krijgen correcte default waarde

---

## Fase 5: Cronjob Implementatie

**⚠️ UPDATE**: We gebruiken nu **Supabase Edge Functions** in plaats van Next.js API routes. Zie `SUPABASE_EDGE_FUNCTION_SETUP.md` voor de volledige setup.

### Stap 5.1: Maak Edge Function (Vervangen van Next.js API route)

**Actie**: Maak Supabase Edge Function voor cronjob.

**Bestand**: `supabase/functions/update-pilgrim-status/index.ts` (nieuw bestand)
**Config**: `supabase/functions/update-pilgrim-status/config.toml` (cron schedule)

**Implementatie**: Zie `supabase/functions/update-pilgrim-status/index.ts`

**Belangrijk**:
- Edge Function gebruikt Supabase Edge Function Scheduler via `config.toml`
- Schedule: `"1 23 * * *"` (dagelijks om 23:01 UTC = 00:01 CET winter, 01:01 CEST zomer)
- Werkt op alle Supabase tiers (inclusief Free Tier)
- Geen externe services nodig

**Deployment**:
```bash
supabase functions deploy update-pilgrim-status
```

**⚠️ Opmerking**: Deze implementatie vereist een database functie `get_pilgrims_with_trip_windows`. Zie Stap 5.2.

---

### Stap 5.2: Maak database functie voor cronjob

**Actie**: Maak efficiënte database functie voor status berekening.

**SQL Script**:
```sql
-- ============================================
-- Fase 5.2: Maak database functie voor cronjob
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
      -- Trip is relevant als we binnen 30 dagen na het window eind vallen
      -- Dit zorgt ervoor dat we ook trips checken die net buiten het window vallen
      -- (zodat we pelgrims kunnen deactiveren), maar niet te ver in het verleden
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
```

**Verificatie**:
```sql
-- Test functie
SELECT * FROM get_pilgrims_with_trip_windows(
  '<organisatie_id>'::UUID,
  CURRENT_DATE
);
```

**Acceptatie**: ✅ Functie werkt en retourneert correcte resultaten

---

### Stap 5.3: Configureer cronjob scheduling

**Actie**: Configureer Supabase Edge Function Scheduler via `config.toml`.

**Implementatie**: 
- Bestand: `supabase/functions/update-pilgrim-status/config.toml`
- Schedule: `"1 23 * * *"` (dagelijks om 23:01 UTC = 00:01 CET winter, 01:01 CEST zomer)
- Automatisch geconfigureerd bij deployment van Edge Function

**Deployment**:
```bash
supabase functions deploy update-pilgrim-status
```

**⚠️ Belangrijk**: 
- De "Crons" tab is mogelijk niet zichtbaar in alle Supabase versies/tiers
- De cronjob kan wel actief zijn ondanks dat de tab niet zichtbaar is
- Verifieer morgen om 00:01 Europe/Amsterdam of de cronjob automatisch heeft gedraaid

**Verificatie**:
- Test Edge Function handmatig: Zie `test-edge-function.sh` of `STAP-4-6-VERIFICATIE-GUIDE.md`
- Check logs: `SELECT * FROM pilgrim_status_updates_log WHERE update_type = 'cronjob' ORDER BY created_at DESC LIMIT 10;`
- Check Edge Function logs: Supabase Dashboard → Edge Functions → update-pilgrim-status → Logs

**Acceptatie**: ✅ Edge Function werkt (getest: 73 pelgrims geüpdatet). Automatische cronjob verificatie: wachten op eerste automatische run.

---

## Fase 6: UI Wijzigingen

### Stap 6.1: Standaard instellingen pagina

**Actie**: Voeg veld toe voor `auto_deactiveer_pelgrims_dagen_na_reis` in standaard instellingen.

**Bestand**: Zoek de standaard instellingen pagina (waarschijnlijk `app/dashboard/organisator/mijn-organisatie/page.tsx` of vergelijkbaar)

**Wijziging**:
- Voeg input veld toe voor `auto_deactiveer_pelgrims_dagen_na_reis`
- Zelfde stijl als `toon_reisschema_dagen_voor_vertrek`
- Save naar `trip_settings` tabel

**Verificatie**:
1. Open standaard instellingen pagina
2. Wijzig waarde
3. Save
4. Check database: `SELECT auto_deactiveer_pelgrims_dagen_na_reis FROM trip_settings WHERE organisatie_id = '<org_id>';`

**Acceptatie**: ✅ Waarde kan worden bewerkt en opgeslagen

---

### Stap 6.2: Reis detail pagina

**Actie**: Voeg veld toe voor `auto_deactiveer_pelgrims_dagen_na_reis` in reis detail pagina.

**Bestand**: `app/dashboard/organisator/reizen/[id]/page.tsx`

**Wijziging**:
- Voeg input veld toe voor `auto_deactiveer_pelgrims_dagen_na_reis`
- Zelfde stijl als `toon_reisschema_dagen_voor_vertrek`
- Save naar `trips` tabel
- Trigger zal automatisch status updates doen

**Verificatie**:
1. Open reis detail pagina
2. Wijzig waarde
3. Save
4. Check database: `SELECT auto_deactiveer_pelgrims_dagen_na_reis FROM trips WHERE id = '<trip_id>';`
5. Check of trigger heeft gedraaid: `SELECT * FROM pilgrim_status_updates_log WHERE trip_id = '<trip_id>' ORDER BY created_at DESC LIMIT 5;`

**Acceptatie**: ✅ Waarde kan worden bewerkt en trigger werkt

---

## Fase 7: Testing & Validatie

### Stap 7.1: Test trigger bij trip wijziging

**Test Cases**:
1. **Test 1**: Wijzig startdatum → pelgrims moeten actief worden (als binnen window)
2. **Test 2**: Wijzig einddatum → pelgrims moeten inactief worden (als buiten window)
3. **Test 3**: Wijzig `toon_reisschema_dagen_voor_vertrek` → window start verandert
4. **Test 4**: Wijzig `auto_deactiveer_pelgrims_dagen_na_reis` → window end verandert
5. **Test 5**: Pelgrim met meerdere trips → blijft actief als minstens één trip actief is

**SQL Test Script**:
```sql
-- Test trigger met verschillende scenario's
-- (Vervang <trip_id> en <pelgrim_id> met echte IDs)

-- Scenario 1: Startdatum wijzigen
UPDATE trips
SET startdatum = CURRENT_DATE + INTERVAL '5 days'
WHERE id = '<trip_id>';

-- Check resultaat
SELECT 
  u.id,
  u.status,
  t.startdatum,
  t.toon_reisschema_dagen_voor_vertrek,
  (t.startdatum - COALESCE(t.toon_reisschema_dagen_voor_vertrek, 0)) AS window_start
FROM users u
JOIN pilgrims p ON u.auth_user_id = p.auth_user_id
JOIN trip_pilgrims tp ON tp.pilgrim_id = p.id
JOIN trips t ON tp.trip_id = t.id
WHERE t.id = '<trip_id>'
LIMIT 5;
```

**Acceptatie**: ✅ Alle test cases slagen

---

### Stap 7.2: Test cronjob

**Test Cases**:
1. **Test 1**: Call API route handmatig → check of status updates gebeuren
2. **Test 2**: Check logging tabel → updates worden gelogd
3. **Test 3**: Test met verschillende datums (simuleer verschillende dagen)

**Manual Test**:
```bash
# Test API route
curl -X GET https://your-domain.com/api/cron/update-pilgrim-status \
  -H "Authorization: Bearer <CRON_SECRET>"

# Check resultaat
SELECT * FROM pilgrim_status_updates_log 
WHERE update_type = 'cronjob' 
ORDER BY created_at DESC 
LIMIT 10;
```

**Acceptatie**: ✅ Cronjob werkt en update status + logging

---

### Stap 7.3: Edge cases testen

**Test Cases**:
1. **NULL waarden**: Trip zonder startdatum/einddatum → skip
2. **Negatieve waarden**: Negatieve dagen → valideer (min 0)
3. **Pelgrim zonder trips**: → inactief
4. **Trip zonder pelgrims**: → skip
5. **Meerdere trips**: Pelgrim met overlappende windows → blijft actief
6. **Trip status**: Alleen 'actief' en 'gepland' → andere statussen worden genegeerd

**Acceptatie**: ✅ Alle edge cases worden correct afgehandeld

---

### Stap 7.4: Multi-org isolatie testen

**Test Cases**:
1. **Test 1**: Pelgrim in org A en org B → updates zijn geïsoleerd per org
2. **Test 2**: Trip in org A wijzigen → alleen pelgrims in org A worden geüpdatet

**SQL Test Script**:
```sql
-- Test multi-org isolatie
-- (Vervang met echte IDs)

-- Check pelgrim in beide orgs
SELECT 
  u.id,
  u.organisatie_id,
  u.status,
  o.bedrijfsnaam
FROM users u
JOIN organisaties o ON u.organisatie_id = o.id
WHERE u.auth_user_id = '<auth_user_id>';

-- Wijzig trip in org A
UPDATE trips
SET startdatum = CURRENT_DATE + INTERVAL '5 days'
WHERE id = '<trip_id_org_a>';

-- Check of alleen org A pelgrim is geüpdatet
SELECT 
  u.id,
  u.organisatie_id,
  u.status,
  o.bedrijfsnaam
FROM users u
JOIN organisaties o ON u.organisatie_id = o.id
WHERE u.auth_user_id = '<auth_user_id>';
```

**Acceptatie**: ✅ Multi-org isolatie werkt correct

---

### Stap 7.5: Performance testen

**Test Cases**:
1. **Test 1**: Grote dataset (veel trips/pelgrims) → cronjob moet efficiënt zijn
2. **Test 2**: Check query performance met EXPLAIN ANALYZE

**SQL Performance Test**:
```sql
-- Check query performance
EXPLAIN ANALYZE
SELECT * FROM get_pilgrims_with_trip_windows(
  '<organisatie_id>'::UUID,
  CURRENT_DATE
);

-- Check index usage
SELECT 
  schemaname,
  tablename,
  indexname,
  idx_scan,
  idx_tup_read,
  idx_tup_fetch
FROM pg_stat_user_indexes
WHERE tablename IN ('trips', 'trip_pilgrims', 'pilgrims', 'users');
```

**Acceptatie**: ✅ Performance is acceptabel (< 5 seconden voor grote datasets)

---

## Rollback Plan

### Database Rollback

**Als er problemen zijn**:
```sql
-- Verwijder trigger
DROP TRIGGER IF EXISTS trip_dates_changed_update_pilgrim_status ON trips;

-- Verwijder functie
DROP FUNCTION IF EXISTS update_pilgrim_status_for_trip();
DROP FUNCTION IF EXISTS get_pilgrims_with_trip_windows(UUID, DATE);

-- Verwijder logging tabel (optioneel)
DROP TABLE IF EXISTS pilgrim_status_updates_log;

-- Verwijder kolom (optioneel - alleen als echt nodig)
-- ALTER TABLE trips DROP COLUMN IF EXISTS auto_deactiveer_pelgrims_dagen_na_reis;
-- ALTER TABLE trip_settings DROP COLUMN IF EXISTS auto_deactiveer_pelgrims_dagen_na_reis;
```

### Code Rollback

**Git revert**:
```bash
git revert <commit-hash>
# Of
git reset --hard <previous-commit>
```

---

## Belangrijke Notities

1. **Tijdzone**: Alle datums gebruiken Europe/Amsterdam tijdzone
2. **NULL handling**: Trips zonder startdatum/einddatum worden overgeslagen
3. **Status check**: Alleen trips met status 'actief' of 'gepland' worden meegenomen
4. **Multi-org**: Updates zijn geïsoleerd per organisatie
5. **Logging**: Alle updates worden gelogd voor debugging
6. **Performance**: Batch processing voor grote datasets
7. **Cronjob timing**: 00:01 Europe/Amsterdam dagelijks

---

## Support & Troubleshooting

### Veelvoorkomende Problemen

**Probleem**: Trigger werkt niet
- **Oplossing**: Check of trigger bestaat: `SELECT * FROM information_schema.triggers WHERE trigger_name = 'trip_dates_changed_update_pilgrim_status';`
- **Oplossing**: Check functie: `SELECT * FROM pg_proc WHERE proname = 'update_pilgrim_status_for_trip';`

**Probleem**: Cronjob werkt niet
- **Oplossing**: Check API route: test handmatig met curl
- **Oplossing**: Check logs: `SELECT * FROM pilgrim_status_updates_log WHERE update_type = 'cronjob' ORDER BY created_at DESC LIMIT 10;`
- **Oplossing**: Check cronjob scheduling: `SELECT * FROM cron.job WHERE jobname = 'update-pilgrim-status-daily';`

**Probleem**: Status wordt niet geüpdatet
- **Oplossing**: Check trip status (moet 'actief' of 'gepland' zijn)
- **Oplossing**: Check startdatum/einddatum (moet niet NULL zijn)
- **Oplossing**: Check toegangswindow berekening: `SELECT startdatum - toon_reisschema_dagen_voor_vertrek AS window_start, einddatum + auto_deactiveer_pelgrims_dagen_na_reis AS window_end FROM trips WHERE id = '<trip_id>';`

---

## Volgende Stappen

Na voltooiing van alle fases:
1. Monitor logging tabel voor eerste week
2. Check performance metrics
3. Verzamel feedback van gebruikers
4. Optimaliseer indien nodig

---

**Status**: 🟡 **Bijna compleet - wachten op automatische cronjob verificatie**

**Laatste update**: 2025-11-18

**Huidige status**:
- ✅ Alle database wijzigingen geïmplementeerd
- ✅ Trigger werkt correct
- ✅ Edge Function werkt correct (getest: 73 pelgrims geüpdatet)
- ✅ UI wijzigingen geïmplementeerd
- ⏳ Automatische cronjob verificatie: wachten op eerste automatische run (morgen 00:01 Europe/Amsterdam)
- ⏳ Edge cases en performance tests: nog uit te voeren

**Volgende stappen**:
1. Morgen checken of automatische cronjob heeft gedraaid (00:01 Europe/Amsterdam)
2. Als cronjob niet automatisch draait: overwegen GitHub Actions workflow als alternatief
3. Edge cases en performance tests uitvoeren
4. Multi-org isolatie testen

