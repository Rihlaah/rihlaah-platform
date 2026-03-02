


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


CREATE EXTENSION IF NOT EXISTS "pg_net" WITH SCHEMA "extensions";






COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE EXTENSION IF NOT EXISTS "btree_gin" WITH SCHEMA "public";






CREATE EXTENSION IF NOT EXISTS "pg_graphql" WITH SCHEMA "graphql";






CREATE EXTENSION IF NOT EXISTS "pg_stat_statements" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "pg_trgm" WITH SCHEMA "public";






CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "supabase_vault" WITH SCHEMA "vault";






CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA "extensions";






CREATE TYPE "public"."discount_scope_enum" AS ENUM (
    'total',
    'per_pax'
);


ALTER TYPE "public"."discount_scope_enum" OWNER TO "postgres";


CREATE TYPE "public"."discount_type_enum" AS ENUM (
    'fixed',
    'percentage'
);


ALTER TYPE "public"."discount_type_enum" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."auto_add_admin_to_whitelist"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
    -- Als nieuwe user admin role heeft, voeg toe aan whitelist
    IF NEW.role && ARRAY['admin']::text[] AND NEW.auth_user_id IS NOT NULL THEN
        INSERT INTO public.admin_whitelist (auth_user_id, email, notes)
        VALUES (NEW.auth_user_id, NEW.email, 'Auto-added when user was created with admin role')
        ON CONFLICT (auth_user_id) DO NOTHING;
    END IF;
    
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."auto_add_admin_to_whitelist"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."bulk_upsert_room_type_counts"("_param_accommodation_id" "uuid", "_param_counts" "jsonb") RETURNS TABLE("id" "uuid", "accommodation_id" "uuid", "room_type" character varying, "count" integer, "remarks" "text", "created_at" timestamp with time zone, "updated_at" timestamp with time zone)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  -- Stap 1: Delete oude records
  -- We bouwen de query als string, zodat Postgres niet in de war raakt over namen
  EXECUTE format('
    DELETE FROM room_type_counts
    WHERE accommodation_id = %L
    AND room_type NOT IN (
      SELECT value->>''room_type''
      FROM jsonb_array_elements(%L::jsonb)
    )', _param_accommodation_id, _param_counts);

  -- Stap 2: Insert/Update nieuwe records
  -- Ook hier als string: %L zorgt voor veilige invoeging van variabelen
  RETURN QUERY EXECUTE format('
    WITH input_rows AS (
      SELECT
        %L::uuid AS acc_id,
        (item->>''room_type'')::VARCHAR AS rt,
        (item->>''count'')::INTEGER AS cnt,
        NULLIF(item->>''remarks'', '''') AS rem
      FROM jsonb_array_elements(%L::jsonb) AS item
    )
    INSERT INTO room_type_counts (
      accommodation_id,
      room_type,
      count,
      remarks,
      updated_at
    )
    SELECT
      acc_id,
      rt,
      cnt,
      rem,
      NOW()
    FROM input_rows
    ON CONFLICT (accommodation_id, room_type)
    DO UPDATE SET
      count = EXCLUDED.count,
      remarks = EXCLUDED.remarks,
      updated_at = NOW()
    RETURNING
      id,
      accommodation_id,
      room_type,
      count,
      remarks,
      created_at,
      updated_at
  ', _param_accommodation_id, _param_counts);

END;
$$;


ALTER FUNCTION "public"."bulk_upsert_room_type_counts"("_param_accommodation_id" "uuid", "_param_counts" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."calculate_trip_status"("start_date" "date", "end_date" "date") RETURNS "text"
    LANGUAGE "plpgsql" IMMUTABLE
    AS $$
DECLARE
  today_date DATE;
  start_date_only DATE;
  end_date_only DATE;
BEGIN
  -- Get today's date (without time)
  today_date := CURRENT_DATE;
  
  -- Ensure dates are DATE type (strip time if any)
  start_date_only := start_date;
  end_date_only := end_date;
  
  -- Calculate status based on dates
  IF start_date_only > today_date THEN
    RETURN 'gepland';
  ELSIF end_date_only >= today_date THEN
    RETURN 'op_reis';
  ELSE
    RETURN 'gearchiveerd';
  END IF;
END;
$$;


ALTER FUNCTION "public"."calculate_trip_status"("start_date" "date", "end_date" "date") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."check_discount_org_match"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
DECLARE
    code_org_id UUID;
BEGIN
    -- Als er geen kortingscode is gebruikt, is alles oké.
    IF NEW.discount_code_id IS NULL THEN
        RETURN NEW;
    END IF;

    -- Haal het organisatie_id op van de gebruikte code
    SELECT organisatie_id INTO code_org_id
    FROM public.discount_codes
    WHERE id = NEW.discount_code_id;

    -- De Check: Matcht de organisatie van de code met de organisatie van de boeking?
    IF code_org_id IS DISTINCT FROM NEW.organisation_id THEN
        RAISE EXCEPTION 'SECURITY VIOLATION: Discount code (Org %) does not belong to the booking organization (Org %)', code_org_id, NEW.organisation_id;
    END IF;

    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."check_discount_org_match"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."check_unique_active_discount_code"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
    v_conflicting_count INTEGER;
    v_is_new_code_active BOOLEAN;
BEGIN
    -- Determine if the NEW code is active
    -- Active = is_active = true AND (expires_at IS NULL OR expires_at > NOW())
    v_is_new_code_active := NEW.is_active = true 
        AND (NEW.expires_at IS NULL OR NEW.expires_at > NOW());

    -- Only check for conflicts if the NEW code itself is active
    -- If we're deactivating a code, we don't need to check for conflicts
    IF v_is_new_code_active THEN
        -- Check if there's another active code with the same name (case-insensitive)
        SELECT COUNT(*)
        INTO v_conflicting_count
        FROM public.discount_codes
        WHERE organisatie_id = NEW.organisatie_id
          AND UPPER(code) = UPPER(NEW.code)
          AND id != NEW.id  -- Exclude the current record (for UPDATE operations)
          AND is_active = true
          AND (expires_at IS NULL OR expires_at > NOW());

        -- If a conflict is found, raise an exception
        IF v_conflicting_count > 0 THEN
            RAISE EXCEPTION 'DUPLICATE_ACTIVE_CODE: Een actieve kortingscode met deze naam bestaat al voor deze organisatie.'
                USING ERRCODE = '23505';  -- unique_violation error code
        END IF;
    END IF;

    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."check_unique_active_discount_code"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."check_unique_active_discount_code"() IS 'Validates that no two active discount codes with the same name (case-insensitive) exist for the same organization. Allows reuse of code names for inactive/expired codes.';



CREATE OR REPLACE FUNCTION "public"."cleanup_specific_orphan_auth_user"("p_auth_user_id" "uuid") RETURNS boolean
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
    still_in_use BOOLEAN := FALSE;
    is_admin BOOLEAN := FALSE;
    auth_user_email TEXT;
    auth_user_metadata JSONB;
BEGIN
    -- Check of deze specifieke auth_user_id nog ergens wordt gebruikt
    SELECT EXISTS(
        SELECT 1 FROM public.users WHERE auth_user_id = p_auth_user_id
        UNION ALL
        SELECT 1 FROM public.pilgrims WHERE auth_user_id = p_auth_user_id
        UNION ALL
        SELECT 1 FROM public.guides WHERE auth_user_id = p_auth_user_id
    ) INTO still_in_use;
    
    -- Als nog in gebruik, niet verwijderen
    IF still_in_use THEN
        RETURN FALSE; -- Nog in gebruik, niet verwijderd
    END IF;
    
    -- Check of het een admin account is (admin accounts behouden)
    -- Check 1: Whitelist tabel (meest betrouwbaar)
    SELECT EXISTS(
        SELECT 1 FROM public.admin_whitelist 
        WHERE auth_user_id = p_auth_user_id
    ) INTO is_admin;
    
    -- Check 2: Email pattern (als backup)
    IF NOT is_admin THEN
        SELECT 
            email,
            raw_user_meta_data
        INTO 
            auth_user_email,
            auth_user_metadata
        FROM auth.users 
        WHERE id = p_auth_user_id;
        
        IF auth_user_email IS NOT NULL THEN
            IF auth_user_email LIKE '%@admin.%' 
               OR auth_user_email LIKE 'admin@%'
               OR (auth_user_metadata IS NOT NULL AND (
                   auth_user_metadata->>'role' = 'admin'
                   OR auth_user_metadata->>'role' = '["admin"]'
                   OR auth_user_metadata->>'admin' = 'true'
               )) THEN
                is_admin := TRUE;
            END IF;
        END IF;
    END IF;
    
    -- Alleen verwijderen als niet in gebruik EN geen admin
    IF NOT is_admin THEN
        DELETE FROM auth.users WHERE id = p_auth_user_id;
        RETURN TRUE; -- Verwijderd
    END IF;
    
    RETURN FALSE; -- Niet verwijderd (admin account)
END;
$$;


ALTER FUNCTION "public"."cleanup_specific_orphan_auth_user"("p_auth_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."copy_room_data"("_source_acc_id" "uuid", "_target_acc_id" "uuid") RETURNS TABLE("rooms_copied" integer, "assignments_copied" integer)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_rooms_count INTEGER;
  v_assignments_count INTEGER;
BEGIN
  -- 1. Maak de doel-accommodatie helemaal schoon
  -- Verwijder assignments (gebruik expliciete aliassen voor veiligheid)
  DELETE FROM room_assignments
  WHERE room_availability_id IN (
    SELECT id FROM room_availability WHERE accommodation_id = _target_acc_id
  );

  -- Verwijder kamers
  DELETE FROM room_availability
  WHERE accommodation_id = _target_acc_id;

  -- Verwijder counts
  DELETE FROM room_type_counts
  WHERE accommodation_id = _target_acc_id;

  -- 2. Kopieer Room Type Counts
  INSERT INTO room_type_counts (accommodation_id, room_type, count, remarks, updated_at)
  SELECT 
    _target_acc_id, 
    room_type, 
    count, 
    remarks, 
    NOW()
  FROM room_type_counts
  WHERE accommodation_id = _source_acc_id;

  -- 3. Kopieer Kamers en leg de relatie tussen OUD en NIEUW vast
  CREATE TEMP TABLE IF NOT EXISTS _room_mapping (old_id UUID, new_id UUID, room_num TEXT) ON COMMIT DROP;
  
  -- *** FIX HIERONDER: Voeg WHERE clause toe om de error te voorkomen ***
  DELETE FROM _room_mapping WHERE 1=1; 

  WITH source_rooms AS (
    SELECT id, room_number, room_type, max_occupancy, is_available
    FROM room_availability
    WHERE accommodation_id = _source_acc_id
  ),
  inserted_rooms AS (
    INSERT INTO room_availability (
      accommodation_id, room_number, room_type, max_occupancy, is_available, updated_at
    )
    SELECT 
      _target_acc_id, room_number, room_type, max_occupancy, is_available, NOW()
    FROM source_rooms
    RETURNING id, room_number
  )
  INSERT INTO _room_mapping (old_id, new_id, room_num)
  SELECT s.id, i.id, s.room_number
  FROM source_rooms s
  JOIN inserted_rooms i ON s.room_number = i.room_number;

  GET DIAGNOSTICS v_rooms_count = ROW_COUNT;

  -- 4. Kopieer Assignments
  WITH source_assignments AS (
    SELECT 
      ra.room_availability_id AS old_room_id,
      ra.pilgrim_id,
      ra.assigned_by
    FROM room_assignments ra
    JOIN room_availability room ON room.id = ra.room_availability_id
    WHERE room.accommodation_id = _source_acc_id
  )
  INSERT INTO room_assignments (room_availability_id, pilgrim_id, assigned_by, assigned_at)
  SELECT 
    m.new_id,
    sa.pilgrim_id,
    sa.assigned_by,
    NOW()
  FROM source_assignments sa
  JOIN _room_mapping m ON sa.old_room_id = m.old_id;

  GET DIAGNOSTICS v_assignments_count = ROW_COUNT;

  -- 5. Return resultaat
  RETURN QUERY SELECT v_rooms_count, v_assignments_count;
END;
$$;


ALTER FUNCTION "public"."copy_room_data"("_source_acc_id" "uuid", "_target_acc_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."create_organisation_sequence"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
BEGIN
    INSERT INTO public.organisation_sequences (organisatie_id, current_booking_number)
    VALUES (NEW.id, 0)
    ON CONFLICT (organisatie_id) DO NOTHING;
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."create_organisation_sequence"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."generate_slug"("input_text" "text") RETURNS "text"
    LANGUAGE "plpgsql" IMMUTABLE
    AS $$
DECLARE
  slug_text TEXT;
BEGIN
  -- Convert to lowercase
  slug_text := LOWER(input_text);
  
  -- Replace non-alphanumeric characters with hyphens
  slug_text := REGEXP_REPLACE(slug_text, '[^a-z0-9]+', '-', 'g');
  
  -- Replace multiple consecutive hyphens with single hyphen
  slug_text := REGEXP_REPLACE(slug_text, '-+', '-', 'g');
  
  -- Trim hyphens from start and end
  slug_text := TRIM(BOTH '-' FROM slug_text);
  
  RETURN slug_text;
END;
$$;


ALTER FUNCTION "public"."generate_slug"("input_text" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."generate_slug"("input_text" "text") IS 'Generates URL-friendly slug from input text';



CREATE OR REPLACE FUNCTION "public"."get_activity_stats"("activity_ids" "uuid"[]) RETURNS TABLE("activity_id" "uuid", "response_count" bigint)
    LANGUAGE "sql" SECURITY DEFINER
    AS $$
  SELECT 
    activity_id,
    COUNT(*) as response_count
  FROM activity_responses
  WHERE activity_id = ANY(activity_ids)
  GROUP BY activity_id;
$$;


ALTER FUNCTION "public"."get_activity_stats"("activity_ids" "uuid"[]) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_analytics_devices"("p_trip_ids" "uuid"[], "p_start_date" timestamp with time zone, "p_end_date" timestamp with time zone) RETURNS TABLE("device_type" "text", "unique_sessions" bigint)
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  RETURN QUERY
  SELECT
    bae.device_type,
    COUNT(DISTINCT bae.session_id) as unique_sessions
  FROM
    booking_analytics_events bae
  WHERE
    bae.event_type = 'view_page'
    AND bae.trip_id = ANY(p_trip_ids)
    AND bae.created_at >= p_start_date
    AND bae.created_at <= p_end_date
  GROUP BY
    bae.device_type;
END;
$$;


ALTER FUNCTION "public"."get_analytics_devices"("p_trip_ids" "uuid"[], "p_start_date" timestamp with time zone, "p_end_date" timestamp with time zone) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_analytics_funnel"("p_trip_ids" "uuid"[], "p_start_date" timestamp with time zone, "p_end_date" timestamp with time zone) RETURNS TABLE("event_type" "text", "unique_sessions" bigint)
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  RETURN QUERY
  SELECT
    bae.event_type,
    COUNT(DISTINCT bae.session_id) as unique_sessions
  FROM
    booking_analytics_events bae
  WHERE
    bae.trip_id = ANY(p_trip_ids)
    AND bae.created_at >= p_start_date
    AND bae.created_at <= p_end_date
  GROUP BY
    bae.event_type;
END;
$$;


ALTER FUNCTION "public"."get_analytics_funnel"("p_trip_ids" "uuid"[], "p_start_date" timestamp with time zone, "p_end_date" timestamp with time zone) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_auth_guide_id"() RETURNS "uuid"
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT id FROM public.guides WHERE auth_user_id = auth.uid() LIMIT 1;
$$;


ALTER FUNCTION "public"."get_auth_guide_id"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_guide_trip_ids"() RETURNS SETOF "uuid"
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  -- 1. Haal trips op waar ik HOOFD-begeleider ben
  SELECT id FROM trips 
  WHERE begeleider_id IN (
    SELECT id FROM guides WHERE auth_user_id = auth.uid()
  )
  
  UNION
  
  -- 2. Haal trips op waar ik GROEPS-begeleider ben
  SELECT trip_id FROM groups 
  WHERE guide_id IN (
    SELECT id FROM guides WHERE auth_user_id = auth.uid()
  );
$$;


ALTER FUNCTION "public"."get_guide_trip_ids"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_my_assigned_room_ids"() RETURNS SETOF "uuid"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT ra.room_availability_id
  FROM room_assignments ra
  JOIN pilgrims p ON ra.pilgrim_id = p.id
  WHERE p.auth_user_id = auth.uid();
$$;


ALTER FUNCTION "public"."get_my_assigned_room_ids"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_my_pilgrim_id"() RETURNS "uuid"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    AS $$
  SELECT id FROM pilgrims WHERE auth_user_id = auth.uid() LIMIT 1;
$$;


ALTER FUNCTION "public"."get_my_pilgrim_id"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_my_room_ids"() RETURNS SETOF "uuid"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT ra.room_availability_id
  FROM room_assignments ra
  JOIN pilgrims p ON ra.pilgrim_id = p.id
  WHERE p.auth_user_id = auth.uid();
$$;


ALTER FUNCTION "public"."get_my_room_ids"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_my_trip_ids"() RETURNS SETOF "uuid"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT trip_id 
  FROM trip_pilgrims 
  WHERE pilgrim_id = (
    SELECT id 
    FROM pilgrims 
    WHERE auth_user_id = auth.uid() 
    LIMIT 1
  );
$$;


ALTER FUNCTION "public"."get_my_trip_ids"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_pilgrim_mail_logs"("target_email" "text", "target_organisation_id" "uuid") RETURNS TABLE("id" "uuid", "subject" "text", "created_at" timestamp with time zone, "booking_number" "text")
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
BEGIN
  RETURN QUERY
  SELECT 
    ml.id,
    ml.subject,
    ml.created_at,
    b.booking_number
  FROM 
    mail_logs ml
  LEFT JOIN 
    bookings b ON ml.booking_id = b.id
  WHERE 
    ml.recipient_email = target_email
    AND (
        -- SCENARIO 1: Directe match op organisatie ID in de log (Veilig)
        ml.organisation_id = target_organisation_id
        OR 
        -- SCENARIO 2: Fallback via de boeking (Voor oude logs of als org_id ontbreekt in log)
        -- Ik ga er hier vanuit dat in 'bookings' de kolom 'organisation_id' heet.
        (ml.organisation_id IS NULL AND b.organisation_id = target_organisation_id)
    )
  ORDER BY 
    ml.created_at DESC;
END;
$$;


ALTER FUNCTION "public"."get_pilgrim_mail_logs"("target_email" "text", "target_organisation_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_pilgrim_room_details"() RETURNS TABLE("accommodation_id" "uuid", "hotel_name" "text", "city" "text", "room_number" "text", "pilgrim_id" "uuid", "voornaam" "text", "achternaam" "text", "geslacht" "text")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT 
    ta.id as accommodation_id,
    ta.hotel_name,
    ta.city,
    rav.room_number,
    p.id as pilgrim_id,
    p.voornaam,
    p.achternaam,
    p.geslacht
  FROM room_assignments ra_me
  -- 1. Vind mijn eigen kamers
  JOIN pilgrims p_me ON ra_me.pilgrim_id = p_me.id
  JOIN room_availability rav ON ra_me.room_availability_id = rav.id
  JOIN trip_accommodations ta ON rav.accommodation_id = ta.id
  -- 2. Vind ALLE assignments in diezelfde kamers (dus ook kamergenoten)
  JOIN room_assignments ra_all ON rav.id = ra_all.room_availability_id
  JOIN pilgrims p ON ra_all.pilgrim_id = p.id
  WHERE p_me.auth_user_id = auth.uid()
  ORDER BY ta.check_in_date, rav.room_number, p.voornaam;
$$;


ALTER FUNCTION "public"."get_pilgrim_room_details"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_pilgrims_with_trip_windows"("p_organisatie_id" "uuid", "p_current_date" "date") RETURNS TABLE("user_id" "uuid", "huidige_status" character varying, "moet_actief_zijn_status" character varying)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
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


ALTER FUNCTION "public"."get_pilgrims_with_trip_windows"("p_organisatie_id" "uuid", "p_current_date" "date") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."get_pilgrims_with_trip_windows"("p_organisatie_id" "uuid", "p_current_date" "date") IS 'Bereken welke pelgrims status update nodig hebben op basis van trip toegangswindows. Checkt op datum, niet alleen status, zodat ook gearchiveerde trips worden meegenomen als ze nog relevant zijn. Fixed: ambiguous user_id column reference.';



CREATE OR REPLACE FUNCTION "public"."get_room_interest_stats"("p_trip_ids" "uuid"[], "p_start_date" timestamp with time zone, "p_end_date" timestamp with time zone) RETURNS TABLE("room_type" "text", "unique_sessions" bigint)
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  RETURN QUERY
  SELECT
    -- FIX: Kijk eerst naar 'room_type' (oud), als die leeg is pak 'roomType' (nieuw)
    COALESCE(metadata->>'room_type', metadata->>'roomType')::text as room_type,
    
    COUNT(DISTINCT session_id) as unique_sessions
  FROM
    booking_analytics_events
  WHERE
    (p_trip_ids IS NULL OR trip_id = ANY(p_trip_ids))
    AND created_at >= p_start_date 
    AND created_at <= p_end_date
    AND event_type IN ('interaction_rooms', 'select_room')
    
    -- FIX: Zorg dat we records pakken waar EEN van de twee keys bestaat
    AND (metadata->>'room_type' IS NOT NULL OR metadata->>'roomType' IS NOT NULL)
  GROUP BY
    1;
END;
$$;


ALTER FUNCTION "public"."get_room_interest_stats"("p_trip_ids" "uuid"[], "p_start_date" timestamp with time zone, "p_end_date" timestamp with time zone) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_room_type_mappings"("p_trip_ids" "uuid"[]) RETURNS TABLE("id" "uuid", "room_type" "text")
    LANGUAGE "sql"
    AS $$
  select 
    r.id, 
    r.room_type
  from 
    room_type_counts r
  join 
    trip_accommodations a on r.accommodation_id = a.id
  where 
    a.trip_id = any(p_trip_ids);
$$;


ALTER FUNCTION "public"."get_room_type_mappings"("p_trip_ids" "uuid"[]) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_time_to_convert"("p_trip_ids" "uuid"[], "p_start_date" timestamp with time zone, "p_end_date" timestamp with time zone) RETURNS TABLE("avg_seconds" numeric, "min_seconds" numeric, "max_seconds" numeric, "total_conversions" bigint)
    LANGUAGE "plpgsql"
    AS $$
begin
  return query
  with session_times as (
    select
      session_id,
      min(created_at) filter (where event_type = 'view_page') as start_time,
      min(created_at) filter (where event_type = 'purchase_completed') as end_time
    from
      booking_analytics_events
    where
      trip_id = any(p_trip_ids)
      and created_at >= p_start_date
      and created_at <= p_end_date
    group by
      session_id
  ),
  durations as (
    select
      extract(epoch from (end_time - start_time)) as duration_seconds
    from
      session_times
    where
      start_time is not null 
      and end_time is not null
      and end_time > start_time -- Filter rare edge cases
  )
  select
    coalesce(avg(duration_seconds), 0) as avg_seconds,
    coalesce(min(duration_seconds), 0) as min_seconds,
    coalesce(max(duration_seconds), 0) as max_seconds,
    count(*) as total_conversions
  from
    durations;
end;
$$;


ALTER FUNCTION "public"."get_time_to_convert"("p_trip_ids" "uuid"[], "p_start_date" timestamp with time zone, "p_end_date" timestamp with time zone) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_user_for_login"("user_auth_id" "uuid") RETURNS TABLE("id" "uuid", "auth_user_id" "uuid", "voornaam" "text", "achternaam" "text", "email" "text", "role" "text", "status" "text", "organisatie_id" "uuid")
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
BEGIN
  -- This function runs with elevated privileges to bypass RLS
  -- It's safe because it only returns the user's own data
  RETURN QUERY
  SELECT 
    u.id,
    u.auth_user_id,
    u.voornaam,
    u.achternaam,
    u.email,
    u.role,
    u.status,
    u.organisatie_id
  FROM users u
  WHERE u.auth_user_id = user_auth_id;
END;
$$;


ALTER FUNCTION "public"."get_user_for_login"("user_auth_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_user_organisatie_ids"("auth_uid" "uuid") RETURNS "uuid"[]
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT ARRAY_AGG(DISTINCT organisatie_id)
  FROM public.users
  WHERE auth_user_id = auth_uid;
$$;


ALTER FUNCTION "public"."get_user_organisatie_ids"("auth_uid" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."handle_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."handle_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."handle_user_login_sync"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
    IF (OLD.last_sign_in_at IS DISTINCT FROM NEW.last_sign_in_at) THEN
        UPDATE public.users
        SET last_login = NEW.last_sign_in_at
        WHERE auth_user_id = NEW.id;
    END IF;
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."handle_user_login_sync"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."increment_booking_number"("p_organisatie_id" "uuid") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
    v_current_val INTEGER;
    v_last_year INTEGER;
    v_current_year INTEGER;
    v_new_val INTEGER;
BEGIN
    -- Bepaal huidig jaar
    v_current_year := EXTRACT(YEAR FROM CURRENT_DATE)::INTEGER;

    -- Haal huidige status op (met lock)
    SELECT current_booking_number, last_reset_year
    INTO v_current_val, v_last_year
    FROM public.organisation_sequences
    WHERE organisatie_id = p_organisatie_id
    FOR UPDATE;

    -- Logica:
    -- 1. Als er nog geen record is (zou via trigger moeten, maar voor zekerheid)
    -- 2. Als het jaar is veranderd
    -- 3. Als het huidige nummer < 411 is (oude data migratie)
    IF v_last_year IS NULL OR v_last_year != v_current_year OR v_current_val < 411 THEN
        v_new_val := 411;
        
        -- Update met nieuw jaar en startwaarde
        UPDATE public.organisation_sequences
        SET current_booking_number = v_new_val,
            last_reset_year = v_current_year,
            updated_at = now()
        WHERE organisatie_id = p_organisatie_id;
    ELSE
        -- Gewoon optellen (1000 wordt 1001, etc.)
        v_new_val := v_current_val + 1;
        
        UPDATE public.organisation_sequences
        SET current_booking_number = v_new_val,
            updated_at = now()
        WHERE organisatie_id = p_organisatie_id;
    END IF;

    RETURN v_new_val;
END;
$$;


ALTER FUNCTION "public"."increment_booking_number"("p_organisatie_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."increment_booking_number"("p_organisatie_id" "uuid") IS 'Atomically increments booking number counter for an organisation and returns the new value. Resets to 411 each year on January 1st. Uses SELECT FOR UPDATE to ensure thread-safety.';



CREATE OR REPLACE FUNCTION "public"."is_admin"() RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users 
    WHERE auth_user_id = auth.uid() 
    AND 'admin' = ANY(role) -- Checkt of 'admin' in de array zit
  );
$$;


ALTER FUNCTION "public"."is_admin"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_organisator"() RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users 
    WHERE auth_user_id = auth.uid() 
    AND 'organisator' = ANY(role)
  );
$$;


ALTER FUNCTION "public"."is_organisator"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_user_active"("p_user_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users 
    WHERE auth_user_id = p_user_id 
    AND status = 'actief'
  );
$$;


ALTER FUNCTION "public"."is_user_active"("p_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."rpc_check_and_update_booking_payment_status"("p_booking_id" "uuid") RETURNS TABLE("booking_id" "uuid", "total_amount" numeric, "total_paid" numeric, "old_payment_status" "text", "new_payment_status" "text", "updated" boolean)
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
    v_booking_total NUMERIC;
    v_total_paid NUMERIC;
    v_current_payment_status TEXT;
    v_new_payment_status TEXT;
    v_updated BOOLEAN := FALSE;
BEGIN
    -- Get booking total amount and current payment status
    -- FIX: Gebruik alias 'b'
    SELECT 
        b.total_amount,
        b.payment_status
    INTO 
        v_booking_total,
        v_current_payment_status
    FROM public.bookings b
    WHERE b.id = p_booking_id;
    
    -- Rest van de logica blijft identiek...
    IF v_booking_total IS NULL THEN
        RAISE EXCEPTION 'Booking % not found', p_booking_id;
    END IF;
    
    SELECT COALESCE(SUM(bp.amount), 0)
    INTO v_total_paid
    FROM public.booking_payments bp
    WHERE bp.booking_id = p_booking_id
    AND (bp.stripe_status = 'paid' OR bp.stripe_status = 'succeeded')
    AND bp.payment_type != 'refund'
    AND bp.amount > 0;
    
    IF v_total_paid >= v_booking_total THEN
        v_new_payment_status := 'paid';
    ELSIF v_total_paid > 0 THEN
        v_new_payment_status := 'deposit_paid';
    ELSE
        v_new_payment_status := 'unpaid';
    END IF;
    
    IF v_current_payment_status != v_new_payment_status THEN
        PERFORM public.validate_booking_status_transition(
            (SELECT booking_status FROM public.bookings WHERE id = p_booking_id),
            (SELECT booking_status FROM public.bookings WHERE id = p_booking_id),
            v_current_payment_status,
            v_new_payment_status
        );
        
        UPDATE public.bookings
        SET payment_status = v_new_payment_status, updated_at = now()
        WHERE id = p_booking_id;
        
        v_updated := TRUE;
    END IF;
    
    RETURN QUERY
    SELECT
        p_booking_id,
        v_booking_total,
        v_total_paid,
        v_current_payment_status,
        v_new_payment_status,
        v_updated;
END;
$$;


ALTER FUNCTION "public"."rpc_check_and_update_booking_payment_status"("p_booking_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."rpc_check_and_update_booking_payment_status"("p_booking_id" "uuid") IS 'Checks if a booking is fully paid by summing all successful payments and updates the payment_status accordingly. Returns booking_id, total_amount, total_paid, old_payment_status, new_payment_status, and whether an update occurred.';



CREATE OR REPLACE FUNCTION "public"."rpc_complete_booking_with_pilgrims"("p_token" "text", "p_pilgrims_data" "jsonb", "p_expected_version" integer DEFAULT NULL::integer) RETURNS TABLE("booking_id" "uuid", "booking_number" "text", "version" integer, "pilgrims_processed" integer)
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
    v_booking_id UUID;
    v_token_used_at TIMESTAMPTZ;
    v_token_expires_at TIMESTAMPTZ;
    v_current_version INTEGER;
    v_main_pilgrim_id UUID;
    v_pilgrim_id UUID;
    v_pilgrim JSONB;
    v_booking_number TEXT;
    v_trip_id UUID;
    v_organisation_id UUID;
    v_booking_number_for_trip TEXT;
    v_pilgrims_processed INTEGER := 0;
    v_booking_pilgrim_id UUID;
    v_booking_pilgrim_type TEXT;
    v_booking_pilgrim_preferred_roomtype TEXT;
    v_booking_pilgrim_existing_pilgrim_id UUID;
    
    -- Variabelen voor data
    v_first_name TEXT;
    v_last_name TEXT;
    v_email TEXT;
    v_paspoortnummer TEXT;
    v_birthdate DATE;
    v_auth_user_id UUID;
    v_medisch TEXT;
    v_rolstoel BOOLEAN;
    v_medical_conditions_json JSONB;
    
    -- NIEUW: Variabele voor de input keuze
    v_input_preferred_roomtype TEXT;
BEGIN
    -- Stap 1: Token validatie & Locking
    SELECT 
        bct.booking_id, bct.used_at, bct.expires_at, b.booking_number, b.trip_id, b.organisation_id, b.version
    INTO 
        v_booking_id, v_token_used_at, v_token_expires_at, v_booking_number, v_trip_id, v_organisation_id, v_current_version
    FROM public.booking_completion_tokens bct
    INNER JOIN public.bookings b ON b.id = bct.booking_id
    WHERE bct.token = p_token
    FOR UPDATE OF bct, b;
    
    IF v_booking_id IS NULL THEN RAISE EXCEPTION 'Token not found or invalid'; END IF;
    IF v_token_used_at IS NOT NULL THEN RAISE EXCEPTION 'Token has already been used'; END IF;
    IF v_token_expires_at < now() THEN RAISE EXCEPTION 'Token has expired'; END IF;
    
    -- Optimistic locking check
    IF p_expected_version IS NOT NULL AND v_current_version != p_expected_version THEN
        RAISE EXCEPTION 'Version mismatch: expected %, got %', p_expected_version, v_current_version;
    END IF;
    
    -- Stap 2: Validatie Aantal Pelgrims
    DECLARE
        v_actual_records_count INTEGER;
        v_provided_pilgrims_count INTEGER;
    BEGIN
        SELECT COUNT(*)::INTEGER INTO v_actual_records_count FROM public.booking_pilgrims bp WHERE bp.booking_id = v_booking_id;
        v_provided_pilgrims_count := jsonb_array_length(p_pilgrims_data);
        IF v_provided_pilgrims_count != v_actual_records_count THEN
            RAISE EXCEPTION 'Number of provided pilgrims (%) does not match the booking records (%).', 
                v_provided_pilgrims_count, v_actual_records_count;
        END IF;
    END;
    
    v_booking_number_for_trip := v_booking_number;
    
    -- Stap 3: Process Loop
    FOR v_pilgrim IN SELECT * FROM jsonb_array_elements(p_pilgrims_data) LOOP
        v_booking_pilgrim_id := (v_pilgrim->>'booking_pilgrim_id')::UUID;
        
        -- Ophalen info (inclusief fallback roomtype uit DB)
        SELECT bp.type, bp.preferred_roomtype, bp.pilgrim_id
        INTO v_booking_pilgrim_type, v_booking_pilgrim_preferred_roomtype, v_booking_pilgrim_existing_pilgrim_id
        FROM public.booking_pilgrims bp
        WHERE bp.id = v_booking_pilgrim_id AND bp.booking_id = v_booking_id;
        
        IF v_booking_pilgrim_type IS NULL THEN RAISE EXCEPTION 'Booking pilgrim not found: %', v_booking_pilgrim_id; END IF;

        -- ============================================================
        -- DE FIX: Room Type Logica (Prioriteer Input > Database)
        -- ============================================================
        -- We pakken 'preferred_roomtype' of (voor legacy) 'assignedRoom' of database waarde
        v_input_preferred_roomtype := COALESCE(
            NULLIF(TRIM(v_pilgrim->>'preferred_roomtype'), ''),
            NULLIF(TRIM(v_pilgrim->>'assignedRoom'), '')
        );
        
        IF v_input_preferred_roomtype IS NOT NULL THEN
            -- Gebruiker heeft een keuze gemaakt, overschrijf de DB waarde
            v_booking_pilgrim_preferred_roomtype := v_input_preferred_roomtype;
        END IF;
        -- ============================================================
        
        -- Data extractie & Cleaning
        v_first_name := NULLIF(TRIM(v_pilgrim->>'first_name'), '');
        v_last_name := NULLIF(TRIM(v_pilgrim->>'last_name'), '');
        v_email := NULLIF(TRIM(v_pilgrim->>'email'), '');
        v_paspoortnummer := NULLIF(TRIM(v_pilgrim->>'paspoortnummer'), '');
        v_auth_user_id := NULLIF((v_pilgrim->>'auth_user_id')::TEXT, '')::UUID;
        
        v_medical_conditions_json := v_pilgrim->'medical_conditions';
        IF v_medical_conditions_json IS NULL OR jsonb_array_length(v_medical_conditions_json) = 0 THEN
            v_medisch := NULL;
        ELSE
            v_medisch := v_medical_conditions_json::TEXT;
        END IF;
        v_rolstoel := COALESCE((v_pilgrim->>'wheelchair_usage')::BOOLEAN, false);
        
        v_birthdate := NULLIF(v_pilgrim->>'birthdate', '')::DATE;
        IF v_birthdate IS NULL AND v_pilgrim->>'birthdate' IS NOT NULL AND v_pilgrim->>'birthdate' != 'null' THEN
            BEGIN v_birthdate := (v_pilgrim->>'birthdate')::DATE; EXCEPTION WHEN OTHERS THEN v_birthdate := NULL; END;
        END IF;
        
        v_pilgrim_id := NULL;

        -- Identificatie
        IF v_booking_pilgrim_existing_pilgrim_id IS NOT NULL THEN
            v_pilgrim_id := v_booking_pilgrim_existing_pilgrim_id;
        ELSIF v_email IS NOT NULL THEN
            SELECT id INTO v_pilgrim_id FROM public.pilgrims WHERE organisatie_id = v_organisation_id AND lower(email) = lower(v_email) LIMIT 1;
        ELSIF v_paspoortnummer IS NOT NULL THEN
             SELECT id INTO v_pilgrim_id FROM public.pilgrims WHERE organisatie_id = v_organisation_id AND lower(paspoortnummer) = lower(v_paspoortnummer) LIMIT 1;
        ELSIF v_first_name IS NOT NULL AND v_last_name IS NOT NULL AND v_birthdate IS NOT NULL THEN
             SELECT id INTO v_pilgrim_id FROM public.pilgrims WHERE organisatie_id = v_organisation_id AND lower(voornaam) = lower(v_first_name) AND lower(achternaam) = lower(v_last_name) AND geboortedatum = v_birthdate LIMIT 1;
        END IF;
        
        -- Update/Insert Pilgrim
        IF v_pilgrim_id IS NOT NULL THEN
            UPDATE public.pilgrims SET
                organisatie_id = v_organisation_id, voornaam = v_first_name, achternaam = v_last_name, geslacht = NULLIF(TRIM(v_pilgrim->>'gender'), ''),
                geboortedatum = v_birthdate, nationaliteit = NULLIF(TRIM(v_pilgrim->>'nationaliteit'), ''), email = v_email,
                mobiel = NULLIF(TRIM(v_pilgrim->>'phone'), ''), adres = NULLIF(TRIM(v_pilgrim->>'address'), ''), postcode = NULLIF(TRIM(v_pilgrim->>'postal_code'), ''),
                woonplaats = NULLIF(TRIM(v_pilgrim->>'city'), ''), paspoortnummer = v_paspoortnummer, paspoort_vervaldatum = NULLIF(v_pilgrim->>'paspoort_vervaldatum', '')::DATE,
                medische_aandoeningen = v_medisch, rolstoel = v_rolstoel, auth_user_id = v_auth_user_id,
                noodcontact_naam = NULLIF(TRIM(v_pilgrim->>'noodcontact_naam'), ''), noodcontact_mobiel = NULLIF(TRIM(v_pilgrim->>'noodcontact_mobiel'), ''),
                noodcontact_relatie = NULLIF(TRIM(v_pilgrim->>'noodcontact_relatie'), ''), voorkeursmethode_contact = NULLIF(TRIM(v_pilgrim->>'voorkeursmethode_contact'), ''),
                updated_at = now()
            WHERE id = v_pilgrim_id;
        ELSE
            INSERT INTO public.pilgrims (
                organisatie_id, voornaam, achternaam, geslacht, geboortedatum, nationaliteit, email, mobiel,
                adres, postcode, woonplaats, voorkeurstaal, paspoortnummer, paspoort_vervaldatum, visum_status,
                medische_aandoeningen, rolstoel, auth_user_id, noodcontact_naam, noodcontact_mobiel, noodcontact_relatie, voorkeursmethode_contact
            ) VALUES (
                v_organisation_id, v_first_name, v_last_name, NULLIF(TRIM(v_pilgrim->>'gender'), ''), v_birthdate, NULLIF(TRIM(v_pilgrim->>'nationaliteit'), ''),
                v_email, NULLIF(TRIM(v_pilgrim->>'phone'), ''), NULLIF(TRIM(v_pilgrim->>'address'), ''), NULLIF(TRIM(v_pilgrim->>'postal_code'), ''), NULLIF(TRIM(v_pilgrim->>'city'), ''), 'Nederlands',
                v_paspoortnummer, NULLIF(v_pilgrim->>'paspoort_vervaldatum', '')::DATE, NULLIF(TRIM(v_pilgrim->>'visum_status'), ''), v_medisch, v_rolstoel, v_auth_user_id,
                NULLIF(TRIM(v_pilgrim->>'noodcontact_naam'), ''), NULLIF(TRIM(v_pilgrim->>'noodcontact_mobiel'), ''), NULLIF(TRIM(v_pilgrim->>'noodcontact_relatie'), ''), NULLIF(TRIM(v_pilgrim->>'voorkeursmethode_contact'), '')
            ) ON CONFLICT (organisatie_id, lower(email)) WHERE email IS NOT NULL DO UPDATE SET voornaam = EXCLUDED.voornaam, achternaam = EXCLUDED.achternaam, updated_at = now() RETURNING id INTO v_pilgrim_id;
            
            IF v_pilgrim_id IS NULL AND v_first_name IS NOT NULL THEN
                 SELECT id INTO v_pilgrim_id FROM public.pilgrims WHERE organisatie_id = v_organisation_id AND lower(voornaam) = lower(v_first_name) AND lower(achternaam) = lower(v_last_name) AND geboortedatum = v_birthdate;
            END IF;
        END IF;
        
        IF v_booking_pilgrim_type = 'main' THEN v_main_pilgrim_id := v_pilgrim_id; END IF;
        
        -- Update BOOKING_PILGRIMS
        -- CRUCIAAL: We updaten nu expliciet preferred_roomtype!
        UPDATE public.booking_pilgrims SET 
            pilgrim_id = v_pilgrim_id, first_name = v_first_name, last_name = v_last_name, birthdate = v_birthdate,
            gender = NULLIF(TRIM(v_pilgrim->>'gender'), ''),
            preferred_roomtype = v_booking_pilgrim_preferred_roomtype
        WHERE id = v_booking_pilgrim_id;
        
        -- Insert/Update TRIP_PILGRIMS
        INSERT INTO public.trip_pilgrims (
            trip_id, pilgrim_id, booking_number, co_bookers_together, room_type_booked
        ) VALUES (
            v_trip_id, v_pilgrim_id, v_booking_number_for_trip, true, v_booking_pilgrim_preferred_roomtype
        ) ON CONFLICT (trip_id, pilgrim_id) DO UPDATE SET
            booking_number = EXCLUDED.booking_number, co_bookers_together = EXCLUDED.co_bookers_together, room_type_booked = EXCLUDED.room_type_booked;
        
        v_pilgrims_processed := v_pilgrims_processed + 1;
    END LOOP;
    
    IF v_main_pilgrim_id IS NOT NULL THEN
        UPDATE public.bookings SET main_pilgrim_id = v_main_pilgrim_id, version = bookings.version + 1, updated_at = now() WHERE id = v_booking_id;
    ELSE
        UPDATE public.bookings SET version = bookings.version + 1, updated_at = now() WHERE id = v_booking_id;
    END IF;
    
    UPDATE public.booking_completion_tokens SET used_at = now(), updated_at = now() WHERE token = p_token AND used_at IS NULL;
    
    RETURN QUERY SELECT v_booking_id, v_booking_number, v_current_version + 1, v_pilgrims_processed;
EXCEPTION WHEN OTHERS THEN RAISE; END;
$$;


ALTER FUNCTION "public"."rpc_complete_booking_with_pilgrims"("p_token" "text", "p_pilgrims_data" "jsonb", "p_expected_version" integer) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."rpc_complete_booking_with_pilgrims"("p_token" "text", "p_pilgrims_data" "jsonb", "p_expected_version" integer) IS 'Completes booking by processing all pilgrims in a single atomic transaction. Creates/updates pilgrims, links to booking_pilgrims and trip_pilgrims, updates booking, and marks token as used. Includes token validation and optimistic locking. Supports NULL emails (no dummy addresses), medical conditions, wheelchair usage, and auth_user_id mapping. Fixed ambiguous booking_id column references by adding explicit table prefixes.';



CREATE OR REPLACE FUNCTION "public"."rpc_consume_booking_completion_token"("p_token" "text") RETURNS TABLE("id" "uuid", "booking_id" "uuid", "token" "text", "expires_at" timestamp with time zone, "used_at" timestamp with time zone, "created_at" timestamp with time zone, "updated_at" timestamp with time zone)
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
    v_row RECORD;
BEGIN
    -- Validate input
    IF p_token IS NULL OR length(trim(p_token)) = 0 THEN
        RAISE EXCEPTION 'TOKEN_REQUIRED';
    END IF;

    -- Lock token row to prevent concurrent access
    SELECT *
    INTO v_row
    FROM public.booking_completion_tokens
    WHERE token = p_token
    FOR UPDATE; -- Lock row to prevent race conditions

    -- Check if token exists
    IF NOT FOUND THEN
        RAISE EXCEPTION 'TOKEN_NOT_FOUND';
    END IF;

    -- Check if token already used
    IF v_row.used_at IS NOT NULL THEN
        RAISE EXCEPTION 'TOKEN_ALREADY_USED';
    END IF;

    -- Check if token expired
    IF v_row.expires_at <= now() THEN
        RAISE EXCEPTION 'TOKEN_EXPIRED';
    END IF;

    -- Mark token as used
    UPDATE public.booking_completion_tokens
    SET 
        used_at = now(),
        updated_at = now()
    WHERE id = v_row.id
    RETURNING * INTO v_row;

    -- Return the updated row
    RETURN QUERY
    SELECT 
        v_row.id,
        v_row.booking_id,
        v_row.token,
        v_row.expires_at,
        v_row.used_at,
        v_row.created_at,
        v_row.updated_at;
END;
$$;


ALTER FUNCTION "public"."rpc_consume_booking_completion_token"("p_token" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."rpc_consume_booking_completion_token"("p_token" "text") IS 'Validates and consumes a booking completion token atomically with row-level locking. Prevents race conditions and duplicate token usage.';



CREATE OR REPLACE FUNCTION "public"."rpc_create_booking_with_pilgrims"("p_organisation_id" "uuid", "p_trip_id" "uuid", "p_trip_reiscode" "text", "p_main_booker" "jsonb", "p_room_selection" "jsonb", "p_pilgrims_count" integer, "p_travelers" "jsonb", "p_payment_method" "text", "p_payment_provider" "text", "p_calculated_amounts" "jsonb", "p_extras_selection" "jsonb" DEFAULT NULL::"jsonb") RETURNS TABLE("booking_id" "uuid", "booking_number" "text", "created_at" timestamp with time zone, "payment_status" "text", "booking_status" "text", "version" integer, "rooms_amount" numeric, "extras_amount" numeric, "total_amount" numeric, "deposit_amount" numeric)
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
    v_booking_id UUID;
    v_booking_number TEXT;
    v_increment INTEGER;
    v_org_slug TEXT;
    v_main_booker_room_type TEXT;
    v_pilgrims_to_create JSONB[];
    v_room_item JSONB;
    v_persons_for_room INTEGER;
    v_is_first_room BOOLEAN := true;
    v_i INTEGER;
    v_calculated_pilgrims_count INTEGER;
    v_total_amount NUMERIC;
    v_rooms_amount NUMERIC;
    v_extras_amount NUMERIC;
    v_deposit_amount NUMERIC;
    v_created_at TIMESTAMPTZ;
    
    -- Variabele voor de dynamische status
    v_booking_status TEXT;
    
    -- Variabelen voor de dynamische verdeling (originele logica)
    v_travelers_key TEXT;
    v_travelers_value INTEGER;
    v_current_person_type TEXT;
    v_temp_travelers JSONB := p_travelers;
    v_found_main_type BOOLEAN := false;
BEGIN
    -- Stap 1: Organisatie & Booking Nummer
    SELECT slug INTO v_org_slug FROM public.organisaties WHERE id = p_organisation_id;
    SELECT public.increment_booking_number(p_organisation_id) INTO v_increment;
    v_booking_number := v_org_slug || '-' || to_char(now(), 'YYYY') || v_increment::TEXT;
    
    -- Stap 1.5: Validatie
    SELECT COALESCE(SUM((value->>'quantity')::INTEGER), 0) INTO v_calculated_pilgrims_count
    FROM jsonb_array_elements(p_room_selection);
    
    IF v_calculated_pilgrims_count != p_pilgrims_count THEN
        RAISE EXCEPTION 'PILGRIMS_COUNT_MISMATCH: Calculated: %, provided: %', v_calculated_pilgrims_count, p_pilgrims_count;
    END IF;

    -- =================================================================
    -- LOGICA: Zoek specifiek naar 'Volwassene' voor de Hoofdboeker
    -- =================================================================
    v_current_person_type := NULL;

    FOR v_travelers_key, v_travelers_value IN SELECT * FROM jsonb_each(v_temp_travelers) LOOP
        IF lower(v_travelers_key) LIKE '%volwassen%' AND (v_travelers_value)::INTEGER > 0 THEN
            v_current_person_type := v_travelers_key;
            v_temp_travelers := jsonb_set(v_temp_travelers, ARRAY[v_travelers_key], ((v_travelers_value)::INTEGER - 1)::TEXT::JSONB);
            v_found_main_type := true;
            EXIT; 
        END IF;
    END LOOP;

    IF NOT v_found_main_type THEN
        FOR v_travelers_key, v_travelers_value IN SELECT * FROM jsonb_each(v_temp_travelers) LOOP
            IF lower(v_travelers_key) NOT LIKE '%baby%' AND (v_travelers_value)::INTEGER > 0 THEN
                v_current_person_type := v_travelers_key;
                v_temp_travelers := jsonb_set(v_temp_travelers, ARRAY[v_travelers_key], ((v_travelers_value)::INTEGER - 1)::TEXT::JSONB);
                v_found_main_type := true;
                EXIT; 
            END IF;
        END LOOP;
    END IF;

    -- =================================================================

    -- Stap 4: Insert Booking Data Voorbereiden
    v_total_amount := (p_calculated_amounts->>'total_amount')::NUMERIC;
    v_rooms_amount := (p_calculated_amounts->>'rooms_amount')::NUMERIC;
    v_extras_amount := COALESCE((p_calculated_amounts->>'extras_amount')::NUMERIC, 0);
    
    -- FIX: Deposit Amount Logic
    IF p_payment_method = 'full' THEN
        v_deposit_amount := NULL;
    ELSE
        v_deposit_amount := NULLIF(p_calculated_amounts->>'deposit_amount', 'null')::NUMERIC;
    END IF;
    
    -- FIX: Status Logic
    IF p_payment_provider = 'cash' OR p_payment_provider = 'contant' THEN
        v_booking_status := 'confirmed';
    ELSE
        v_booking_status := 'pending';
    END IF;
    
    -- De INSERT
    INSERT INTO public.bookings (
        booking_number, organisation_id, trip_id, main_pilgrim_id, pilgrims_count,
        total_amount, rooms_amount, extras_amount, deposit_amount,
        room_selection, extras_selection, payment_method, payment_provider,
        travelers_selection, 
        booking_status, payment_status, version
    ) VALUES (
        v_booking_number, p_organisation_id, p_trip_id, NULL, v_calculated_pilgrims_count,
        v_total_amount, v_rooms_amount, v_extras_amount, v_deposit_amount,
        p_room_selection, p_extras_selection, p_payment_method, p_payment_provider,
        p_travelers, 
        v_booking_status, 'unpaid', 1
    ) 
    RETURNING id INTO v_booking_id;

    SELECT b.created_at INTO v_created_at FROM public.bookings b WHERE b.id = v_booking_id;
    
    -- Validatie aanroepen
    PERFORM public.validate_booking_status_transition(NULL::TEXT, v_booking_status, NULL::TEXT, 'unpaid');
    
    -- =================================================================
    -- Stap 5: Booking Pilgrims Aanmaken
    -- =================================================================
    v_main_booker_room_type := NULL;
    IF jsonb_array_length(p_room_selection) > 0 THEN
        v_main_booker_room_type := p_room_selection->0->>'room_type_label';
    END IF;
    
    v_pilgrims_to_create := ARRAY[]::JSONB[];
    
    -- Main booker
    v_pilgrims_to_create := array_append(v_pilgrims_to_create, jsonb_build_object(
        'booking_id', v_booking_id,
        'type', 'main',
        'person_type_label', v_current_person_type, 
        'first_name', p_main_booker->>'first_name',
        'last_name', p_main_booker->>'last_name',
        'birthdate', NULLIF(p_main_booker->>'birthdate', 'null'),
        'gender', p_main_booker->>'gender',
        'email', p_main_booker->>'email',
        'phone', NULLIF(p_main_booker->>'phone', 'null'),
        'address', NULLIF(p_main_booker->>'address', 'null'),
        'postal_code', NULLIF(p_main_booker->>'postcode', 'null'),
        'city', NULLIF(p_main_booker->>'city', 'null'),
        'country', NULLIF(p_main_booker->>'country', 'null'),
        'preferred_roomtype', v_main_booker_room_type
    ));
    
    -- Mede-reizigers (BEDDEN VULLEN)
    v_is_first_room := true;
    FOR v_room_item IN SELECT * FROM jsonb_array_elements(p_room_selection) LOOP
        IF v_is_first_room THEN
            v_persons_for_room := (v_room_item->>'quantity')::INTEGER - 1;
            v_is_first_room := false;
        ELSE
            v_persons_for_room := (v_room_item->>'quantity')::INTEGER;
        END IF;
        
        FOR v_i IN 1..v_persons_for_room LOOP
            v_current_person_type := 'Onbekend'; 
            
             FOR v_travelers_key, v_travelers_value IN SELECT * FROM jsonb_each(v_temp_travelers) LOOP
                IF lower(v_travelers_key) LIKE '%volwassen%' AND (v_travelers_value)::INTEGER > 0 THEN
                    v_current_person_type := v_travelers_key;
                    v_temp_travelers := jsonb_set(v_temp_travelers, ARRAY[v_travelers_key], ((v_travelers_value)::INTEGER - 1)::TEXT::JSONB);
                    EXIT; 
                END IF;
            END LOOP;

            IF v_current_person_type = 'Onbekend' THEN
                FOR v_travelers_key, v_travelers_value IN SELECT * FROM jsonb_each(v_temp_travelers) LOOP
                    IF lower(v_travelers_key) NOT LIKE '%baby%' AND (v_travelers_value)::INTEGER > 0 THEN
                        v_current_person_type := v_travelers_key;
                        v_temp_travelers := jsonb_set(v_temp_travelers, ARRAY[v_travelers_key], ((v_travelers_value)::INTEGER - 1)::TEXT::JSONB);
                        EXIT; 
                    END IF;
                END LOOP;
            END IF;

            v_pilgrims_to_create := array_append(v_pilgrims_to_create, jsonb_build_object(
                'booking_id', v_booking_id,
                'type', 'additional',
                'person_type_label', v_current_person_type,
                'first_name', 'Mede-reiziger',
                'last_name', '(nog invullen)',
                'birthdate', NULL, 'gender', NULL, 'email', NULL, 'phone', NULL,
                'address', NULL, 'postal_code', NULL, 'city', NULL, 'country', NULL,
                'preferred_roomtype', v_room_item->>'room_type_label'
            ));
        END LOOP;
    END LOOP;

    -- Baby's (Rest)
    FOR v_travelers_key, v_travelers_value IN SELECT * FROM jsonb_each(v_temp_travelers) LOOP
        IF (v_travelers_value)::INTEGER > 0 THEN
            FOR v_i IN 1..(v_travelers_value)::INTEGER LOOP
                v_pilgrims_to_create := array_append(v_pilgrims_to_create, jsonb_build_object(
                    'booking_id', v_booking_id,
                    'type', 'additional',
                    'person_type_label', v_travelers_key, 
                    'first_name', 'Mede-reiziger', 
                    'last_name', '(nog invullen)',
                    'birthdate', NULL, 'gender', NULL, 'email', NULL, 'phone', NULL,
                    'address', NULL, 'postal_code', NULL, 'city', NULL, 'country', NULL,
                    'preferred_roomtype', NULL 
                ));
            END LOOP;
        END IF;
    END LOOP;
    
    -- Bulk Insert Pilgrims
    INSERT INTO public.booking_pilgrims (
        booking_id, type, person_type_label, first_name, last_name, birthdate, gender, email, phone, 
        address, postal_code, city, country, preferred_roomtype
    )
    SELECT
        (bp->>'booking_id')::UUID, (bp->>'type')::TEXT, 
        (bp->>'person_type_label')::TEXT,
        bp->>'first_name', bp->>'last_name',
        NULLIF(bp->>'birthdate', 'null')::DATE, NULLIF(bp->>'gender', 'null')::TEXT,
        NULLIF(bp->>'email', 'null')::TEXT, NULLIF(bp->>'phone', 'null')::TEXT,
        NULLIF(bp->>'address', 'null')::TEXT, NULLIF(bp->>'postal_code', 'null')::TEXT,
        NULLIF(bp->>'city', 'null')::TEXT, NULLIF(bp->>'country', 'null')::TEXT,
        NULLIF(bp->>'preferred_roomtype', 'null')::TEXT
    FROM unnest(v_pilgrims_to_create) AS bp;
    
    -- =================================================================
    -- STAP 7 (NIEUW): Auto-generate Invoice voor Cash bookings
    -- =================================================================
    -- Omdat cash bookings direct op 'confirmed' staan (zonder UPDATE),
    -- gaat de trigger niet af. We roepen de invoice generatie hier handmatig aan.
    IF v_booking_status = 'confirmed' THEN
        PERFORM public.rpc_create_invoice(
            p_booking_id := v_booking_id,
            p_type := 'invoice',
            p_total_amount := NULL, -- Pakt automatisch booking.total_amount
            p_correction_amount := 0,
            p_invoice_date := v_created_at
        );
    END IF;
    
    -- Return result
    RETURN QUERY
    SELECT v_booking_id, v_booking_number, v_created_at, 'unpaid'::TEXT, v_booking_status, 1::INTEGER,
           v_rooms_amount, v_extras_amount, v_total_amount, v_deposit_amount;
            
EXCEPTION WHEN OTHERS THEN
    RAISE;
END;
$$;


ALTER FUNCTION "public"."rpc_create_booking_with_pilgrims"("p_organisation_id" "uuid", "p_trip_id" "uuid", "p_trip_reiscode" "text", "p_main_booker" "jsonb", "p_room_selection" "jsonb", "p_pilgrims_count" integer, "p_travelers" "jsonb", "p_payment_method" "text", "p_payment_provider" "text", "p_calculated_amounts" "jsonb", "p_extras_selection" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."rpc_create_booking_with_pilgrims"("p_organisation_id" "uuid", "p_trip_id" "uuid", "p_trip_reiscode" "text", "p_main_booker" "jsonb", "p_room_selection" "jsonb", "p_pilgrims_count" integer, "p_travelers" "jsonb", "p_payment_method" "text", "p_payment_provider" "text", "p_calculated_amounts" "jsonb", "p_extras_selection" "jsonb" DEFAULT NULL::"jsonb", "p_discount_code_id" "uuid" DEFAULT NULL::"uuid", "p_discount_amount" numeric DEFAULT 0) RETURNS TABLE("booking_id" "uuid", "booking_number" "text", "created_at" timestamp with time zone, "payment_status" "text", "booking_status" "text", "version" integer, "rooms_amount" numeric, "extras_amount" numeric, "total_amount" numeric, "deposit_amount" numeric)
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
    v_booking_id UUID;
    v_booking_number TEXT;
    v_increment INTEGER;
    v_org_slug TEXT;
    v_main_booker_room_type TEXT;
    v_pilgrims_to_create JSONB[];
    v_room_item JSONB;
    v_persons_for_room INTEGER;
    v_is_first_room BOOLEAN := true;
    v_i INTEGER;
    v_calculated_pilgrims_count INTEGER;
    v_total_amount NUMERIC;
    v_gross_total NUMERIC; -- Nieuw: voor ratio berekening
    v_rooms_amount NUMERIC;
    v_extras_amount NUMERIC;
    v_deposit_amount NUMERIC;
    v_input_deposit NUMERIC; -- Nieuw: input bewaren
    v_created_at TIMESTAMPTZ;
    v_booking_status TEXT;
    v_travelers_key TEXT;
    v_travelers_value INTEGER;
    v_current_person_type TEXT;
    v_temp_travelers JSONB := p_travelers;
    v_found_main_type BOOLEAN := false;
    
    -- NIEUW: Variabele voor de lock
    v_discount_row public.discount_codes%ROWTYPE;
BEGIN
    -- =================================================================
    -- NIEUW: SLIMME LOCK LOGICA (CONDITIONAL LOCKING)
    -- =================================================================
    IF p_discount_code_id IS NOT NULL THEN
        -- Stap 1: Haal de rij eerst 'lightweight' op (zonder lock)
        SELECT * INTO v_discount_row
        FROM public.discount_codes
        WHERE id = p_discount_code_id;

        IF NOT FOUND THEN
             RAISE EXCEPTION 'DISCOUNT_NOT_FOUND';
        END IF;

        -- Stap 2: Check of we MOETEN locken.
        -- Alleen locken als er een harde limiet is (max_uses is niet null)
        IF v_discount_row.max_uses IS NOT NULL THEN
            
            -- HARDE LOCK: Herlaad de rij en blokkeer anderen
            -- Dit zorgt ervoor dat transacties netjes op elkaar wachten
            SELECT * INTO v_discount_row
            FROM public.discount_codes
            WHERE id = p_discount_code_id
            FOR UPDATE;
            
            -- Check de limiet nu we de lock hebben (waterdicht)
            IF v_discount_row.used_count >= v_discount_row.max_uses THEN
                 RAISE EXCEPTION 'DISCOUNT_LIMIT_REACHED'; 
            END IF;
            
        END IF;

        -- Stap 3: Algemene checks (Datum & Active)
        -- Deze checks doen we voor iedereen, gelockt of niet.
        IF v_discount_row.is_active IS FALSE THEN
             RAISE EXCEPTION 'DISCOUNT_INACTIVE';
        END IF;
        
        IF (v_discount_row.starts_at IS NOT NULL AND now() < v_discount_row.starts_at) OR 
           (v_discount_row.expires_at IS NOT NULL AND now() > v_discount_row.expires_at) THEN
             RAISE EXCEPTION 'DISCOUNT_EXPIRED';
        END IF;
    END IF;
    -- =================================================================

    -- Stap 1: Organisatie & Booking Nummer
    SELECT slug INTO v_org_slug FROM public.organisaties WHERE id = p_organisation_id;
    SELECT public.increment_booking_number(p_organisation_id) INTO v_increment;
    v_booking_number := v_org_slug || '-' || to_char(now(), 'YYYY') || v_increment::TEXT;
    
    -- Stap 1.5: Validatie
    SELECT COALESCE(SUM((value->>'quantity')::INTEGER), 0) INTO v_calculated_pilgrims_count
    FROM jsonb_array_elements(p_room_selection);
    
    IF v_calculated_pilgrims_count != p_pilgrims_count THEN
        RAISE EXCEPTION 'PILGRIMS_COUNT_MISMATCH: Calculated: %, provided: %', v_calculated_pilgrims_count, p_pilgrims_count;
    END IF;

    -- Hoofdboeker Type Logica (BEHOUDEN)
    v_current_person_type := NULL;
    FOR v_travelers_key, v_travelers_value IN SELECT * FROM jsonb_each(v_temp_travelers) LOOP
        IF lower(v_travelers_key) LIKE '%volwassen%' AND (v_travelers_value)::INTEGER > 0 THEN
            v_current_person_type := v_travelers_key;
            v_temp_travelers := jsonb_set(v_temp_travelers, ARRAY[v_travelers_key], ((v_travelers_value)::INTEGER - 1)::TEXT::JSONB);
            v_found_main_type := true;
            EXIT; 
        END IF;
    END LOOP;

    IF NOT v_found_main_type THEN
        FOR v_travelers_key, v_travelers_value IN SELECT * FROM jsonb_each(v_temp_travelers) LOOP
            IF lower(v_travelers_key) NOT LIKE '%baby%' AND (v_travelers_value)::INTEGER > 0 THEN
                v_current_person_type := v_travelers_key;
                v_temp_travelers := jsonb_set(v_temp_travelers, ARRAY[v_travelers_key], ((v_travelers_value)::INTEGER - 1)::TEXT::JSONB);
                v_found_main_type := true;
                EXIT; 
            END IF;
        END LOOP;
    END IF;

    -- =================================================================
    -- FIX: Bedragen & Deposit Logica (BEHOUDEN)
    -- =================================================================
    v_rooms_amount := (p_calculated_amounts->>'rooms_amount')::NUMERIC;
    v_extras_amount := COALESCE((p_calculated_amounts->>'extras_amount')::NUMERIC, 0);
    
    -- 1. Bereken bruto totaal (voor korting)
    v_gross_total := v_rooms_amount + v_extras_amount;

    -- 2. Bereken netto totaal (na korting)
    v_total_amount := v_gross_total - COALESCE(p_discount_amount, 0);

    -- 3. Deposit herschalen op basis van korting
    IF p_payment_method = 'full' THEN
        v_deposit_amount := NULL;
    ELSE
        v_input_deposit := NULLIF(p_calculated_amounts->>'deposit_amount', 'null')::NUMERIC;
        
        IF v_input_deposit IS NOT NULL AND v_gross_total > 0 THEN
            -- Ratio toepassen: (Nieuw Totaal / Oud Totaal) * Oude Deposit
            v_deposit_amount := ROUND(v_input_deposit * (v_total_amount / v_gross_total), 2);
        ELSE
            v_deposit_amount := v_input_deposit;
        END IF;
    END IF;
    -- =================================================================
    
    IF p_payment_provider = 'cash' OR p_payment_provider = 'contant' THEN
        v_booking_status := 'confirmed';
    ELSE
        v_booking_status := 'pending';
    END IF;
    
    -- INSERT Booking
    INSERT INTO public.bookings (
        booking_number, organisation_id, trip_id, main_pilgrim_id, pilgrims_count,
        total_amount, rooms_amount, extras_amount, deposit_amount,
        room_selection, extras_selection, payment_method, payment_provider,
        travelers_selection, 
        booking_status, payment_status, version,
        discount_code_id, discount_amount 
    ) VALUES (
        v_booking_number, p_organisation_id, p_trip_id, NULL, v_calculated_pilgrims_count,
        v_total_amount, v_rooms_amount, v_extras_amount, v_deposit_amount,
        p_room_selection, p_extras_selection, p_payment_method, p_payment_provider,
        p_travelers, 
        v_booking_status, 'unpaid', 1,
        p_discount_code_id, p_discount_amount
    ) 
    RETURNING id INTO v_booking_id;

    -- Update Discount Statistics (Dit laten we over aan de TRIGGER)

    SELECT b.created_at INTO v_created_at FROM public.bookings b WHERE b.id = v_booking_id;
    
    PERFORM public.validate_booking_status_transition(NULL::TEXT, v_booking_status, NULL::TEXT, 'unpaid');
    
    -- Pelgrims aanmaken (BEHOUDEN)
    v_main_booker_room_type := NULL;
    IF jsonb_array_length(p_room_selection) > 0 THEN
        v_main_booker_room_type := p_room_selection->0->>'room_type_label';
    END IF;
    
    v_pilgrims_to_create := ARRAY[]::JSONB[];
    
    v_pilgrims_to_create := array_append(v_pilgrims_to_create, jsonb_build_object(
        'booking_id', v_booking_id,
        'type', 'main',
        'person_type_label', v_current_person_type, 
        'first_name', p_main_booker->>'first_name',
        'last_name', p_main_booker->>'last_name',
        'birthdate', NULLIF(p_main_booker->>'birthdate', 'null'),
        'gender', p_main_booker->>'gender',
        'email', p_main_booker->>'email',
        'phone', NULLIF(p_main_booker->>'phone', 'null'),
        'address', NULLIF(p_main_booker->>'address', 'null'),
        'postal_code', NULLIF(p_main_booker->>'postcode', 'null'),
        'city', NULLIF(p_main_booker->>'city', 'null'),
        'country', NULLIF(p_main_booker->>'country', 'null'),
        'preferred_roomtype', v_main_booker_room_type
    ));
    
    v_is_first_room := true;
    FOR v_room_item IN SELECT * FROM jsonb_array_elements(p_room_selection) LOOP
        IF v_is_first_room THEN
            v_persons_for_room := (v_room_item->>'quantity')::INTEGER - 1;
            v_is_first_room := false;
        ELSE
            v_persons_for_room := (v_room_item->>'quantity')::INTEGER;
        END IF;
        
        FOR v_i IN 1..v_persons_for_room LOOP
            v_current_person_type := 'Onbekend'; 
             FOR v_travelers_key, v_travelers_value IN SELECT * FROM jsonb_each(v_temp_travelers) LOOP
                IF lower(v_travelers_key) LIKE '%volwassen%' AND (v_travelers_value)::INTEGER > 0 THEN
                    v_current_person_type := v_travelers_key;
                    v_temp_travelers := jsonb_set(v_temp_travelers, ARRAY[v_travelers_key], ((v_travelers_value)::INTEGER - 1)::TEXT::JSONB);
                    EXIT; 
                END IF;
            END LOOP;

            IF v_current_person_type = 'Onbekend' THEN
                FOR v_travelers_key, v_travelers_value IN SELECT * FROM jsonb_each(v_temp_travelers) LOOP
                    IF lower(v_travelers_key) NOT LIKE '%baby%' AND (v_travelers_value)::INTEGER > 0 THEN
                        v_current_person_type := v_travelers_key;
                        v_temp_travelers := jsonb_set(v_temp_travelers, ARRAY[v_travelers_key], ((v_travelers_value)::INTEGER - 1)::TEXT::JSONB);
                        EXIT; 
                    END IF;
                END LOOP;
            END IF;

            v_pilgrims_to_create := array_append(v_pilgrims_to_create, jsonb_build_object(
                'booking_id', v_booking_id,
                'type', 'additional',
                'person_type_label', v_current_person_type,
                'first_name', 'Mede-reiziger',
                'last_name', '(nog invullen)',
                'birthdate', NULL, 'gender', NULL, 'email', NULL, 'phone', NULL,
                'address', NULL, 'postal_code', NULL, 'city', NULL, 'country', NULL,
                'preferred_roomtype', v_room_item->>'room_type_label'
            ));
        END LOOP;
    END LOOP;

    FOR v_travelers_key, v_travelers_value IN SELECT * FROM jsonb_each(v_temp_travelers) LOOP
        IF (v_travelers_value)::INTEGER > 0 THEN
            FOR v_i IN 1..(v_travelers_value)::INTEGER LOOP
                v_pilgrims_to_create := array_append(v_pilgrims_to_create, jsonb_build_object(
                    'booking_id', v_booking_id,
                    'type', 'additional',
                    'person_type_label', v_travelers_key, 
                    'first_name', 'Mede-reiziger', 
                    'last_name', '(nog invullen)',
                    'birthdate', NULL, 'gender', NULL, 'email', NULL, 'phone', NULL,
                    'address', NULL, 'postal_code', NULL, 'city', NULL, 'country', NULL,
                    'preferred_roomtype', NULL 
                ));
            END LOOP;
        END IF;
    END LOOP;
    
    INSERT INTO public.booking_pilgrims (
        booking_id, type, person_type_label, first_name, last_name, birthdate, gender, email, phone, 
        address, postal_code, city, country, preferred_roomtype
    )
    SELECT
        (bp->>'booking_id')::UUID, (bp->>'type')::TEXT, 
        (bp->>'person_type_label')::TEXT,
        bp->>'first_name', bp->>'last_name',
        NULLIF(bp->>'birthdate', 'null')::DATE, NULLIF(bp->>'gender', 'null')::TEXT,
        NULLIF(bp->>'email', 'null')::TEXT, NULLIF(bp->>'phone', 'null')::TEXT,
        NULLIF(bp->>'address', 'null')::TEXT, NULLIF(bp->>'postal_code', 'null')::TEXT,
        NULLIF(bp->>'city', 'null')::TEXT, NULLIF(bp->>'country', 'null')::TEXT,
        NULLIF(bp->>'preferred_roomtype', 'null')::TEXT
    FROM unnest(v_pilgrims_to_create) AS bp;
    
    IF v_booking_status = 'confirmed' THEN
        PERFORM public.rpc_create_invoice(
            p_booking_id := v_booking_id,
            p_type := 'invoice',
            p_total_amount := NULL, 
            p_correction_amount := 0,
            p_invoice_date := v_created_at
        );
    END IF;
    
    RETURN QUERY
    SELECT v_booking_id, v_booking_number, v_created_at, 'unpaid'::TEXT, v_booking_status, 1::INTEGER,
           v_rooms_amount, v_extras_amount, v_total_amount, v_deposit_amount;
            
EXCEPTION WHEN OTHERS THEN
    RAISE;
END;
$$;


ALTER FUNCTION "public"."rpc_create_booking_with_pilgrims"("p_organisation_id" "uuid", "p_trip_id" "uuid", "p_trip_reiscode" "text", "p_main_booker" "jsonb", "p_room_selection" "jsonb", "p_pilgrims_count" integer, "p_travelers" "jsonb", "p_payment_method" "text", "p_payment_provider" "text", "p_calculated_amounts" "jsonb", "p_extras_selection" "jsonb", "p_discount_code_id" "uuid", "p_discount_amount" numeric) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."rpc_create_invoice"("p_booking_id" "uuid", "p_type" "text" DEFAULT 'invoice'::"text", "p_total_amount" numeric DEFAULT NULL::numeric, "p_correction_amount" numeric DEFAULT 0, "p_invoice_date" timestamp with time zone DEFAULT NULL::timestamp with time zone) RETURNS TABLE("id" "uuid", "booking_id" "uuid", "invoice_number" "text", "type" "text", "total_amount" numeric, "correction_amount" numeric, "invoice_date" timestamp with time zone, "created_at" timestamp with time zone, "updated_at" timestamp with time zone)
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
    v_organisation_id UUID;
    v_booking_number TEXT;
    v_booking_total_amount NUMERIC;
    v_invoice_number TEXT;
    v_final_invoice_date TIMESTAMPTZ;
    v_final_total_amount NUMERIC;
    v_new_invoice_id UUID;
BEGIN
    -- Step 1: Get organisation_id and booking_number from booking
    -- FIX: Gebruik alias 'b' om ambiguïteit te voorkomen met output parameters
    SELECT 
        b.organisation_id,
        b.booking_number,
        b.total_amount
    INTO 
        v_organisation_id,
        v_booking_number,
        v_booking_total_amount
    FROM bookings b
    WHERE b.id = p_booking_id;
    
    -- Validate booking exists
    IF v_organisation_id IS NULL THEN
        RAISE EXCEPTION 'Booking % not found', p_booking_id;
    END IF;
    
    -- Step 2: Determine invoice_date
    IF p_invoice_date IS NOT NULL THEN
        v_final_invoice_date := p_invoice_date;
    ELSE
        v_final_invoice_date := now();
    END IF;
    
    -- Step 3: Generate invoice number
    v_invoice_number := rpc_generate_invoice_number(v_organisation_id, v_final_invoice_date);
    
    -- Step 4: Determine total_amount
    IF p_total_amount IS NOT NULL THEN
        v_final_total_amount := p_total_amount;
    ELSIF p_type = 'invoice' THEN
        v_final_total_amount := COALESCE(v_booking_total_amount, 0);
    ELSE
        v_final_total_amount := 0;
    END IF;
    
    -- Step 5: Insert invoice record
    INSERT INTO invoices (
        booking_id,
        invoice_number,
        type,
        total_amount,
        correction_amount,
        invoice_date,
        created_at,
        updated_at
    ) VALUES (
        p_booking_id,
        v_invoice_number,
        p_type,
        v_final_total_amount,
        p_correction_amount,
        v_final_invoice_date,
        now(),
        now()
    )
    RETURNING invoices.id INTO v_new_invoice_id;
    
    -- Step 6: Return the new invoice object
    -- FIX: Gebruik alias 'i'
    RETURN QUERY
    SELECT 
        i.id,
        i.booking_id,
        i.invoice_number,
        i.type,
        i.total_amount,
        i.correction_amount,
        i.invoice_date,
        i.created_at,
        i.updated_at
    FROM invoices i
    WHERE i.id = v_new_invoice_id;
END;
$$;


ALTER FUNCTION "public"."rpc_create_invoice"("p_booking_id" "uuid", "p_type" "text", "p_total_amount" numeric, "p_correction_amount" numeric, "p_invoice_date" timestamp with time zone) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."rpc_create_invoice"("p_booking_id" "uuid", "p_type" "text", "p_total_amount" numeric, "p_correction_amount" numeric, "p_invoice_date" timestamp with time zone) IS 'Creates a new invoice or credit note for a booking with a fiscal-compliant invoice number.
Automatically generates invoice number using rpc_generate_invoice_number.
If total_amount is not provided, uses booking total_amount for invoices (defaults to 0 for credit notes).
Invoice date defaults to NOW() if not provided.';



CREATE OR REPLACE FUNCTION "public"."rpc_create_organizer_payment"("p_booking_id" "uuid", "p_amount" numeric, "p_payment_type" "text", "p_payment_provider" "text", "p_stripe_status" "text", "p_description" "text" DEFAULT NULL::"text", "p_payment_link" "text" DEFAULT NULL::"text") RETURNS TABLE("payment_id" "uuid", "status" "text")
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
    v_payment_id UUID;
BEGIN
    -- Insert payment record
    INSERT INTO public.booking_payments (
        booking_id,
        amount,
        currency,
        payment_type,
        payment_provider,
        stripe_status,
        description,
        payment_link
    ) VALUES (
        p_booking_id,
        p_amount,
        'EUR',
        p_payment_type,
        p_payment_provider,
        p_stripe_status,
        p_description,
        p_payment_link
    ) RETURNING id INTO v_payment_id;

    -- Return payment ID and status
    RETURN QUERY
    SELECT
        v_payment_id AS payment_id,
        p_stripe_status AS status;
END;
$$;


ALTER FUNCTION "public"."rpc_create_organizer_payment"("p_booking_id" "uuid", "p_amount" numeric, "p_payment_type" "text", "p_payment_provider" "text", "p_stripe_status" "text", "p_description" "text", "p_payment_link" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."rpc_create_organizer_payment"("p_booking_id" "uuid", "p_amount" numeric, "p_payment_type" "text", "p_payment_provider" "text", "p_stripe_status" "text", "p_description" "text", "p_payment_link" "text") IS 'Creates a payment record for a booking. Used by organizers to manually register cash payments or create online payment links.';



CREATE OR REPLACE FUNCTION "public"."rpc_generate_booking_completion_token"("p_booking_id" "uuid") RETURNS TABLE("id" "uuid", "booking_id" "uuid", "token" "text", "expires_at" timestamp with time zone, "used_at" timestamp with time zone, "created_at" timestamp with time zone, "updated_at" timestamp with time zone)
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
    v_token TEXT;
    v_row RECORD;
    v_try_count INTEGER := 0;
    v_max_tries INTEGER := 5;
BEGIN
    -- Validate input
    IF p_booking_id IS NULL THEN
        RAISE EXCEPTION 'BOOKING_ID_REQUIRED';
    END IF;

    -- Check if booking exists (QUALIFIED COLUMN NAME FIX)
    PERFORM 1 FROM public.bookings b WHERE b.id = p_booking_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'BOOKING_NOT_FOUND: %', p_booking_id;
    END IF;

    -- Retry loop
    LOOP
        v_try_count := v_try_count + 1;
        IF v_try_count > v_max_tries THEN
            RAISE EXCEPTION 'TOKEN_GENERATION_FAILED';
        END IF;

        v_token := encode(gen_random_bytes(24), 'hex');

        BEGIN
            INSERT INTO public.booking_completion_tokens (
                booking_id,
                token,
                expires_at,
                used_at
            ) VALUES (
                p_booking_id,
                v_token,
                now() + INTERVAL '14 days',
                NULL
            )
            RETURNING * INTO v_row;

            RETURN QUERY SELECT 
                v_row.id,
                v_row.booking_id,
                v_row.token,
                v_row.expires_at,
                v_row.used_at,
                v_row.created_at,
                v_row.updated_at;

            EXIT;

        EXCEPTION WHEN unique_violation THEN
            CONTINUE;
        END;
    END LOOP;
END;
$$;


ALTER FUNCTION "public"."rpc_generate_booking_completion_token"("p_booking_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."rpc_generate_booking_completion_token"("p_booking_id" "uuid") IS 'Generates a cryptographically secure token for booking completion and stores it atomically. Uses retry logic to handle token collisions.';



CREATE OR REPLACE FUNCTION "public"."rpc_generate_invoice_number"("p_organisation_id" "uuid", "p_invoice_date" timestamp with time zone) RETURNS "text"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
    v_year INTEGER;
    v_current_sequence INTEGER;
    v_new_sequence INTEGER;
    v_invoice_number TEXT;
    v_random_start INTEGER;
BEGIN
    -- Step 1: Determine year from invoice date
    v_year := EXTRACT(YEAR FROM p_invoice_date)::INTEGER;
    
    -- Step 2: Try to find existing sequence record for this organization and year
    SELECT current_sequence
    INTO v_current_sequence
    FROM organization_invoice_sequences
    WHERE organization_id = p_organisation_id
    AND year = v_year
    FOR UPDATE; -- Lock row to prevent concurrent access
    
    -- Step 3: Handle two scenarios
    IF v_current_sequence IS NULL THEN
        -- Scenario A: First invoice of the year - generate random start number
        -- Random number between 1000 and 5000 (inclusive)
        -- random() returns 0.0 to 1.0, so we multiply by 4001 to get 0-4001 range
        -- Then add 1000 to get 1000-5001, but we use floor to ensure max 5000
        v_random_start := 1000 + floor(random() * 4001)::INTEGER;
        
        -- Insert new record with random start number
        INSERT INTO organization_invoice_sequences (
            organization_id,
            year,
            current_sequence,
            created_at,
            updated_at
        ) VALUES (
            p_organisation_id,
            v_year,
            v_random_start,
            now(),
            now()
        );
        
        v_new_sequence := v_random_start;
    ELSE
        -- Scenario B: Existing sequence - increment by 1
        v_new_sequence := v_current_sequence + 1;
        
        -- Update record with new sequence number
        UPDATE organization_invoice_sequences
        SET 
            current_sequence = v_new_sequence,
            updated_at = now()
        WHERE organization_id = p_organisation_id
        AND year = v_year;
    END IF;
    
    -- Step 4: Format and return invoice number (YYYY-XXXX)
    v_invoice_number := v_year::TEXT || '-' || lpad(v_new_sequence::TEXT, 4, '0');
    
    RETURN v_invoice_number;
END;
$$;


ALTER FUNCTION "public"."rpc_generate_invoice_number"("p_organisation_id" "uuid", "p_invoice_date" timestamp with time zone) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."rpc_generate_invoice_number"("p_organisation_id" "uuid", "p_invoice_date" timestamp with time zone) IS 'Generates a unique, sequential invoice number for an organization in YYYY-XXXX format. 
For the first invoice of the year, generates a random start number between 1000-5000.
Subsequent invoices increment sequentially. Uses row-level locking to prevent duplicates.';



CREATE OR REPLACE FUNCTION "public"."rpc_get_admin_stats"("p_start_date" timestamp with time zone, "p_end_date" timestamp with time zone) RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
    v_total_revenue NUMERIC;
    v_cancellation_fees NUMERIC;
    v_rooms_revenue NUMERIC;
    v_extras_revenue NUMERIC;
    v_total_bookings INTEGER;
    v_new_pilgrims INTEGER;
BEGIN
    -- Total revenue from confirmed bookings (SUM of total_amount)
    SELECT COALESCE(SUM(total_amount), 0)
    INTO v_total_revenue
    FROM public.bookings
    WHERE booking_status = 'confirmed'
      AND organisation_id IS NOT NULL
      AND created_at >= p_start_date
      AND created_at <= p_end_date;
    
    -- Add cancellation fees from credit notes
    -- These are stored as positive amounts in correction_amount
    -- Global scope: no organisation_id filter, but exclude orphan bookings
    SELECT COALESCE(SUM(i.correction_amount), 0)
    INTO v_cancellation_fees
    FROM public.invoices i
    INNER JOIN public.bookings b ON b.id = i.booking_id
    WHERE i.type = 'credit_note'
      AND i.correction_amount > 0
      AND i.created_at >= p_start_date
      AND i.created_at <= p_end_date
      AND b.organisation_id IS NOT NULL; -- Global admin filter (exclude orphans)
    
    -- Add cancellation fees to total revenue
    v_total_revenue := v_total_revenue + v_cancellation_fees;
    
    -- Rooms revenue (SUM of rooms_amount)
    SELECT COALESCE(SUM(rooms_amount), 0)
    INTO v_rooms_revenue
    FROM public.bookings
    WHERE booking_status = 'confirmed'
      AND organisation_id IS NOT NULL
      AND created_at >= p_start_date
      AND created_at <= p_end_date;
    
    -- Extras revenue (SUM of extras_amount)
    SELECT COALESCE(SUM(extras_amount), 0)
    INTO v_extras_revenue
    FROM public.bookings
    WHERE booking_status = 'confirmed'
      AND organisation_id IS NOT NULL
      AND created_at >= p_start_date
      AND created_at <= p_end_date;
    
    -- Total bookings (COUNT)
    SELECT COUNT(*)
    INTO v_total_bookings
    FROM public.bookings
    WHERE booking_status = 'confirmed'
      AND organisation_id IS NOT NULL
      AND created_at >= p_start_date
      AND created_at <= p_end_date;
    
    -- New pilgrims (SUM of pilgrims_count)
    SELECT COALESCE(SUM(pilgrims_count), 0)
    INTO v_new_pilgrims
    FROM public.bookings
    WHERE booking_status = 'confirmed'
      AND organisation_id IS NOT NULL
      AND created_at >= p_start_date
      AND created_at <= p_end_date;
    
    -- Return JSON object
    RETURN jsonb_build_object(
        'total_revenue', v_total_revenue,
        'rooms_revenue', v_rooms_revenue,
        'extras_revenue', v_extras_revenue,
        'total_bookings', v_total_bookings,
        'new_pilgrims', v_new_pilgrims
    );
END;
$$;


ALTER FUNCTION "public"."rpc_get_admin_stats"("p_start_date" timestamp with time zone, "p_end_date" timestamp with time zone) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."rpc_get_admin_stats"("p_start_date" timestamp with time zone, "p_end_date" timestamp with time zone) IS 'Returns core statistics for admin dashboard (platform-wide). Uses same SQL logic as rpc_get_organizer_stats but without organisation_id filter. Filters on booking_status = confirmed and excludes orphan bookings. Total revenue includes cancellation fees from credit notes (correction_amount).';



CREATE OR REPLACE FUNCTION "public"."rpc_get_organizer_stats"("p_org_id" "uuid", "p_start_date" timestamp with time zone, "p_end_date" timestamp with time zone) RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
    v_result JSONB;
    v_total_bookings INTEGER;
    v_total_pilgrims INTEGER;
    v_total_revenue NUMERIC;
    v_cancellation_fees NUMERIC;
    v_cancelled_bookings INTEGER;
    v_average_revenue NUMERIC;
    v_paid_count INTEGER;
    v_deposit_paid_count INTEGER;
    v_unpaid_count INTEGER;
    v_overdue_count INTEGER;
    v_total_active_trips INTEGER;
    v_timeline_data JSONB;
    v_top_trips JSONB;
    v_gender_counts JSONB;
    v_average_age NUMERIC;
    v_medical_count INTEGER;
    v_mobility_count INTEGER;
    v_total_pilgrims_for_demo INTEGER;
    v_date_diff_days INTEGER;
    v_use_weeks BOOLEAN;
    v_average_lead_time NUMERIC;
    v_average_pilgrims_per_booking NUMERIC;
BEGIN
    -- =====================================================
    -- 1. KPI's (Totalen)
    -- =====================================================
    
    -- Total bookings (confirmed only)
    SELECT COUNT(*)
    INTO v_total_bookings
    FROM public.bookings
    WHERE organisation_id = p_org_id
      AND booking_status = 'confirmed'
      AND created_at >= p_start_date
      AND created_at <= p_end_date;
    
    -- Total pilgrims
    SELECT COALESCE(SUM(pilgrims_count), 0)
    INTO v_total_pilgrims
    FROM public.bookings
    WHERE organisation_id = p_org_id
      AND booking_status = 'confirmed'
      AND created_at >= p_start_date
      AND created_at <= p_end_date;
    
    -- Total revenue from confirmed bookings
    SELECT COALESCE(SUM(total_amount), 0)
    INTO v_total_revenue
    FROM public.bookings
    WHERE organisation_id = p_org_id
      AND booking_status = 'confirmed'
      AND created_at >= p_start_date
      AND created_at <= p_end_date;
    
    -- Add cancellation fees from credit notes
    -- These are stored as positive amounts in correction_amount
    SELECT COALESCE(SUM(i.correction_amount), 0)
    INTO v_cancellation_fees
    FROM public.invoices i
    INNER JOIN public.bookings b ON b.id = i.booking_id
    WHERE b.organisation_id = p_org_id
      AND i.type = 'credit_note'
      AND i.correction_amount > 0
      AND i.created_at >= p_start_date
      AND i.created_at <= p_end_date;
    
    -- Add cancellation fees to total revenue
    v_total_revenue := v_total_revenue + v_cancellation_fees;
    
    -- Cancelled bookings
    SELECT COUNT(*)
    INTO v_cancelled_bookings
    FROM public.bookings
    WHERE organisation_id = p_org_id
      AND booking_status = 'cancelled'
      AND created_at >= p_start_date
      AND created_at <= p_end_date;
    
    -- Average revenue
    IF v_total_bookings > 0 THEN
        v_average_revenue := v_total_revenue / v_total_bookings;
    ELSE
        v_average_revenue := 0;
    END IF;
    
    -- Average pilgrims per booking
    IF v_total_bookings > 0 THEN
        v_average_pilgrims_per_booking := v_total_pilgrims::NUMERIC / v_total_bookings;
    ELSE
        v_average_pilgrims_per_booking := 0;
    END IF;
    
    -- Average lead time (days between booking and trip start)
    SELECT COALESCE(AVG((t.startdatum::DATE - DATE(b.created_at))), 0)
    INTO v_average_lead_time
    FROM public.bookings b
    INNER JOIN public.trips t ON t.id = b.trip_id
    WHERE b.organisation_id = p_org_id
      AND b.booking_status = 'confirmed'
      AND b.created_at >= p_start_date
      AND b.created_at <= p_end_date
      AND t.startdatum IS NOT NULL;
    
    -- Round to 0 decimals
    v_average_lead_time := ROUND(v_average_lead_time, 0);
    
    -- Payment status counts
    SELECT 
        COUNT(*) FILTER (WHERE payment_status = 'paid'),
        COUNT(*) FILTER (WHERE payment_status = 'deposit_paid'),
        COUNT(*) FILTER (WHERE payment_status = 'unpaid' OR payment_status = 'awaiting_payment')
    INTO v_paid_count, v_deposit_paid_count, v_unpaid_count
    FROM public.bookings
    WHERE organisation_id = p_org_id
      AND booking_status = 'confirmed'
      AND created_at >= p_start_date
      AND created_at <= p_end_date;
    
    -- Overdue count (confirmed bookings, not paid, trip starts within 14 days)
    -- NOTE: This is NOT filtered by date range - it's a current health check
    SELECT COUNT(*)
    INTO v_overdue_count
    FROM public.bookings b
    INNER JOIN public.trips t ON t.id = b.trip_id
    WHERE b.organisation_id = p_org_id
      AND b.booking_status = 'confirmed'
      AND b.payment_status NOT IN ('paid', 'deposit_paid')
      AND t.startdatum < (CURRENT_DATE + INTERVAL '14 days')
      AND t.startdatum >= CURRENT_DATE;
    
    -- =====================================================
    -- 2. Timeline Data (Grouped by day or week)
    -- =====================================================
    
    -- FIX: Direct date subtraction returns integer (days), no need for EXTRACT
    v_date_diff_days := (p_end_date::DATE - p_start_date::DATE);
    v_use_weeks := v_date_diff_days > 90;
    
    IF v_use_weeks THEN
        -- Group by week
        WITH week_series AS (
            SELECT 
                DATE_TRUNC('week', generate_series(
                    DATE_TRUNC('week', p_start_date::DATE),
                    DATE_TRUNC('week', p_end_date::DATE) + INTERVAL '6 days',
                    INTERVAL '1 week'
                ))::DATE AS week_start
        ),
        booking_weekly AS (
            SELECT 
                DATE_TRUNC('week', DATE(b.created_at))::DATE AS week_start,
                COALESCE(SUM(b.total_amount), 0) AS revenue,
                COUNT(*) AS bookings,
                COALESCE(SUM(b.pilgrims_count), 0) AS pilgrims,
                COUNT(*) FILTER (WHERE b.booking_status = 'cancelled') AS cancellations
            FROM public.bookings b
            WHERE b.organisation_id = p_org_id
              AND b.created_at >= p_start_date
              AND b.created_at <= p_end_date
              AND b.booking_status = 'confirmed'
            GROUP BY DATE_TRUNC('week', DATE(b.created_at))
        ),
        cancellation_fees_weekly AS (
            SELECT 
                DATE_TRUNC('week', DATE(i.created_at))::DATE AS week_start,
                COALESCE(SUM(i.correction_amount), 0) AS cancellation_fees
            FROM public.invoices i
            INNER JOIN public.bookings b ON b.id = i.booking_id
            WHERE b.organisation_id = p_org_id
              AND i.type = 'credit_note'
              AND i.correction_amount > 0
              AND i.created_at >= p_start_date
              AND i.created_at <= p_end_date
            GROUP BY DATE_TRUNC('week', DATE(i.created_at))
        )
        SELECT jsonb_agg(
            jsonb_build_object(
                'date', ws.week_start::TEXT,
                'revenue', COALESCE(bw.revenue, 0) + COALESCE(cf.cancellation_fees, 0),
                'bookings', COALESCE(bw.bookings, 0),
                'pilgrims', COALESCE(bw.pilgrims, 0),
                'cancellations', COALESCE(bw.cancellations, 0)
            )
            ORDER BY ws.week_start
        )
        INTO v_timeline_data
        FROM week_series ws
        LEFT JOIN booking_weekly bw ON ws.week_start = bw.week_start
        LEFT JOIN cancellation_fees_weekly cf ON ws.week_start = cf.week_start;
    ELSE
        -- Group by day
        WITH date_series AS (
            SELECT generate_series(
                DATE(p_start_date),
                DATE(p_end_date),
                INTERVAL '1 day'
            )::DATE AS date
        ),
        booking_daily AS (
            SELECT 
                DATE(b.created_at) AS date,
                COALESCE(SUM(b.total_amount), 0) AS revenue,
                COUNT(*) AS bookings,
                COALESCE(SUM(b.pilgrims_count), 0) AS pilgrims,
                COUNT(*) FILTER (WHERE b.booking_status = 'cancelled') AS cancellations
            FROM public.bookings b
            WHERE b.organisation_id = p_org_id
              AND b.created_at >= p_start_date
              AND b.created_at <= p_end_date
              AND b.booking_status = 'confirmed'
            GROUP BY DATE(b.created_at)
        ),
        cancellation_fees_daily AS (
            SELECT 
                DATE(i.created_at) AS date,
                COALESCE(SUM(i.correction_amount), 0) AS cancellation_fees
            FROM public.invoices i
            INNER JOIN public.bookings b ON b.id = i.booking_id
            WHERE b.organisation_id = p_org_id
              AND i.type = 'credit_note'
              AND i.correction_amount > 0
              AND i.created_at >= p_start_date
              AND i.created_at <= p_end_date
            GROUP BY DATE(i.created_at)
        )
        SELECT jsonb_agg(
            jsonb_build_object(
                'date', ds.date::TEXT,
                'revenue', COALESCE(bd.revenue, 0) + COALESCE(cf.cancellation_fees, 0),
                'bookings', COALESCE(bd.bookings, 0),
                'pilgrims', COALESCE(bd.pilgrims, 0),
                'cancellations', COALESCE(bd.cancellations, 0)
            )
            ORDER BY ds.date
        )
        INTO v_timeline_data
        FROM date_series ds
        LEFT JOIN booking_daily bd ON ds.date = bd.date
        LEFT JOIN cancellation_fees_daily cf ON ds.date = cf.date;
    END IF;
    
    -- =====================================================
    -- 3. Reizen (Toplijst)
    -- =====================================================
    
    -- Total active trips
    SELECT COUNT(DISTINCT trip_id)
    INTO v_total_active_trips
    FROM public.bookings
    WHERE organisation_id = p_org_id
      AND booking_status = 'confirmed'
      AND created_at >= p_start_date
      AND created_at <= p_end_date;
    
    -- Top 3 trips (revenue includes cancellation fees from credit notes)
    WITH trip_stats AS (
        SELECT 
            t.id,
            t.reisnaam,
            COUNT(b.id) AS booking_count,
            COALESCE(SUM(b.total_amount), 0) AS booking_revenue,
            COALESCE(SUM(cf.cancellation_fees), 0) AS cancellation_fees
        FROM public.trips t
        INNER JOIN public.bookings b ON b.trip_id = t.id
        LEFT JOIN (
            SELECT 
                i.booking_id,
                SUM(i.correction_amount) AS cancellation_fees
            FROM public.invoices i
            WHERE i.type = 'credit_note'
              AND i.correction_amount > 0
              AND i.created_at >= p_start_date
              AND i.created_at <= p_end_date
            GROUP BY i.booking_id
        ) cf ON cf.booking_id = b.id
        WHERE b.organisation_id = p_org_id
          AND b.booking_status = 'confirmed'
          AND b.created_at >= p_start_date
          AND b.created_at <= p_end_date
        GROUP BY t.id, t.reisnaam
        ORDER BY booking_count DESC
        LIMIT 3
    )
    SELECT jsonb_agg(
        jsonb_build_object(
            'name', reisnaam,
            'booking_count', booking_count,
            'revenue', booking_revenue + cancellation_fees
        )
    )
    INTO v_top_trips
    FROM trip_stats;
    
    -- =====================================================
    -- 4. Pelgrims (Demografie)
    -- =====================================================
    
    -- Gender counts (from booking_pilgrims)
    SELECT jsonb_build_object(
        'man', COUNT(*) FILTER (WHERE LOWER(gender) = 'man' OR LOWER(gender) = 'm'),
        'vrouw', COUNT(*) FILTER (WHERE LOWER(gender) = 'vrouw' OR LOWER(gender) = 'v' OR LOWER(gender) = 'f')
    )
    INTO v_gender_counts
    FROM public.booking_pilgrims bp
    INNER JOIN public.bookings b ON b.id = bp.booking_id
    WHERE b.organisation_id = p_org_id
      AND b.booking_status = 'confirmed'
      AND b.created_at >= p_start_date
      AND b.created_at <= p_end_date
      AND bp.gender IS NOT NULL;
    
    -- Total pilgrims for demographics
    SELECT COUNT(*)
    INTO v_total_pilgrims_for_demo
    FROM public.booking_pilgrims bp
    INNER JOIN public.bookings b ON b.id = bp.booking_id
    WHERE b.organisation_id = p_org_id
      AND b.booking_status = 'confirmed'
      AND b.created_at >= p_start_date
      AND b.created_at <= p_end_date;
    
    -- Average age (from booking_pilgrims.birthdate)
    SELECT COALESCE(AVG(EXTRACT(YEAR FROM AGE(bp.birthdate))), 0)
    INTO v_average_age
    FROM public.booking_pilgrims bp
    INNER JOIN public.bookings b ON b.id = bp.booking_id
    WHERE b.organisation_id = p_org_id
      AND b.booking_status = 'confirmed'
      AND b.created_at >= p_start_date
      AND b.created_at <= p_end_date
      AND bp.birthdate IS NOT NULL;
    
    -- Medical count (from pilgrims table via booking_pilgrims.pilgrim_id)
    SELECT COUNT(DISTINCT p.id)
    INTO v_medical_count
    FROM public.booking_pilgrims bp
    INNER JOIN public.bookings b ON b.id = bp.booking_id
    LEFT JOIN public.pilgrims p ON p.id = bp.pilgrim_id
    WHERE b.organisation_id = p_org_id
      AND b.booking_status = 'confirmed'
      AND b.created_at >= p_start_date
      AND b.created_at <= p_end_date
      AND p.medische_aandoeningen IS NOT NULL
      AND p.medische_aandoeningen != '';
    
    -- Mobility count (rolstoel = true)
    SELECT COUNT(DISTINCT p.id)
    INTO v_mobility_count
    FROM public.booking_pilgrims bp
    INNER JOIN public.bookings b ON b.id = bp.booking_id
    LEFT JOIN public.pilgrims p ON p.id = bp.pilgrim_id
    WHERE b.organisation_id = p_org_id
      AND b.booking_status = 'confirmed'
      AND b.created_at >= p_start_date
      AND b.created_at <= p_end_date
      AND p.rolstoel = true;
    
    -- =====================================================
    -- 5. Build Result JSON
    -- =====================================================
    
    v_result := jsonb_build_object(
        'kpis', jsonb_build_object(
            'total_bookings', v_total_bookings,
            'total_pilgrims', v_total_pilgrims,
            'total_revenue', v_total_revenue,
            'cancelled_bookings', v_cancelled_bookings,
            'average_revenue', v_average_revenue,
            'average_pilgrims_per_booking', ROUND(v_average_pilgrims_per_booking, 1),
            'average_lead_time', v_average_lead_time,
            'payment_status_counts', jsonb_build_object(
                'paid', v_paid_count,
                'deposit_paid', v_deposit_paid_count,
                'unpaid', v_unpaid_count
            ),
            'overdue_count', v_overdue_count
        ),
        'timeline', COALESCE(v_timeline_data, '[]'::jsonb),
        'trips', jsonb_build_object(
            'total_active_trips', v_total_active_trips,
            'top_trips', COALESCE(v_top_trips, '[]'::jsonb)
        ),
        'pilgrims', jsonb_build_object(
            'gender_counts', COALESCE(v_gender_counts, '{"man": 0, "vrouw": 0}'::jsonb),
            'average_age', ROUND(v_average_age, 1),
            'medical_count', v_medical_count,
            'mobility_count', v_mobility_count,
            'total_for_demo', v_total_pilgrims_for_demo
        )
    );
    
    RETURN v_result;
END;
$$;


ALTER FUNCTION "public"."rpc_get_organizer_stats"("p_org_id" "uuid", "p_start_date" timestamp with time zone, "p_end_date" timestamp with time zone) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."rpc_get_organizer_stats"("p_org_id" "uuid", "p_start_date" timestamp with time zone, "p_end_date" timestamp with time zone) IS 'Returns comprehensive statistics for an organizer including KPIs, timeline data, trips, and pilgrim demographics. Total revenue includes cancellation fees from credit notes.';



CREATE OR REPLACE FUNCTION "public"."rpc_initiate_booking_checkout"("p_booking_id" "uuid", "p_expected_version" integer, "p_payment_data" "jsonb", "p_token_data" "jsonb") RETURNS TABLE("booking_id" "uuid", "booking_number" "text", "payment_id" "uuid", "payment_status" "text", "version" integer)
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
    v_current_version INTEGER;
    v_booking_status TEXT;
    v_payment_status TEXT;
    v_booking_number TEXT;
    v_payment_id UUID;
BEGIN
    -- Start transaction (implicit in function)
    
    -- Step 1: Lock booking row and validate status
    SELECT 
        version,
        booking_status,
        payment_status,
        booking_number
    INTO 
        v_current_version,
        v_booking_status,
        v_payment_status,
        v_booking_number
    FROM public.bookings
    WHERE id = p_booking_id
    FOR UPDATE; -- Lock row to prevent concurrent modifications
    
    -- Check if booking exists
    IF v_current_version IS NULL THEN
        RAISE EXCEPTION 'Booking not found: %', p_booking_id;
    END IF;
    
    -- Validate version (optimistic locking)
    IF v_current_version != p_expected_version THEN
        RAISE EXCEPTION 'Version mismatch: expected %, got %', p_expected_version, v_current_version;
    END IF;
    
    -- Validate booking status
    IF v_booking_status != 'pending' THEN
        RAISE EXCEPTION 'Booking is not in pending status (current: %)', v_booking_status;
    END IF;
    
    -- Validate payment status
    IF v_payment_status != 'unpaid' THEN
        RAISE EXCEPTION 'Payment already initiated or completed (current: %)', v_payment_status;
    END IF;
    
    -- Step 2: Insert booking_payment record
    INSERT INTO public.booking_payments (
        booking_id,
        amount,
        currency,
        payment_type,
        stripe_checkout_session_id,
        stripe_status,
        application_fee_amount
    ) VALUES (
        p_booking_id,
        (p_payment_data->>'amount')::NUMERIC,
        p_payment_data->>'currency',
        p_payment_data->>'payment_type',
        p_payment_data->>'stripe_checkout_session_id',
        p_payment_data->>'stripe_status',
        NULLIF(p_payment_data->>'application_fee_amount', 'null')::NUMERIC
    ) RETURNING id INTO v_payment_id;
    
    -- Step 3: Insert booking_completion_tokens record (only if token_data is provided)
    -- Note: Token should normally be created via rpc_generate_booking_completion_token before calling this RPC
    -- This step is kept for backward compatibility but should be removed in future versions
    IF p_token_data IS NOT NULL AND p_token_data->>'token' IS NOT NULL THEN
        INSERT INTO public.booking_completion_tokens (
            booking_id,
            token,
            expires_at,
            used_at
        ) VALUES (
            p_booking_id,
            p_token_data->>'token',
            (p_token_data->>'expires_at')::TIMESTAMPTZ,
            NULL
        ) ON CONFLICT (token) DO NOTHING; -- Prevent duplicate tokens
    END IF;
    
    -- Step 4: Validate status transition before update
    PERFORM public.validate_booking_status_transition(
        v_booking_status,      -- old_booking_status
        v_booking_status,      -- new_booking_status (unchanged)
        v_payment_status,      -- old_payment_status
        'awaiting_payment'     -- new_payment_status
    );
    
    -- Step 5: Update booking payment status and version
    UPDATE public.bookings
    SET 
        payment_status = 'awaiting_payment',
        version = version + 1,
        updated_at = now()
    WHERE id = p_booking_id;
    
    -- Return result
    RETURN QUERY
    SELECT
        p_booking_id,
        v_booking_number,
        v_payment_id,
        'awaiting_payment'::TEXT,
        v_current_version + 1;
    
    -- Transaction commits automatically on success
    -- On error, transaction rolls back automatically
    
EXCEPTION WHEN OTHERS THEN
    -- Re-raise exception (transaction will rollback automatically)
    RAISE;
END;
$$;


ALTER FUNCTION "public"."rpc_initiate_booking_checkout"("p_booking_id" "uuid", "p_expected_version" integer, "p_payment_data" "jsonb", "p_token_data" "jsonb") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."rpc_initiate_booking_checkout"("p_booking_id" "uuid", "p_expected_version" integer, "p_payment_data" "jsonb", "p_token_data" "jsonb") IS 'Initiates booking checkout in a single atomic transaction. Creates payment record, completion token, and updates booking status with optimistic locking.';



CREATE OR REPLACE FUNCTION "public"."rpc_process_checkout_session_completed"("p_stripe_checkout_session_id" "text", "p_stripe_payment_intent_id" "text", "p_amount_total_cents" bigint, "p_currency" "text", "p_payment_type" "text", "p_booking_id" "uuid" DEFAULT NULL::"uuid", "p_expected_version" integer DEFAULT NULL::integer) RETURNS TABLE("out_booking_id" "uuid", "out_booking_number" "text", "out_payment_id" "uuid", "out_payment_status" "text", "out_booking_status" "text", "out_version" integer)
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
    v_booking_id UUID;
    v_current_version INTEGER;
    v_payment_status TEXT;
    v_current_booking_status TEXT;
    v_payment_id UUID;
    v_booking_number TEXT;
    v_token_exists BOOLEAN;
    v_payment_provider TEXT;
    v_total_paid NUMERIC;
    v_booking_total NUMERIC;
    v_new_status TEXT;
BEGIN
    -- =====================================================
    -- STAP 1: ZOEK LOGICA (met payment_provider)
    -- =====================================================
    IF p_booking_id IS NOT NULL THEN
        -- Direct booking_id provided (from metadata)
        SELECT 
            b.id,
            b.version,
            b.payment_status,
            b.booking_status,
            b.booking_number,
            b.payment_provider
        INTO 
            v_booking_id,
            v_current_version,
            v_payment_status,
            v_current_booking_status,
            v_booking_number,
            v_payment_provider
        FROM public.bookings b
        WHERE b.id = p_booking_id
        FOR UPDATE; -- Lock booking row
        
        -- Try to find existing payment
        SELECT bp.id INTO v_payment_id
        FROM public.booking_payments bp
        WHERE bp.booking_id = p_booking_id
        AND bp.stripe_checkout_session_id = p_stripe_checkout_session_id
        FOR UPDATE;
    ELSE
        -- Find via payment record (preferred method)
        SELECT 
            bp.booking_id,
            bp.id,
            b.version,
            b.payment_status,
            b.booking_status,
            b.booking_number,
            b.payment_provider
        INTO 
            v_booking_id,
            v_payment_id,
            v_current_version,
            v_payment_status,
            v_current_booking_status,
            v_booking_number,
            v_payment_provider
        FROM public.booking_payments bp
        INNER JOIN public.bookings b ON b.id = bp.booking_id
        WHERE bp.stripe_checkout_session_id = p_stripe_checkout_session_id
        FOR UPDATE OF b; -- Lock booking row
    END IF;
    
    -- If booking still not found, error
    IF v_booking_id IS NULL THEN
        RAISE EXCEPTION 'Booking not found for checkout session: %', p_stripe_checkout_session_id;
    END IF;
    
    -- =====================================================
    -- STAP 2: IDEMPOTENCY CHECK
    -- =====================================================
    IF v_payment_status IN ('paid', 'deposit_paid') THEN
        -- Check if payment record is already marked as paid
        PERFORM 1 
        FROM public.booking_payments bp 
        WHERE bp.id = v_payment_id 
        AND bp.stripe_status = 'paid';
        
        IF FOUND THEN
            -- Already processed, return existing state
            RETURN QUERY
            SELECT
                v_booking_id AS out_booking_id,
                v_booking_number AS out_booking_number,
                v_payment_id AS out_payment_id,
                v_payment_status AS out_payment_status,
                'confirmed'::TEXT AS out_booking_status,
                v_current_version AS out_version;
            RETURN; -- Already processed, exit early
        END IF;
    END IF;
    
    -- =====================================================
    -- STAP 3: VALIDATE VERSION (optimistic locking)
    -- =====================================================
    IF p_expected_version IS NOT NULL AND v_current_version != p_expected_version THEN
        RAISE EXCEPTION 'Version mismatch: expected %, got %', p_expected_version, v_current_version;
    END IF;
    
    -- =====================================================
    -- STAP 4: UPDATE OR CREATE PAYMENT RECORD
    -- =====================================================
    IF v_payment_id IS NOT NULL THEN
        -- Update existing payment record
        UPDATE public.booking_payments
        SET 
            stripe_payment_intent_id = p_stripe_payment_intent_id,
            stripe_status = 'paid',
            amount = (p_amount_total_cents::NUMERIC / 100.0),
            currency = upper(p_currency),
            payment_provider = COALESCE(payment_provider, v_payment_provider)
        WHERE id = v_payment_id;
    ELSE
        -- Create new payment record
        INSERT INTO public.booking_payments (
            booking_id,
            amount,
            currency,
            payment_type,
            stripe_checkout_session_id,
            stripe_payment_intent_id,
            stripe_status,
            payment_provider
        ) VALUES (
            v_booking_id,
            (p_amount_total_cents::NUMERIC / 100.0),
            upper(p_currency),
            p_payment_type,
            p_stripe_checkout_session_id,
            p_stripe_payment_intent_id,
            'paid',
            v_payment_provider
        ) RETURNING id INTO v_payment_id;
    END IF;
    
    -- =====================================================
    -- STAP 5: VALIDATE STATUS TRANSITION
    -- =====================================================
    PERFORM public.validate_booking_status_transition(
        v_current_booking_status, -- old_booking_status
        'confirmed',              -- new_booking_status
        v_payment_status,         -- old_payment_status
        CASE 
            WHEN p_payment_type = 'deposit' THEN 'deposit_paid'
            ELSE 'paid'
        END                       -- new_payment_status
    );
    
    -- =====================================================
    -- STAP 6: CALCULATE TOTAL PAID AND UPDATE BOOKING
    -- =====================================================
    -- Calculate total paid amount (including cash and Stripe payments)
    SELECT total_amount INTO v_booking_total 
    FROM public.bookings 
    WHERE id = v_booking_id;
    
    -- Calculate total paid from all successful payments (cash and Stripe)
    -- Cash payments have stripe_status = 'paid', Stripe payments have 'paid' or 'succeeded'
    SELECT COALESCE(SUM(bp.amount), 0) INTO v_total_paid 
    FROM public.booking_payments bp 
    WHERE bp.booking_id = v_booking_id 
    AND (
        bp.stripe_status = 'paid' 
        OR bp.stripe_status = 'succeeded'
    )
    AND bp.payment_type != 'refund'  -- Exclude refunds
    AND bp.amount > 0;  -- Only count positive amounts
    
    -- Determine new payment status based on total paid
    IF v_total_paid >= v_booking_total THEN 
        v_new_status := 'paid';
    ELSIF v_total_paid > 0 THEN 
        v_new_status := 'deposit_paid';
    ELSE 
        v_new_status := 'unpaid';
    END IF;
    
    -- Update booking statuses
    UPDATE public.bookings
    SET 
        payment_status = v_new_status,
        booking_status = 'confirmed',
        version = v_current_version + 1,
        updated_at = now()
    WHERE id = v_booking_id;
    
    -- =====================================================
    -- STAP 7: CREATE COMPLETION TOKEN (if needed)
    -- =====================================================
    SELECT EXISTS(
        SELECT 1 
        FROM public.booking_completion_tokens
        WHERE booking_id = v_booking_id 
        AND used_at IS NULL
    ) INTO v_token_exists;
    
    IF NOT v_token_exists THEN
        PERFORM public.rpc_generate_booking_completion_token(v_booking_id);
    END IF;
    
    -- =====================================================
    -- STAP 8: RETURN RESULT (met mapping naar out_*)
    -- =====================================================
    RETURN QUERY
    SELECT
        v_booking_id AS out_booking_id,
        v_booking_number AS out_booking_number,
        v_payment_id AS out_payment_id,
        CASE 
            WHEN p_payment_type = 'deposit' THEN 'deposit_paid'::TEXT
            ELSE 'paid'::TEXT
        END AS out_payment_status,
        'confirmed'::TEXT AS out_booking_status,
        v_current_version + 1 AS out_version;
    
EXCEPTION WHEN OTHERS THEN
    -- Re-raise exception (transaction will rollback automatically)
    RAISE;
END;
$$;


ALTER FUNCTION "public"."rpc_process_checkout_session_completed"("p_stripe_checkout_session_id" "text", "p_stripe_payment_intent_id" "text", "p_amount_total_cents" bigint, "p_currency" "text", "p_payment_type" "text", "p_booking_id" "uuid", "p_expected_version" integer) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."rpc_process_checkout_session_completed"("p_stripe_checkout_session_id" "text", "p_stripe_payment_intent_id" "text", "p_amount_total_cents" bigint, "p_currency" "text", "p_payment_type" "text", "p_booking_id" "uuid", "p_expected_version" integer) IS 'Processes Stripe checkout.session.completed event in a single atomic transaction. Updates payment, booking statuses, and creates completion token if needed. Includes idempotency checks. Returns columns prefixed with out_ to avoid ambiguous column errors.';



CREATE OR REPLACE FUNCTION "public"."rpc_process_payment_failed"("p_stripe_payment_intent_id" "text", "p_expected_version" integer DEFAULT NULL::integer) RETURNS TABLE("booking_id" "uuid", "payment_id" "uuid", "payment_status" "text", "version" integer)
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
    v_booking_id UUID;
    v_payment_id UUID;
    v_current_version INTEGER;
    v_current_payment_status TEXT;
    v_current_booking_status TEXT;
BEGIN
    -- Stap 1: Zoek payment record en lock booking (Met aliassen!)
    SELECT
        bp.id,
        bp.booking_id,    -- FIX: bp.booking_id
        bp.stripe_status,
        b.version,
        b.booking_status
    INTO 
        v_payment_id, 
        v_booking_id, 
        v_current_payment_status, 
        v_current_version, 
        v_current_booking_status
    FROM public.booking_payments bp
    INNER JOIN public.bookings b ON b.id = bp.booking_id
    WHERE bp.stripe_payment_intent_id = p_stripe_payment_intent_id
    FOR UPDATE OF b; 

    IF v_payment_id IS NULL THEN
        RAISE EXCEPTION 'Payment record not found for payment intent: %', p_stripe_payment_intent_id;
    END IF;

    -- Idempotency
    IF v_current_payment_status = 'failed' THEN
        RETURN QUERY SELECT v_booking_id, v_payment_id, 'failed'::TEXT, v_current_version;
        RETURN;
    END IF;

    -- Versie Check
    IF p_expected_version IS NOT NULL AND v_current_version != p_expected_version THEN
        RAISE EXCEPTION 'Version mismatch for booking %: expected %, got %', v_booking_id, p_expected_version, v_current_version;
    END IF;

    -- Stap 2: Update Payment
    UPDATE public.booking_payments
    SET stripe_status = 'failed'
    WHERE id = v_payment_id;

    -- Stap 3: Update Booking
    UPDATE public.bookings
    SET
        payment_status = 'failed',
        version = v_current_version + 1,
        updated_at = now()
    WHERE id = v_booking_id;

    -- Return
    RETURN QUERY
    SELECT
        v_booking_id,
        v_payment_id,
        'failed'::TEXT,
        v_current_version + 1;

EXCEPTION WHEN OTHERS THEN
    RAISE;
END;
$$;


ALTER FUNCTION "public"."rpc_process_payment_failed"("p_stripe_payment_intent_id" "text", "p_expected_version" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."rpc_save_booking_draft"("p_token" "text", "p_pilgrims_data" "jsonb") RETURNS TABLE("booking_id" "uuid", "pilgrims_updated" integer)
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
    v_booking_id UUID;
    v_token_expires_at TIMESTAMPTZ;
    v_token_used_at TIMESTAMPTZ;
    v_pilgrim JSONB;
    v_booking_pilgrim_id UUID;
    v_pilgrims_updated INTEGER := 0;
    
    -- Variabelen
    v_first_name TEXT;
    v_last_name TEXT;
    v_birthdate DATE;
    v_gender TEXT;
    v_email TEXT;
    v_phone TEXT;
    v_address TEXT;
    v_postal_code TEXT;
    v_city TEXT;
    v_country TEXT;
    v_nationaliteit TEXT;
    v_paspoortnummer TEXT;
    v_paspoort_vervaldatum DATE;
    v_paspoort_document_url TEXT; 
    v_medisch TEXT;
    v_rolstoel BOOLEAN;
    v_noodcontact_naam TEXT;
    v_noodcontact_mobiel TEXT;
    v_noodcontact_relatie TEXT;
BEGIN
    -- 1. Token Check
    SELECT bct.booking_id, bct.expires_at, bct.used_at
    INTO v_booking_id, v_token_expires_at, v_token_used_at
    FROM public.booking_completion_tokens bct
    WHERE bct.token = p_token;

    IF v_booking_id IS NULL THEN RAISE EXCEPTION 'TOKEN_NOT_FOUND'; END IF;
    IF v_token_expires_at IS NOT NULL AND v_token_expires_at < now() THEN RAISE EXCEPTION 'TOKEN_EXPIRED'; END IF;

    -- 2. Loop door data
    FOR v_pilgrim IN SELECT * FROM jsonb_array_elements(p_pilgrims_data)
    LOOP
        v_booking_pilgrim_id := (v_pilgrim->>'booking_pilgrim_id')::UUID;
        
        IF v_booking_pilgrim_id IS NULL THEN CONTINUE; END IF;

        -- Check of pelgrim bij boeking hoort (Security)
        IF NOT EXISTS (SELECT 1 FROM public.booking_pilgrims bp WHERE bp.id = v_booking_pilgrim_id AND bp.booking_id = v_booking_id) THEN 
            CONTINUE; 
        END IF;

        -- 3. Data Extractie (Met support voor camelCase en Engelse termen!)
        
        -- Basis
        v_first_name := NULLIF(TRIM(v_pilgrim->>'first_name'), '');
        v_last_name := NULLIF(TRIM(v_pilgrim->>'last_name'), '');
        v_birthdate := NULLIF(v_pilgrim->>'birthdate', '')::DATE;
        v_gender := NULLIF(TRIM(v_pilgrim->>'gender'), '');
        v_email := NULLIF(TRIM(v_pilgrim->>'email'), '');
        v_phone := NULLIF(TRIM(v_pilgrim->>'phone'), '');
        
        -- Adres
        v_address := NULLIF(TRIM(v_pilgrim->>'address'), '');
        v_postal_code := NULLIF(TRIM(v_pilgrim->>'postal_code'), '');
        v_city := NULLIF(TRIM(v_pilgrim->>'city'), '');
        v_country := NULLIF(TRIM(v_pilgrim->>'country'), '');
        
        -- Nationaliteit (Check: nationaliteit, nationality)
        v_nationaliteit := COALESCE(
            NULLIF(TRIM(v_pilgrim->>'nationaliteit'), ''), 
            NULLIF(TRIM(v_pilgrim->>'nationality'), '')
        );
        
        -- Paspoortnummer (Check: paspoortnummer, passport_number, passportNumber)
        v_paspoortnummer := COALESCE(
            NULLIF(TRIM(v_pilgrim->>'paspoortnummer'), ''), 
            NULLIF(TRIM(v_pilgrim->>'passport_number'), ''),
            NULLIF(TRIM(v_pilgrim->>'passportNumber'), '')
        );
        
        -- Vervaldatum (Check: paspoort_vervaldatum, passport_expiry_date, passportExpiryDate)
        v_paspoort_vervaldatum := COALESCE(
            NULLIF(v_pilgrim->>'paspoort_vervaldatum', '')::DATE, 
            NULLIF(v_pilgrim->>'passport_expiry_date', '')::DATE,
            NULLIF(v_pilgrim->>'passportExpiryDate', '')::DATE
        );

        -- Document URL
        v_paspoort_document_url := COALESCE(
            NULLIF(TRIM(v_pilgrim->>'paspoort_document_url'), ''),
            NULLIF(TRIM(v_pilgrim->>'paspoort_afbeelding_url'), ''),
            NULLIF(TRIM(v_pilgrim->>'passport_file_url'), ''),
            NULLIF(TRIM(v_pilgrim->>'passportDocumentUrl'), '')
        );

        -- Medisch (String, Array of medicalConditions camelCase)
        IF v_pilgrim->>'medical_conditions' IS NOT NULL THEN
            IF jsonb_typeof(v_pilgrim->'medical_conditions') = 'array' THEN
                v_medisch := v_pilgrim->'medical_conditions'::TEXT;
            ELSE
                v_medisch := NULLIF(TRIM(v_pilgrim->>'medical_conditions'), '');
            END IF;
        ELSIF v_pilgrim->>'medicalConditions' IS NOT NULL THEN
             IF jsonb_typeof(v_pilgrim->'medicalConditions') = 'array' THEN
                v_medisch := v_pilgrim->'medicalConditions'::TEXT;
            ELSE
                v_medisch := NULLIF(TRIM(v_pilgrim->>'medicalConditions'), '');
            END IF;
        ELSE
            v_medisch := NULL; -- of probeer 'medische_aandoeningen'
        END IF;
        
        -- Rolstoel
        v_rolstoel := COALESCE(
            (v_pilgrim->>'wheelchair_usage')::BOOLEAN, 
            (v_pilgrim->>'wheelchairUsage')::BOOLEAN, 
            (v_pilgrim->>'rolstoel')::BOOLEAN, 
            false
        );
        
        -- Noodcontact
        v_noodcontact_naam := NULLIF(TRIM(v_pilgrim->>'noodcontact_naam'), '');
        v_noodcontact_mobiel := NULLIF(TRIM(v_pilgrim->>'noodcontact_mobiel'), '');
        v_noodcontact_relatie := NULLIF(TRIM(v_pilgrim->>'noodcontact_relatie'), '');

        -- 4. UPDATE (Cruciaal: Alle velden moeten hier in staan!)
        UPDATE public.booking_pilgrims AS bp
        SET
            first_name = COALESCE(v_first_name, first_name),
            last_name = COALESCE(v_last_name, last_name),
            birthdate = COALESCE(v_birthdate, birthdate),
            gender = COALESCE(v_gender, gender),
            email = COALESCE(v_email, email),
            phone = COALESCE(v_phone, phone),
            address = COALESCE(v_address, address),
            postal_code = COALESCE(v_postal_code, postal_code),
            city = COALESCE(v_city, city),
            country = COALESCE(v_country, country),
            -- De probleemvelden:
            nationaliteit = COALESCE(v_nationaliteit, nationaliteit),
            paspoortnummer = COALESCE(v_paspoortnummer, paspoortnummer),
            paspoort_vervaldatum = COALESCE(v_paspoort_vervaldatum, paspoort_vervaldatum),
            medische_aandoeningen = COALESCE(v_medisch, medische_aandoeningen),
            rolstoel = COALESCE(v_rolstoel, rolstoel),
            -- Einde probleemvelden
            noodcontact_naam = COALESCE(v_noodcontact_naam, noodcontact_naam),
            noodcontact_mobiel = COALESCE(v_noodcontact_mobiel, noodcontact_mobiel),
            noodcontact_relatie = COALESCE(v_noodcontact_relatie, noodcontact_relatie),
            paspoort_document_url = COALESCE(v_paspoort_document_url, paspoort_document_url),
            updated_at = now()
        WHERE bp.id = v_booking_pilgrim_id
        AND bp.booking_id = v_booking_id;

        IF FOUND THEN v_pilgrims_updated := v_pilgrims_updated + 1; END IF;
    END LOOP;

    RETURN QUERY SELECT v_booking_id, v_pilgrims_updated;
END;
$$;


ALTER FUNCTION "public"."rpc_save_booking_draft"("p_token" "text", "p_pilgrims_data" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_current_organisatie"() RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  org_id uuid;
  current_uid uuid;
begin
  -- Get current user ID
  current_uid := auth.uid();

  -- Log entry (appears in Supabase logs)
  raise notice 'Running set_current_organisatie() for auth.uid() = %', current_uid;

  -- Get the organisation of the current user
  select organisatie_id
  into org_id
  from public.users
  where auth_user_id = current_uid;

  -- Set it in the session if found
  if org_id is not null then
    perform set_config('app.current_organisatie_id', org_id::text, true);
    raise notice 'Organisation set to: %', org_id;
  else
    raise notice 'No organisation found for user %', current_uid;
  end if;
end;
$$;


ALTER FUNCTION "public"."set_current_organisatie"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_current_organisatie"("org_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
BEGIN
  -- Sla de organisatie-id van de ingelogde gebruiker op in de sessie
  PERFORM set_config('app.current_organisatie_id', org_id::text, true);
END;
$$;


ALTER FUNCTION "public"."set_current_organisatie"("org_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_organisatie_slug"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  -- Generate slug if it's NULL or empty
  IF NEW.slug IS NULL OR NEW.slug = '' THEN
    NEW.slug := public.generate_slug(NEW.bedrijfsnaam);
  END IF;
  
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."set_organisatie_slug"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."set_organisatie_slug"() IS 'Trigger function to auto-generate slug for organisaties from bedrijfsnaam';



CREATE OR REPLACE FUNCTION "public"."set_trip_slug"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  -- Generate slug if it's NULL or empty
  IF NEW.slug IS NULL OR NEW.slug = '' THEN
    NEW.slug := public.generate_slug(NEW.reisnaam);
  END IF;
  
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."set_trip_slug"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."set_trip_slug"() IS 'Trigger function to auto-generate slug for trips from reisnaam';



CREATE OR REPLACE FUNCTION "public"."set_updated_at_timestamp"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."set_updated_at_timestamp"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."sync_guide_names_to_users"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  -- Only sync if auth_user_id is set and name/email fields changed
  IF NEW.auth_user_id IS NOT NULL AND NEW.organisatie_id IS NOT NULL THEN
    -- Check if voornaam, achternaam, or email actually changed
    IF (TG_OP = 'UPDATE' AND (
          OLD.voornaam IS DISTINCT FROM NEW.voornaam 
          OR OLD.achternaam IS DISTINCT FROM NEW.achternaam
          OR OLD.email IS DISTINCT FROM NEW.email
        ))
       OR TG_OP = 'INSERT' THEN
      
      -- Update public.users with the new names and email
      -- IMPORTANT: Also filter by organisatie_id to support multi-org model
      -- IMPORTANT: Use array check for role (role && ARRAY['pilgrim', 'guide']::text[])
      UPDATE public.users
      SET 
        voornaam = NEW.voornaam,
        achternaam = NEW.achternaam,
        email = NEW.email,
        updated_at = NOW()
      WHERE auth_user_id = NEW.auth_user_id
        AND organisatie_id = NEW.organisatie_id
        AND role && ARRAY['pilgrim', 'guide']::text[]; -- ← FIX: Use array check instead of role IN ('pilgrim', 'guide')
      
      -- Note: auth.users.email update is NOT done in trigger due to permission restrictions.
      -- This must be done in application code using Supabase Admin API when email is updated.
      -- The trigger will only sync to public.users, and the app will handle auth.users separately.
      
      -- Log if no row was updated (user might not exist yet, which is okay)
      IF NOT FOUND THEN
        RAISE WARNING 'No matching user found in public.users for auth_user_id: % and organisatie_id: %', NEW.auth_user_id, NEW.organisatie_id;
      END IF;
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."sync_guide_names_to_users"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."sync_pilgrim_names_to_users"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  -- Only sync if auth_user_id is set and name fields changed
  IF NEW.auth_user_id IS NOT NULL AND NEW.organisatie_id IS NOT NULL THEN
    -- Check if voornaam or achternaam changed (email is excluded)
    IF (TG_OP = 'UPDATE' AND (
          OLD.voornaam IS DISTINCT FROM NEW.voornaam 
          OR OLD.achternaam IS DISTINCT FROM NEW.achternaam
        ))
       OR TG_OP = 'INSERT' THEN
      
      -- Update public.users with the new names only (NOT email)
      -- IMPORTANT: Also filter by organisatie_id to support multi-org model
      -- IMPORTANT: Use array check for role (role && ARRAY['pilgrim']::text[])
      UPDATE public.users
      SET 
        voornaam = NEW.voornaam,
        achternaam = NEW.achternaam,
        updated_at = NOW()
      WHERE auth_user_id = NEW.auth_user_id
        AND organisatie_id = NEW.organisatie_id
        AND role && ARRAY['pilgrim']::text[]; -- ← FIX: Use array check instead of role = 'pilgrim'
      
      -- Note: Email is NOT synced for pilgrims - email changes are not allowed for security reasons.
      -- The email in public.users.pilgrims should only be set during initial user creation.
      
      -- Log if no row was updated (user might not exist yet, which is okay)
      IF NOT FOUND THEN
        RAISE WARNING 'No matching user found in public.users for auth_user_id: % and organisatie_id: %', NEW.auth_user_id, NEW.organisatie_id;
      END IF;
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."sync_pilgrim_names_to_users"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."trg_calculate_total_fee"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
    v_price_per_pax NUMERIC(10, 2);
    v_custom_price_per_pax NUMERIC(10, 2);
    v_plan_price_per_pax NUMERIC(10, 2);
    v_total_fee NUMERIC(10, 2);
    v_subscription_found BOOLEAN := FALSE;
BEGIN
    -- Only calculate when status changes to 'confirmed'
    IF NEW.booking_status = 'confirmed' 
       AND (OLD.booking_status IS NULL OR OLD.booking_status != 'confirmed') THEN
        
        -- Validate required fields
        IF NEW.pilgrims_count IS NULL OR NEW.pilgrims_count <= 0 THEN
            RAISE WARNING 'Cannot calculate fee: pilgrims_count is NULL or <= 0 for booking %', NEW.id;
            NEW.total_fee := NULL;
            RETURN NEW;
        END IF;
        
        IF NEW.organisation_id IS NULL THEN
            RAISE WARNING 'Cannot calculate fee: organisation_id is NULL for booking %', NEW.id;
            NEW.total_fee := NULL;
            RETURN NEW;
        END IF;
        
        -- Get price_per_pax from organization subscription
        -- Priority: custom_price_per_pax > plan price_per_pax > 0
        SELECT 
            os.custom_price_per_pax,
            sp.price_per_pax,
            TRUE -- Mark that we found a subscription
        INTO 
            v_custom_price_per_pax,
            v_plan_price_per_pax,
            v_subscription_found
        FROM public.organization_subscriptions os
        INNER JOIN public.subscription_plans sp ON sp.id = os.plan_id
        WHERE os.organisatie_id = NEW.organisation_id
          AND os.status = 'actief'
          AND os.start_datum <= CURRENT_DATE
          AND os.eind_datum >= CURRENT_DATE
        ORDER BY os.start_datum DESC
        LIMIT 1;
        
        -- Determine final price_per_pax
        IF v_subscription_found THEN
            -- Use custom_price_per_pax if available, otherwise use plan default
            v_price_per_pax := COALESCE(v_custom_price_per_pax, v_plan_price_per_pax, 0);
        ELSE
            -- No active subscription found
            RAISE WARNING 'No active subscription found for organisation % (booking %). Setting fee to 0.', 
                NEW.organisation_id, NEW.id;
            v_price_per_pax := 0;
        END IF;
        
        -- Calculate total_fee
        v_total_fee := NEW.pilgrims_count * v_price_per_pax;
        
        -- Set total_fee on the booking
        NEW.total_fee := v_total_fee;
        
        -- Log calculation for debugging
        RAISE NOTICE 'Total fee calculated for booking %: % (pilgrims: %, price_per_pax: %, custom: %, plan: %)', 
            NEW.id, 
            v_total_fee, 
            NEW.pilgrims_count, 
            v_price_per_pax,
            v_custom_price_per_pax,
            v_plan_price_per_pax;
    END IF;
    
    -- If status is not 'confirmed' or was already 'confirmed', keep existing total_fee
    -- (Don't reset to NULL if status changes away from confirmed)
    IF NEW.booking_status != 'confirmed' AND OLD.booking_status = 'confirmed' THEN
        -- Status changed away from confirmed, but we keep the fee (historical record)
        -- Do nothing, keep existing total_fee
    END IF;
    
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."trg_calculate_total_fee"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."trg_calculate_total_fee"() IS 'Trigger function that automatically calculates total_fee when a booking status changes to confirmed.
Fee = pilgrims_count * price_per_pax (from organization subscription, custom or plan default).
Uses 0 if no active subscription is found.';



CREATE OR REPLACE FUNCTION "public"."trg_create_invoice_on_confirm"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
    v_invoice_exists BOOLEAN;
BEGIN
    -- Check if booking status changed to 'confirmed'
    -- AND old status was NOT 'confirmed' (status transition)
    -- AND no invoice exists yet for this booking
    IF NEW.booking_status = 'confirmed' 
       AND (OLD.booking_status IS NULL OR OLD.booking_status != 'confirmed')
       AND NOT EXISTS (
           SELECT 1 
           FROM invoices 
           WHERE booking_id = NEW.id 
           AND type = 'invoice'
       ) THEN
        
        -- Create invoice using rpc_create_invoice
        -- Use booking.created_at as invoice_date for historical accuracy
        PERFORM public.rpc_create_invoice(
            p_booking_id := NEW.id,
            p_type := 'invoice',
            p_total_amount := NULL, -- Will use booking.total_amount
            p_correction_amount := 0,
            p_invoice_date := NEW.created_at -- Use booking creation date
        );
        
        RAISE NOTICE 'Invoice automatically created for booking % (status: % -> %)', 
            NEW.id, OLD.booking_status, NEW.booking_status;
    END IF;
    
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."trg_create_invoice_on_confirm"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."trg_create_invoice_on_confirm"() IS 'Trigger function that automatically creates an invoice when a booking status changes to confirmed.
Prevents duplicate invoices by checking if an invoice already exists for the booking.
Uses booking.created_at as invoice_date for historical accuracy.';



CREATE OR REPLACE FUNCTION "public"."trigger_cleanup_specific_auth_user"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
    -- Roep cleanup aan voor ALLEEN deze specifieke auth_user_id
    IF OLD.auth_user_id IS NOT NULL THEN
        PERFORM public.cleanup_specific_orphan_auth_user(OLD.auth_user_id);
    END IF;
    RETURN OLD;
END;
$$;


ALTER FUNCTION "public"."trigger_cleanup_specific_auth_user"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_discount_usage_on_status_change"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
BEGIN
    -- A: Boeking wordt AANGEMAAKT als 'confirmed' (bijv. Cash)
    IF (TG_OP = 'INSERT') AND (NEW.booking_status = 'confirmed') AND (NEW.discount_code_id IS NOT NULL) THEN
        UPDATE public.discount_codes 
        SET used_count = used_count + 1, updated_at = now()
        WHERE id = NEW.discount_code_id;
    END IF;

    -- B: Boeking wordt GEÜPDATE naar 'confirmed' (bijv. iDEAL succes)
    IF (TG_OP = 'UPDATE') AND (NEW.booking_status = 'confirmed') AND (OLD.booking_status != 'confirmed') AND (NEW.discount_code_id IS NOT NULL) THEN
        UPDATE public.discount_codes 
        SET used_count = used_count + 1, updated_at = now()
        WHERE id = NEW.discount_code_id;
    END IF;

    -- C: Boeking wordt GEANNULEERD (was confirmed -> nu cancelled)
    IF (TG_OP = 'UPDATE') AND (NEW.booking_status = 'cancelled') AND (OLD.booking_status = 'confirmed') AND (NEW.discount_code_id IS NOT NULL) THEN
        UPDATE public.discount_codes 
        SET used_count = GREATEST(0, used_count - 1), updated_at = now()
        WHERE id = NEW.discount_code_id;
    END IF;

    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."update_discount_usage_on_status_change"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_guides_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."update_guides_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_invoices_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."update_invoices_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_organisation_sequences_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."update_organisation_sequences_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_organization_invoice_sequences_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."update_organization_invoice_sequences_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_pilgrim_status_for_trip"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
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


ALTER FUNCTION "public"."update_pilgrim_status_for_trip"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."update_pilgrim_status_for_trip"() IS 'Update pelgrim status direct bij wijziging van trip data. Checkt toegangswindow en andere relevante trips op basis van datum, niet alleen status.';



CREATE OR REPLACE FUNCTION "public"."update_pilgrim_status_for_user"("p_user_id" "uuid", "p_organisatie_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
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
  SELECT BOOL_OR(
    current_date_local BETWEEN 
      (t.startdatum - COALESCE(t.toon_reisschema_dagen_voor_vertrek, 0)) AND
      (t.einddatum + COALESCE(t.auto_deactiveer_pelgrims_dagen_na_reis, 0))
  ) INTO binnen_window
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


ALTER FUNCTION "public"."update_pilgrim_status_for_user"("p_user_id" "uuid", "p_organisatie_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."update_pilgrim_status_for_user"("p_user_id" "uuid", "p_organisatie_id" "uuid") IS 'Bepaalt de status van een pelgrim op basis van alle trips waar die pelgrim aan gekoppeld is binnen dezelfde organisatie. Wordt aangeroepen na het koppelen van een pelgrim aan een trip.';



CREATE OR REPLACE FUNCTION "public"."update_trip_status"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  -- Automatically calculate and set status based on dates
  NEW.status := calculate_trip_status(NEW.startdatum, NEW.einddatum);
  
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."update_trip_status"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_updated_at_column"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."update_updated_at_column"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_user_last_login"("user_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
BEGIN
    -- Update last_login in users table for all user types
    UPDATE public.users
    SET last_login = NOW()
    WHERE auth_user_id = user_id;
END;
$$;


ALTER FUNCTION "public"."update_user_last_login"("user_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."update_user_last_login"("user_id" "uuid") IS 'Updates last_login timestamp in users table for all user roles (admin, organisator, guide, pilgrim)';



CREATE OR REPLACE FUNCTION "public"."user_has_role_for_org"("auth_uid" "uuid", "org_id" "uuid", "required_roles" "text"[]) RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.users
    WHERE auth_user_id = auth_uid
      AND organisatie_id = org_id
      AND role && required_roles
  );
$$;


ALTER FUNCTION "public"."user_has_role_for_org"("auth_uid" "uuid", "org_id" "uuid", "required_roles" "text"[]) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."validate_booking_status_transition"("p_old_status" "text", "p_new_status" "text", "p_old_payment" "text", "p_new_payment" "text") RETURNS "void"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
    -- 1. Initiële status check (aangepast voor Cash betalingen)
    -- Oude regel: Moest 'pending' zijn.
    -- Nieuwe regel: Mag 'pending' OF 'confirmed' zijn.
    IF p_old_status IS NULL THEN
        IF p_new_status NOT IN ('pending', 'confirmed') THEN
            RAISE EXCEPTION 'INVALID_STATUS_TRANSITION: Initial booking_status must be "pending" or "confirmed", got: %', p_new_status;
        END IF;
        RETURN;
    END IF;

    -- 2. Als status niet verandert, is het altijd goed
    IF p_old_status = p_new_status THEN
        RETURN;
    END IF;
END;
$$;


ALTER FUNCTION "public"."validate_booking_status_transition"("p_old_status" "text", "p_new_status" "text", "p_old_payment" "text", "p_new_payment" "text") OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."activiteiten" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "reis_id" "uuid" NOT NULL,
    "datum" "date" NOT NULL,
    "tijd" time without time zone NOT NULL,
    "naam" "text" NOT NULL,
    "omschrijving" "text" NOT NULL,
    "opmerkingen" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "is_manual" boolean DEFAULT false,
    "activity_type" "text" DEFAULT 'Actie'::"text",
    "deadline_tijd" time without time zone,
    "verzend_notificatie" boolean DEFAULT false,
    "toon_in_schema" boolean DEFAULT true,
    "type_reactie" "text",
    "doelgroep" "text" DEFAULT 'Alle pelgrims'::"text"
);

ALTER TABLE ONLY "public"."activiteiten" REPLICA IDENTITY FULL;


ALTER TABLE "public"."activiteiten" OWNER TO "postgres";


COMMENT ON TABLE "public"."activiteiten" IS 'Table to store trip schedule activities for each day of a trip.';



COMMENT ON COLUMN "public"."activiteiten"."reis_id" IS 'Foreign key to the trips table, linking an activity to a specific trip.';



COMMENT ON COLUMN "public"."activiteiten"."datum" IS 'Date when the activity takes place.';



COMMENT ON COLUMN "public"."activiteiten"."tijd" IS 'Time when the activity takes place.';



COMMENT ON COLUMN "public"."activiteiten"."naam" IS 'Name/title of the activity.';



COMMENT ON COLUMN "public"."activiteiten"."omschrijving" IS 'Detailed description of the activity.';



COMMENT ON COLUMN "public"."activiteiten"."opmerkingen" IS 'Optional remarks or notes about the activity.';



COMMENT ON COLUMN "public"."activiteiten"."is_manual" IS 'Indicates whether this activity was manually created by a user (true) or system-generated (false)';



CREATE TABLE IF NOT EXISTS "public"."activity_responses" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "activity_id" "uuid" NOT NULL,
    "pilgrim_id" "uuid" NOT NULL,
    "status" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);

ALTER TABLE ONLY "public"."activity_responses" REPLICA IDENTITY FULL;


ALTER TABLE "public"."activity_responses" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."admin_whitelist" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "auth_user_id" "uuid" NOT NULL,
    "email" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_by" "uuid",
    "notes" "text"
);


ALTER TABLE "public"."admin_whitelist" OWNER TO "postgres";


COMMENT ON TABLE "public"."admin_whitelist" IS 'Whitelist van admin users die nooit automatisch mogen worden verwijderd';



CREATE TABLE IF NOT EXISTS "public"."app_notifications" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "trip_id" "uuid",
    "sender_id" "uuid",
    "title" "text" NOT NULL,
    "body" "text" NOT NULL,
    "target_group" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."app_notifications" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."backup_metadata" (
    "backup_id" integer NOT NULL,
    "backup_date" timestamp without time zone DEFAULT "now"(),
    "backup_purpose" "text" DEFAULT 'RLS Enablement Backup'::"text",
    "tables_backed_up" "text"[] DEFAULT ARRAY['users'::"text", 'organisaties'::"text", 'trips'::"text", 'pilgrims'::"text", 'groups'::"text", 'activiteiten'::"text", 'room_availability'::"text", 'room_assignments'::"text", 'room_type_counts'::"text", 'guides'::"text", 'guide_documents'::"text", 'guide_travels'::"text", 'trip_pilgrims'::"text", 'group_pilgrims'::"text", 'trip_settings'::"text", 'trip_accommodations'::"text", 'trip_flights'::"text", 'trip_transport'::"text", 'organization_subscriptions'::"text", 'subscription_plans'::"text", 'pilgrim_documents'::"text", 'pilgrim_notes'::"text", 'pilgrim_relationships'::"text", 'unassigned_pilgrim_reasons'::"text"]
);


ALTER TABLE "public"."backup_metadata" OWNER TO "postgres";


CREATE SEQUENCE IF NOT EXISTS "public"."backup_metadata_backup_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."backup_metadata_backup_id_seq" OWNER TO "postgres";


ALTER SEQUENCE "public"."backup_metadata_backup_id_seq" OWNED BY "public"."backup_metadata"."backup_id";



CREATE TABLE IF NOT EXISTS "public"."booking_analytics_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "trip_id" "uuid" NOT NULL,
    "session_id" "uuid" NOT NULL,
    "event_type" "text" NOT NULL,
    "device_type" "text" NOT NULL,
    "metadata" "jsonb",
    "created_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "booking_analytics_events_device_type_check" CHECK (("device_type" = ANY (ARRAY['mobile'::"text", 'desktop'::"text", 'tablet'::"text"]))),
    CONSTRAINT "booking_analytics_events_event_type_check" CHECK (("event_type" = ANY (ARRAY['view_page'::"text", 'interaction_persons'::"text", 'interaction_rooms'::"text", 'interaction_extras'::"text", 'interaction_payment_schedule'::"text", 'step_1_completed'::"text", 'interaction_details_form'::"text", 'interaction_payment_method'::"text", 'click_book'::"text", 'purchase_attempt'::"text", 'purchase_completed'::"text", 'interaction_start'::"text", 'step2_details'::"text"])))
);


ALTER TABLE "public"."booking_analytics_events" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."booking_completion_tokens" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "booking_id" "uuid" NOT NULL,
    "token" "text" NOT NULL,
    "expires_at" timestamp with time zone NOT NULL,
    "used_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "reminder_7d_sent" boolean DEFAULT false NOT NULL,
    "reminder_14d_sent" boolean DEFAULT false NOT NULL,
    "reminder_48h_sent" boolean DEFAULT false NOT NULL,
    "reminder_24h_sent" boolean DEFAULT false NOT NULL,
    CONSTRAINT "booking_completion_tokens_expires_at_after_created_at" CHECK (("expires_at" > "created_at")),
    CONSTRAINT "booking_completion_tokens_used_at_after_created_at" CHECK ((("used_at" IS NULL) OR ("used_at" >= "created_at")))
);


ALTER TABLE "public"."booking_completion_tokens" OWNER TO "postgres";


COMMENT ON TABLE "public"."booking_completion_tokens" IS 'Stores completion tokens for after-booking flow. Tokens are generated during checkout and used to securely complete pilgrim data.';



COMMENT ON COLUMN "public"."booking_completion_tokens"."token" IS 'Unique token string (32+ characters, URL-safe base64) used to authenticate after-booking requests.';



COMMENT ON COLUMN "public"."booking_completion_tokens"."expires_at" IS 'Token expiration date (typically 14 days from creation).';



COMMENT ON COLUMN "public"."booking_completion_tokens"."used_at" IS 'Timestamp when token was used. NULL means token is still valid.';



COMMENT ON COLUMN "public"."booking_completion_tokens"."reminder_7d_sent" IS 'True if 7-day reminder email has been sent for this token.';



COMMENT ON COLUMN "public"."booking_completion_tokens"."reminder_14d_sent" IS 'True if 14-day reminder email has been sent for this token.';



COMMENT ON COLUMN "public"."booking_completion_tokens"."reminder_48h_sent" IS 'True if 48-hour reminder email has been sent for this token.';



COMMENT ON COLUMN "public"."booking_completion_tokens"."reminder_24h_sent" IS 'True if 24-hour reminder email has been sent for this token.';



CREATE TABLE IF NOT EXISTS "public"."booking_notes" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "booking_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "note_text" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "attachments" "jsonb" DEFAULT '[]'::"jsonb"
);


ALTER TABLE "public"."booking_notes" OWNER TO "postgres";


COMMENT ON COLUMN "public"."booking_notes"."attachments" IS 'Array of attachment URLs stored as JSONB. Format: ["url1", "url2", ...]';



CREATE TABLE IF NOT EXISTS "public"."booking_payments" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "booking_id" "uuid" NOT NULL,
    "amount" numeric NOT NULL,
    "currency" "text" DEFAULT 'EUR'::"text" NOT NULL,
    "payment_type" "text" NOT NULL,
    "stripe_payment_intent_id" "text",
    "stripe_checkout_session_id" "text",
    "stripe_charge_id" "text",
    "stripe_status" "text",
    "application_fee_amount" numeric,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "booking_number" "text",
    "payment_provider" "text",
    "description" "text",
    "payment_link" "text",
    CONSTRAINT "booking_payments_application_fee_non_negative" CHECK ((("application_fee_amount" IS NULL) OR ("application_fee_amount" >= (0)::numeric))),
    CONSTRAINT "booking_payments_currency_valid" CHECK (("currency" = ANY (ARRAY['EUR'::"text", 'USD'::"text", 'GBP'::"text"]))),
    CONSTRAINT "booking_payments_payment_type_check" CHECK (("payment_type" = ANY (ARRAY['full'::"text", 'deposit'::"text", 'remainder'::"text", 'refund'::"text"])))
);


ALTER TABLE "public"."booking_payments" OWNER TO "postgres";


COMMENT ON COLUMN "public"."booking_payments"."payment_type" IS 'Type of payment: full, deposit, remainder, or refund';



COMMENT ON COLUMN "public"."booking_payments"."payment_provider" IS 'De betaalmethode van deze specifieke transactie (ideal, cash, etc.)';



COMMENT ON COLUMN "public"."booking_payments"."description" IS 'Optional description for the payment (e.g., refund reason)';



COMMENT ON COLUMN "public"."booking_payments"."payment_link" IS 'Payment link URL for online payments created by organizers. Format: {base_url}/pay/{payment_id}';



CREATE TABLE IF NOT EXISTS "public"."booking_pilgrims" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "booking_id" "uuid" NOT NULL,
    "pilgrim_id" "uuid",
    "type" "text" NOT NULL,
    "first_name" "text" NOT NULL,
    "last_name" "text" NOT NULL,
    "birthdate" "date",
    "gender" "text",
    "email" "text",
    "phone" "text",
    "preferred_roomtype" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "address" "text",
    "postal_code" "text",
    "city" "text",
    "country" "text",
    "person_type_label" "text",
    "noodcontact_naam" "text",
    "noodcontact_mobiel" "text",
    "noodcontact_relatie" "text",
    "nationaliteit" "text",
    "paspoortnummer" "text",
    "paspoort_vervaldatum" "date",
    "medische_aandoeningen" "text",
    "rolstoel" boolean DEFAULT false,
    "paspoort_document_url" "text",
    CONSTRAINT "booking_pilgrims_first_name_not_empty" CHECK ((("first_name" IS NOT NULL) AND ("length"(TRIM(BOTH FROM "first_name")) > 0))),
    CONSTRAINT "booking_pilgrims_gender_valid" CHECK ((("gender" IS NULL) OR ("gender" = ANY (ARRAY['man'::"text", 'vrouw'::"text"])))),
    CONSTRAINT "booking_pilgrims_last_name_not_empty" CHECK ((("last_name" IS NOT NULL) AND ("length"(TRIM(BOTH FROM "last_name")) > 0))),
    CONSTRAINT "booking_pilgrims_type_check" CHECK (("type" = ANY (ARRAY['main'::"text", 'additional'::"text"])))
);


ALTER TABLE "public"."booking_pilgrims" OWNER TO "postgres";


COMMENT ON COLUMN "public"."booking_pilgrims"."person_type_label" IS 'Het label van het geboekte persoontype (bijv. "Volwassenen", "Kinderen") zoals geconfigureerd in de trip settings.';



COMMENT ON COLUMN "public"."booking_pilgrims"."paspoort_document_url" IS 'Temporary URL for passport document uploaded during draft phase. Stored in drafts/ folder and migrated to pilgrim_documents when booking is completed.';



CREATE TABLE IF NOT EXISTS "public"."bookings" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "booking_number" "text" NOT NULL,
    "organisation_id" "uuid" NOT NULL,
    "trip_id" "uuid" NOT NULL,
    "main_pilgrim_id" "uuid",
    "pilgrims_count" integer NOT NULL,
    "total_amount" numeric NOT NULL,
    "rooms_amount" numeric NOT NULL,
    "extras_amount" numeric NOT NULL,
    "room_selection" "jsonb" NOT NULL,
    "extras_selection" "jsonb",
    "payment_method" "text" NOT NULL,
    "booking_status" "text" NOT NULL,
    "payment_status" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "version" integer DEFAULT 1 NOT NULL,
    "deposit_amount" numeric,
    "payment_provider" "text",
    "travelers_selection" "jsonb",
    "payment_reminder_sent" boolean DEFAULT false NOT NULL,
    "total_fee" numeric(10,2),
    "discount_code_id" "uuid",
    "discount_amount" numeric(10,2) DEFAULT 0,
    CONSTRAINT "bookings_booking_payment_status_consistency" CHECK (((("booking_status" = 'pending'::"text") AND ("payment_status" = ANY (ARRAY['unpaid'::"text", 'awaiting_payment'::"text", 'failed'::"text"]))) OR (("booking_status" = 'confirmed'::"text") AND ("payment_status" = ANY (ARRAY['paid'::"text", 'deposit_paid'::"text", 'unpaid'::"text"]))) OR ("booking_status" = 'cancelled'::"text"))),
    CONSTRAINT "bookings_booking_status_check" CHECK (("booking_status" = ANY (ARRAY['pending'::"text", 'confirmed'::"text", 'cancelled'::"text"]))),
    CONSTRAINT "bookings_deposit_amount_non_negative" CHECK ((("deposit_amount" IS NULL) OR ("deposit_amount" >= (0)::numeric))),
    CONSTRAINT "bookings_extras_amount_non_negative" CHECK (("extras_amount" >= (0)::numeric)),
    CONSTRAINT "bookings_payment_method_check" CHECK (("payment_method" = ANY (ARRAY['full'::"text", 'deposit'::"text"]))),
    CONSTRAINT "bookings_payment_status_check" CHECK (("payment_status" = ANY (ARRAY['unpaid'::"text", 'awaiting_payment'::"text", 'paid'::"text", 'deposit_paid'::"text", 'failed'::"text", 'refunded'::"text"]))),
    CONSTRAINT "bookings_pilgrims_count_positive" CHECK (("pilgrims_count" > 0)),
    CONSTRAINT "bookings_rooms_amount_non_negative" CHECK (("rooms_amount" >= (0)::numeric)),
    CONSTRAINT "bookings_total_amount_matches_sum" CHECK (("total_amount" = (("rooms_amount" + COALESCE("extras_amount", (0)::numeric)) - COALESCE("discount_amount", (0)::numeric)))),
    CONSTRAINT "bookings_total_amount_non_negative" CHECK (("total_amount" >= (0)::numeric))
);


ALTER TABLE "public"."bookings" OWNER TO "postgres";


COMMENT ON COLUMN "public"."bookings"."version" IS 'Version number for optimistic locking. Incremented on each update to detect concurrent modifications.';



COMMENT ON COLUMN "public"."bookings"."payment_provider" IS 'De gekozen betaalmethode (bijv. ideal, bancontact, contante_betaling)';



COMMENT ON COLUMN "public"."bookings"."payment_reminder_sent" IS 'True if payment reminder email has been sent for this booking (14 days before trip start date).';



COMMENT ON COLUMN "public"."bookings"."total_fee" IS 'Total fee for this booking calculated as pilgrims_count * price_per_pax from organization subscription. Automatically calculated when booking status changes to confirmed.';



COMMENT ON CONSTRAINT "bookings_payment_status_check" ON "public"."bookings" IS 'Valid payment_status values: unpaid, awaiting_payment, paid, deposit_paid, failed, refunded';



COMMENT ON CONSTRAINT "bookings_pilgrims_count_positive" ON "public"."bookings" IS 'Ensures pilgrims_count is always positive';



CREATE TABLE IF NOT EXISTS "public"."discount_code_trips" (
    "discount_code_id" "uuid" NOT NULL,
    "trip_id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."discount_code_trips" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."discount_codes" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organisatie_id" "uuid" NOT NULL,
    "code" "text" NOT NULL,
    "discount_type" "public"."discount_type_enum" DEFAULT 'fixed'::"public"."discount_type_enum" NOT NULL,
    "discount_scope" "public"."discount_scope_enum" DEFAULT 'total'::"public"."discount_scope_enum" NOT NULL,
    "value" numeric(10,2) NOT NULL,
    "min_booking_amount" numeric(10,2) DEFAULT 0,
    "max_uses" integer,
    "used_count" integer DEFAULT 0 NOT NULL,
    "starts_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "expires_at" timestamp with time zone,
    "is_active" boolean DEFAULT true,
    "applies_to_all_trips" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "discount_value_positive" CHECK (("value" >= (0)::numeric)),
    CONSTRAINT "used_count_positive" CHECK (("used_count" >= 0))
);


ALTER TABLE "public"."discount_codes" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."duas" (
    "id" bigint NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "category" "text" NOT NULL,
    "sort_order" integer DEFAULT 0,
    "title" "text" NOT NULL,
    "arabic_text" "text",
    "phonetic_text" "text",
    "translation" "text",
    "source" "text",
    "audio_url" "text"
);


ALTER TABLE "public"."duas" OWNER TO "postgres";


ALTER TABLE "public"."duas" ALTER COLUMN "id" ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME "public"."duas_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."group_pilgrims" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "group_id" "uuid" NOT NULL,
    "pilgrim_id" "uuid" NOT NULL,
    "assigned_at" timestamp with time zone DEFAULT "now"(),
    "trip_id" "uuid" NOT NULL
);


ALTER TABLE "public"."group_pilgrims" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."groups" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "trip_id" "uuid" NOT NULL,
    "group_name" character varying(50) NOT NULL,
    "guide_id" "uuid",
    "max_pilgrims" integer DEFAULT 15 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."groups" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."guide_documents" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "guide_id" "uuid" NOT NULL,
    "document_name" character varying(255) NOT NULL,
    "document_url" character varying(500) NOT NULL,
    "document_type" character varying(50),
    "upload_date" timestamp with time zone DEFAULT "now"(),
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."guide_documents" OWNER TO "postgres";


COMMENT ON TABLE "public"."guide_documents" IS 'Table for storing guide document uploads and references';



CREATE TABLE IF NOT EXISTS "public"."guide_travels" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "guide_id" "uuid" NOT NULL,
    "travel_name" character varying(255) NOT NULL,
    "travel_date" "date" NOT NULL,
    "travel_status" character varying(50) DEFAULT 'gepland'::character varying,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "guide_travels_travel_status_check" CHECK ((("travel_status")::"text" = ANY ((ARRAY['gepland'::character varying, 'op_reis'::character varying, 'voltooid'::character varying, 'geannuleerd'::character varying])::"text"[])))
);


ALTER TABLE "public"."guide_travels" OWNER TO "postgres";


COMMENT ON TABLE "public"."guide_travels" IS 'Table for storing guide travel assignments and status';



CREATE TABLE IF NOT EXISTS "public"."guides" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organisatie_id" "uuid" NOT NULL,
    "voornaam" character varying(100) NOT NULL,
    "achternaam" character varying(100) NOT NULL,
    "email" character varying(255) NOT NULL,
    "mobiel" character varying(20),
    "groep_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "created_by" "uuid",
    "geboortedatum" "date",
    "nationaliteit" character varying(100),
    "geslacht" character varying(20),
    "voorkeurstaal" character varying(50) DEFAULT 'Nederlands'::character varying,
    "adres" character varying(255),
    "postcode" character varying(10),
    "woonplaats" character varying(100),
    "noodcontact_relatie" character varying(50),
    "noodcontact_naam" character varying(255),
    "noodcontact_mobiel" character varying(20),
    "paspoortnummer" character varying(50),
    "paspoort_vervaldatum" "date",
    "visum_status" character varying(50),
    "visum_vervaldatum" "date",
    "medische_aandoeningen" "text",
    "profielfoto_url" character varying(500),
    "app_versie" character varying(20),
    "documenten_verificatiestatus" character varying(50) DEFAULT 'pending'::character varying,
    "auth_user_id" "uuid",
    "rolstoel" boolean DEFAULT false,
    CONSTRAINT "guides_documenten_verificatiestatus_check" CHECK ((("documenten_verificatiestatus")::"text" = ANY ((ARRAY['pending'::character varying, 'compleet'::character varying, 'afgewezen'::character varying])::"text"[]))),
    CONSTRAINT "guides_geslacht_check" CHECK ((("geslacht")::"text" = ANY ((ARRAY['man'::character varying, 'vrouw'::character varying, 'anders'::character varying])::"text"[])))
);


ALTER TABLE "public"."guides" OWNER TO "postgres";


COMMENT ON TABLE "public"."guides" IS 'Guides table - dieetvoorkeuren column removed as it was not essential for guide management';



COMMENT ON COLUMN "public"."guides"."geboortedatum" IS 'Date of birth of the guide';



COMMENT ON COLUMN "public"."guides"."nationaliteit" IS 'Nationality of the guide';



COMMENT ON COLUMN "public"."guides"."geslacht" IS 'Gender of the guide (man, vrouw, anders)';



COMMENT ON COLUMN "public"."guides"."voorkeurstaal" IS 'Preferred language of the guide';



COMMENT ON COLUMN "public"."guides"."adres" IS 'Address of the guide';



COMMENT ON COLUMN "public"."guides"."postcode" IS 'Postal code of the guide';



COMMENT ON COLUMN "public"."guides"."woonplaats" IS 'City of residence of the guide';



COMMENT ON COLUMN "public"."guides"."noodcontact_relatie" IS 'Relationship to emergency contact';



COMMENT ON COLUMN "public"."guides"."noodcontact_naam" IS 'Full name of emergency contact';



COMMENT ON COLUMN "public"."guides"."noodcontact_mobiel" IS 'Mobile number of emergency contact';



COMMENT ON COLUMN "public"."guides"."paspoortnummer" IS 'Passport number of the guide';



COMMENT ON COLUMN "public"."guides"."paspoort_vervaldatum" IS 'Passport expiry date';



COMMENT ON COLUMN "public"."guides"."visum_status" IS 'Visa status of the guide';



COMMENT ON COLUMN "public"."guides"."visum_vervaldatum" IS 'Visa expiry date';



COMMENT ON COLUMN "public"."guides"."medische_aandoeningen" IS 'Medical conditions of the guide';



COMMENT ON COLUMN "public"."guides"."profielfoto_url" IS 'URL to profile photo of the guide';



COMMENT ON COLUMN "public"."guides"."app_versie" IS 'Version of mobile app used by guide';



COMMENT ON COLUMN "public"."guides"."documenten_verificatiestatus" IS 'Document verification status (pending, compleet, afgewezen)';



COMMENT ON COLUMN "public"."guides"."auth_user_id" IS 'Links guide to their authentication account in auth.users table';



COMMENT ON COLUMN "public"."guides"."rolstoel" IS 'Boolean indicating if guide uses a wheelchair';



CREATE TABLE IF NOT EXISTS "public"."invoices" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "booking_id" "uuid" NOT NULL,
    "invoice_number" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "type" "text" DEFAULT 'invoice'::"text" NOT NULL,
    "total_amount" numeric DEFAULT 0,
    "correction_amount" numeric DEFAULT 0,
    "invoice_date" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "invoices_type_check" CHECK (("type" = ANY (ARRAY['invoice'::"text", 'credit_note'::"text"])))
);


ALTER TABLE "public"."invoices" OWNER TO "postgres";


COMMENT ON COLUMN "public"."invoices"."type" IS 'Type of invoice: invoice (default) or credit_note';



COMMENT ON COLUMN "public"."invoices"."total_amount" IS 'Snapshot of the total invoice amount at the time of creation. This is a fixed value for fiscal compliance.';



COMMENT ON COLUMN "public"."invoices"."correction_amount" IS 'Correction amount for credit notes (e.g., cancellation fees). Defaults to 0 for regular invoices.';



COMMENT ON COLUMN "public"."invoices"."invoice_date" IS 'Official invoice date (fiscal date). Separate from created_at to allow backdating if needed.';



CREATE TABLE IF NOT EXISTS "public"."mail_logs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "booking_id" "uuid",
    "pilgrim_id" "uuid",
    "recipient_email" "text" NOT NULL,
    "subject" "text" NOT NULL,
    "category" "text",
    "status" "text" DEFAULT 'sent'::"text" NOT NULL,
    "organisation_id" "uuid"
);


ALTER TABLE "public"."mail_logs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."organisaties" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "bedrijfsnaam" "text" NOT NULL,
    "adres" "text" NOT NULL,
    "email" "text" NOT NULL,
    "postcode" "text" NOT NULL,
    "telefoon" "text",
    "plaats" "text" NOT NULL,
    "mobiel" "text",
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "contact_voornaam" "text" NOT NULL,
    "contact_achternaam" "text" NOT NULL,
    "contact_mobiel" "text",
    "contact_email" "text",
    "iban" "text",
    "btw_nummer" "text",
    "facturatie_email" "text",
    "kvk_nummer" "text",
    "abonnementsplan" "text" DEFAULT 'basic'::"text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "stripe_account_id" "text",
    "application_fee_percentage" numeric,
    "slug" "text",
    CONSTRAINT "organisaties_status_check" CHECK (("status" = ANY (ARRAY['actief'::"text", 'inactief'::"text", 'pending'::"text"])))
);


ALTER TABLE "public"."organisaties" OWNER TO "postgres";


COMMENT ON COLUMN "public"."organisaties"."abonnementsplan" IS 'Legacy field - use organization_subscriptions table instead';



COMMENT ON COLUMN "public"."organisaties"."slug" IS 'URL-friendly identifier for organisation, auto-generated from bedrijfsnaam';



CREATE TABLE IF NOT EXISTS "public"."users" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "auth_user_id" "uuid" NOT NULL,
    "email" "text" NOT NULL,
    "role" "text"[] NOT NULL,
    "organisatie_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "voornaam" "text",
    "achternaam" "text",
    "status" "text" DEFAULT 'actief'::"text" NOT NULL,
    "created_by" "uuid",
    "last_activity" timestamp with time zone,
    "last_login" timestamp with time zone,
    "mobiel" "text",
    CONSTRAINT "users_role_check" CHECK (("role" <@ ARRAY['admin'::"text", 'organisator'::"text", 'guide'::"text", 'pilgrim'::"text"])),
    CONSTRAINT "users_status_check" CHECK (("status" = ANY (ARRAY['actief'::"text", 'inactief'::"text"])))
);

ALTER TABLE ONLY "public"."users" FORCE ROW LEVEL SECURITY;


ALTER TABLE "public"."users" OWNER TO "postgres";


CREATE OR REPLACE VIEW "public"."my_organisations_view" AS
 SELECT "o"."id",
    "o"."bedrijfsnaam"
   FROM ("public"."organisaties" "o"
     JOIN "public"."users" "u" ON (("u"."organisatie_id" = "o"."id")))
  WHERE ("u"."auth_user_id" = "auth"."uid"());


ALTER VIEW "public"."my_organisations_view" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."org_alerts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organisatie_id" "uuid" NOT NULL,
    "trip_id" "uuid",
    "booking_id" "uuid",
    "pilgrim_id" "uuid",
    "category" "text" NOT NULL,
    "urgency" "text" NOT NULL,
    "title" "text" NOT NULL,
    "message" "text" NOT NULL,
    "action_link" "text",
    "is_resolved" boolean DEFAULT false,
    "resolved_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "resolved_by" "uuid",
    CONSTRAINT "org_alerts_category_check" CHECK (("category" = ANY (ARRAY['financieel'::"text", 'operationeel'::"text", 'documentatie'::"text", 'systeem'::"text", 'payment_failed'::"text"]))),
    CONSTRAINT "org_alerts_urgency_check" CHECK (("urgency" = ANY (ARRAY['hoog'::"text", 'middel'::"text", 'info'::"text"])))
);


ALTER TABLE "public"."org_alerts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."organisation_sequences" (
    "organisatie_id" "uuid" NOT NULL,
    "current_booking_number" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "last_reset_year" integer
);


ALTER TABLE "public"."organisation_sequences" OWNER TO "postgres";


COMMENT ON TABLE "public"."organisation_sequences" IS 'Stores global booking number counter per organisation for generating unique booking numbers';



COMMENT ON COLUMN "public"."organisation_sequences"."organisatie_id" IS 'Foreign key to organisaties table (primary key)';



COMMENT ON COLUMN "public"."organisation_sequences"."current_booking_number" IS 'Current booking number counter (incremented atomically)';



COMMENT ON COLUMN "public"."organisation_sequences"."created_at" IS 'Timestamp when sequence was created';



COMMENT ON COLUMN "public"."organisation_sequences"."updated_at" IS 'Timestamp when sequence was last updated';



COMMENT ON COLUMN "public"."organisation_sequences"."last_reset_year" IS 'Year when the booking number counter was last reset. Resets to 411 each year on January 1st.';



CREATE TABLE IF NOT EXISTS "public"."organization_booking_settings" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organisatie_id" "uuid" NOT NULL,
    "branding_logo_url" "text",
    "branding_header_image_url" "text",
    "branding_primary_color" "text",
    "branding_secondary_color" "text",
    "branding_background_color" "text",
    "branding_header_background_color" "text",
    "branding_button_color" "text",
    "welcome_text" "text",
    "persons_config" "jsonb",
    "roomtypes_config" "jsonb",
    "extras_config" "jsonb",
    "deposit_enabled_default" boolean DEFAULT false,
    "deposit_percentage_default" integer,
    "payment_providers_default" "jsonb",
    "modal_config" "jsonb",
    "longinfo_default" "text",
    "faq_default" "jsonb",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "default_room_config" "jsonb" DEFAULT '[]'::"jsonb",
    "branding_text_color" "text" DEFAULT '#1f2937'::"text"
);


ALTER TABLE "public"."organization_booking_settings" OWNER TO "postgres";


COMMENT ON COLUMN "public"."organization_booking_settings"."payment_providers_default" IS 'Default payment providers (iDEAL, Bancontact, etc.) configuration at organization level. JSONB format.';



COMMENT ON COLUMN "public"."organization_booking_settings"."default_room_config" IS 'Array met standaard teksten per kamertype: [{ name: "2-persoons", description_1: "...", ... }]';



COMMENT ON COLUMN "public"."organization_booking_settings"."branding_text_color" IS 'De basis tekstkleur voor de publieke pagina (bijv. paragraphs, inputs)';



CREATE TABLE IF NOT EXISTS "public"."organization_invoice_payments" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organisation_id" "uuid" NOT NULL,
    "month" integer NOT NULL,
    "year" integer NOT NULL,
    "status" "text" DEFAULT 'open'::"text" NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "created_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "organization_invoice_payments_month_check" CHECK ((("month" >= 1) AND ("month" <= 12))),
    CONSTRAINT "organization_invoice_payments_status_check" CHECK (("status" = ANY (ARRAY['open'::"text", 'paid'::"text"]))),
    CONSTRAINT "organization_invoice_payments_year_check" CHECK ((("year" >= 2020) AND ("year" <= 2100)))
);


ALTER TABLE "public"."organization_invoice_payments" OWNER TO "postgres";


COMMENT ON TABLE "public"."organization_invoice_payments" IS 'Stores invoice payment status per organization per month/year. Used for financial monthly overview dashboard.';



COMMENT ON COLUMN "public"."organization_invoice_payments"."organisation_id" IS 'Foreign key to organisaties table.';



COMMENT ON COLUMN "public"."organization_invoice_payments"."month" IS 'Month number (1-12).';



COMMENT ON COLUMN "public"."organization_invoice_payments"."year" IS 'Year (e.g., 2026).';



COMMENT ON COLUMN "public"."organization_invoice_payments"."status" IS 'Payment status: "open" (unpaid) or "paid".';



CREATE TABLE IF NOT EXISTS "public"."organization_invoice_sequences" (
    "organization_id" "uuid" NOT NULL,
    "year" integer NOT NULL,
    "current_sequence" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."organization_invoice_sequences" OWNER TO "postgres";


COMMENT ON TABLE "public"."organization_invoice_sequences" IS 'Stores the current invoice sequence number per organization per year. Used to generate unique, sequential invoice numbers in YYYY-XXXX format.';



COMMENT ON COLUMN "public"."organization_invoice_sequences"."current_sequence" IS 'The last issued invoice number for this organization in this year (without the year prefix).';



CREATE TABLE IF NOT EXISTS "public"."organization_subscriptions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organisatie_id" "uuid" NOT NULL,
    "plan_id" "uuid" NOT NULL,
    "start_datum" "date" NOT NULL,
    "eind_datum" "date" NOT NULL,
    "status" character varying(20) DEFAULT 'actief'::character varying NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "custom_price_per_pax" numeric(10,2),
    CONSTRAINT "organization_subscriptions_status_check" CHECK ((("status")::"text" = ANY ((ARRAY['actief'::character varying, 'inactief'::character varying, 'verlopen'::character varying, 'geannuleerd'::character varying])::"text"[])))
);


ALTER TABLE "public"."organization_subscriptions" OWNER TO "postgres";


COMMENT ON COLUMN "public"."organization_subscriptions"."custom_price_per_pax" IS 'Optionele override prijs per pelgrim voor deze specifieke organisatie. Als NULL, wordt de standaard prijs van het plan (price_per_pax) gebruikt.';



CREATE TABLE IF NOT EXISTS "public"."pilgrim_documents" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "pilgrim_id" "uuid" NOT NULL,
    "document_name" "text" NOT NULL,
    "document_url" "text" NOT NULL,
    "document_type" "text",
    "upload_date" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."pilgrim_documents" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."pilgrim_notes" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "pilgrim_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "note_text" "text" NOT NULL,
    "contact_method" "text" NOT NULL,
    "contact_reason" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "attachment_url" "text",
    "attachment_urls" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    CONSTRAINT "pilgrim_notes_contact_method_check" CHECK (("contact_method" = ANY (ARRAY['Telefoon'::"text", 'E-mail'::"text", 'Whatsapp'::"text", 'In persoon'::"text"])))
);


ALTER TABLE "public"."pilgrim_notes" OWNER TO "postgres";


COMMENT ON TABLE "public"."pilgrim_notes" IS 'Table to store customer contact notes for pilgrims';



COMMENT ON COLUMN "public"."pilgrim_notes"."pilgrim_id" IS 'The pilgrim this note relates to';



COMMENT ON COLUMN "public"."pilgrim_notes"."user_id" IS 'The user who created this note';



COMMENT ON COLUMN "public"."pilgrim_notes"."note_text" IS 'The content of the note';



COMMENT ON COLUMN "public"."pilgrim_notes"."contact_method" IS 'Method used for contact (Telefoon, E-mail, Whatsapp, In persoon)';



COMMENT ON COLUMN "public"."pilgrim_notes"."contact_reason" IS 'Reason for the contact';



COMMENT ON COLUMN "public"."pilgrim_notes"."attachment_url" IS 'URL of uploaded attachment file';



COMMENT ON COLUMN "public"."pilgrim_notes"."attachment_urls" IS 'Array of attachment URLs for the note';



CREATE TABLE IF NOT EXISTS "public"."pilgrim_relationships" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "pilgrim_id" "uuid" NOT NULL,
    "related_pilgrim_id" "uuid" NOT NULL,
    "trip_id" "uuid" NOT NULL,
    "relationship_type" "text" DEFAULT 'mede-boeker'::"text" NOT NULL,
    "booking_number" character varying(50),
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."pilgrim_relationships" OWNER TO "postgres";


COMMENT ON TABLE "public"."pilgrim_relationships" IS 'Table to store relationships between pilgrims on trips';



COMMENT ON COLUMN "public"."pilgrim_relationships"."pilgrim_id" IS 'The main pilgrim for whom this relationship is defined';



COMMENT ON COLUMN "public"."pilgrim_relationships"."related_pilgrim_id" IS 'The related pilgrim';



COMMENT ON COLUMN "public"."pilgrim_relationships"."trip_id" IS 'The trip where this relationship exists';



COMMENT ON COLUMN "public"."pilgrim_relationships"."relationship_type" IS 'Type of relationship (e.g., mede-boeker, partner, familie, etc.)';



COMMENT ON COLUMN "public"."pilgrim_relationships"."booking_number" IS 'The booking number that links these pilgrims';



CREATE TABLE IF NOT EXISTS "public"."pilgrim_status_updates_log" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "organisatie_id" "uuid" NOT NULL,
    "oude_status" character varying(20),
    "nieuwe_status" character varying(20) NOT NULL,
    "reden" "text",
    "trip_id" "uuid",
    "update_type" character varying(20) NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "pilgrim_status_updates_log_update_type_check" CHECK ((("update_type")::"text" = ANY ((ARRAY['trigger'::character varying, 'cronjob'::character varying, 'manual'::character varying])::"text"[])))
);


ALTER TABLE "public"."pilgrim_status_updates_log" OWNER TO "postgres";


COMMENT ON TABLE "public"."pilgrim_status_updates_log" IS 'Logt alle automatische status updates van pelgrims voor debugging en audit trail.';



CREATE TABLE IF NOT EXISTS "public"."pilgrims" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "auth_user_id" "uuid",
    "organisatie_id" "uuid" NOT NULL,
    "voornaam" "text" NOT NULL,
    "achternaam" "text" NOT NULL,
    "geboortedatum" "date" NOT NULL,
    "nationaliteit" "text",
    "geslacht" "text",
    "voorkeurstaal" "text" NOT NULL,
    "profielfoto_url" "text",
    "email" "text",
    "mobiel" "text",
    "adres" "text" NOT NULL,
    "postcode" "text" NOT NULL,
    "woonplaats" "text" NOT NULL,
    "noodcontact_relatie" "text",
    "noodcontact_naam" "text",
    "noodcontact_mobiel" "text",
    "paspoortnummer" "text",
    "paspoort_vervaldatum" "date",
    "visum_status" "text",
    "visum_vervaldatum" "date",
    "medische_aandoeningen" "text",
    "registratiedatum" "date" DEFAULT CURRENT_DATE NOT NULL,
    "laatste_interactie_datum" "date",
    "voorkeursmethode_contact" "text",
    "verificatiestatus_documenten" "text" DEFAULT 'Incompleet'::"text" NOT NULL,
    "appversie" "text" DEFAULT '1.0.1'::"text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "rolstoel" boolean DEFAULT false,
    "search_text" "text" GENERATED ALWAYS AS ("lower"(((((((COALESCE("voornaam", ''::"text") || ' '::"text") || COALESCE("achternaam", ''::"text")) || ' '::"text") || COALESCE("email", ''::"text")) || ' '::"text") || COALESCE("mobiel", ''::"text")))) STORED,
    CONSTRAINT "pilgrims_geslacht_check" CHECK (("geslacht" = ANY (ARRAY['man'::"text", 'vrouw'::"text"]))),
    CONSTRAINT "pilgrims_verificatiestatus_documenten_check" CHECK (("verificatiestatus_documenten" = ANY (ARRAY['Compleet'::"text", 'Incompleet'::"text"]))),
    CONSTRAINT "pilgrims_visum_status_check" CHECK (("visum_status" = ANY (ARRAY['Geldig'::"text", 'Verlopen'::"text", 'Aangevraagd'::"text", 'Nog aanvragen'::"text"])))
);


ALTER TABLE "public"."pilgrims" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."room_assignments" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "room_availability_id" "uuid" NOT NULL,
    "pilgrim_id" "uuid" NOT NULL,
    "assigned_at" timestamp with time zone DEFAULT "now"(),
    "assigned_by" "uuid"
);


ALTER TABLE "public"."room_assignments" OWNER TO "postgres";


COMMENT ON TABLE "public"."room_assignments" IS 'Table to store room assignments for pilgrims';



COMMENT ON COLUMN "public"."room_assignments"."room_availability_id" IS 'Foreign key to room_availability table';



COMMENT ON COLUMN "public"."room_assignments"."pilgrim_id" IS 'Foreign key to pilgrims table';



COMMENT ON COLUMN "public"."room_assignments"."assigned_by" IS 'User who made the assignment';



CREATE TABLE IF NOT EXISTS "public"."room_availability" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "accommodation_id" "uuid" NOT NULL,
    "room_number" character varying(20) NOT NULL,
    "room_type" character varying(50) NOT NULL,
    "max_occupancy" integer DEFAULT 1 NOT NULL,
    "is_available" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "gender_type" character varying(10),
    CONSTRAINT "room_availability_gender_type_check" CHECK ((("gender_type")::"text" = ANY ((ARRAY['Man'::character varying, 'Vrouw'::character varying, 'Gemengd'::character varying])::"text"[])))
);


ALTER TABLE "public"."room_availability" OWNER TO "postgres";


COMMENT ON TABLE "public"."room_availability" IS 'Table to store room availability information for accommodations';



COMMENT ON COLUMN "public"."room_availability"."accommodation_id" IS 'Foreign key to trip_accommodations table';



COMMENT ON COLUMN "public"."room_availability"."room_number" IS 'Room number or identifier';



COMMENT ON COLUMN "public"."room_availability"."room_type" IS 'Type of room (Single, Double, Triple, Quad)';



COMMENT ON COLUMN "public"."room_availability"."max_occupancy" IS 'Maximum number of people that can stay in this room';



COMMENT ON COLUMN "public"."room_availability"."gender_type" IS 'Gender type of the room (Man, Vrouw, Gemengd)';



CREATE TABLE IF NOT EXISTS "public"."room_type_counts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "accommodation_id" "uuid" NOT NULL,
    "room_type" character varying(50) NOT NULL,
    "count" integer DEFAULT 0 NOT NULL,
    "remarks" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "price_per_person" numeric,
    "is_bookable" boolean DEFAULT true,
    "price_label" "text",
    "description_1" "text",
    "description_2" "text",
    "description_3" "text",
    CONSTRAINT "room_type_counts_count_non_negative" CHECK (("count" >= 0)),
    CONSTRAINT "room_type_counts_price_per_person_non_negative" CHECK ((("price_per_person" IS NULL) OR ("price_per_person" >= (0)::numeric)))
);


ALTER TABLE "public"."room_type_counts" OWNER TO "postgres";


COMMENT ON TABLE "public"."room_type_counts" IS 'Table to store room type counts per accommodation';



COMMENT ON COLUMN "public"."room_type_counts"."accommodation_id" IS 'Foreign key to trip_accommodations table';



COMMENT ON COLUMN "public"."room_type_counts"."room_type" IS 'Type of room (2-persoons, 3-persoons, 4-persoons)';



COMMENT ON COLUMN "public"."room_type_counts"."count" IS 'Number of rooms of this type available';



COMMENT ON COLUMN "public"."room_type_counts"."remarks" IS 'Optional remarks for this room type';



COMMENT ON COLUMN "public"."room_type_counts"."description_1" IS 'Eerste regel tekst op boekingskaart (bijv: "Incl. ontbijt")';



COMMENT ON COLUMN "public"."room_type_counts"."description_2" IS 'Tweede regel tekst op boekingskaart';



COMMENT ON COLUMN "public"."room_type_counts"."description_3" IS 'Derde regel tekst op boekingskaart';



CREATE TABLE IF NOT EXISTS "public"."stripe_event_log" (
    "id" "text" NOT NULL,
    "booking_id" "uuid",
    "event_type" "text" NOT NULL,
    "received_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "processed_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."stripe_event_log" OWNER TO "postgres";


COMMENT ON TABLE "public"."stripe_event_log" IS 'Stores processed Stripe webhook events for idempotency. Prevents duplicate processing of the same event.';



COMMENT ON COLUMN "public"."stripe_event_log"."id" IS 'Stripe event ID (primary key). Used to check if event has already been processed.';



COMMENT ON COLUMN "public"."stripe_event_log"."booking_id" IS 'Booking ID associated with this event (nullable, as not all events have a booking).';



COMMENT ON COLUMN "public"."stripe_event_log"."event_type" IS 'Stripe event type (e.g., checkout.session.completed, payment_intent.payment_failed).';



COMMENT ON COLUMN "public"."stripe_event_log"."received_at" IS 'Timestamp when event was first received.';



COMMENT ON COLUMN "public"."stripe_event_log"."processed_at" IS 'Timestamp when event was successfully processed.';



CREATE TABLE IF NOT EXISTS "public"."subscription_plans" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "naam" character varying(50) NOT NULL,
    "prijs" numeric(10,2) NOT NULL,
    "organisatoren" integer NOT NULL,
    "actieve_reizen" integer NOT NULL,
    "email_support" character varying(100) NOT NULL,
    "support_24_7" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "price_per_pax" numeric(10,2) DEFAULT 0 NOT NULL
);


ALTER TABLE "public"."subscription_plans" OWNER TO "postgres";


COMMENT ON COLUMN "public"."subscription_plans"."price_per_pax" IS 'Standaard prijs per pelgrim voor dit abonnement. Wordt gebruikt als custom_price_per_pax niet is ingesteld voor een organisatie.';



CREATE TABLE IF NOT EXISTS "public"."survey_answers" (
    "id" integer NOT NULL,
    "submission_id" "uuid" NOT NULL,
    "question_id" integer NOT NULL,
    "rating_value" integer,
    "text_value" "text"
);


ALTER TABLE "public"."survey_answers" OWNER TO "postgres";


CREATE SEQUENCE IF NOT EXISTS "public"."survey_answers_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."survey_answers_id_seq" OWNER TO "postgres";


ALTER SEQUENCE "public"."survey_answers_id_seq" OWNED BY "public"."survey_answers"."id";



CREATE TABLE IF NOT EXISTS "public"."survey_questions" (
    "id" integer NOT NULL,
    "question_text" "text" NOT NULL,
    "question_type" "text" NOT NULL,
    "is_mandatory" boolean DEFAULT true,
    "sort_order" integer NOT NULL,
    "is_active" boolean DEFAULT true,
    "category" "text"
);


ALTER TABLE "public"."survey_questions" OWNER TO "postgres";


CREATE SEQUENCE IF NOT EXISTS "public"."survey_questions_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."survey_questions_id_seq" OWNER TO "postgres";


ALTER SEQUENCE "public"."survey_questions_id_seq" OWNED BY "public"."survey_questions"."id";



CREATE TABLE IF NOT EXISTS "public"."survey_submissions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "trip_id" "uuid" NOT NULL,
    "submitted_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."survey_submissions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."trip_accommodations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "trip_id" "uuid" NOT NULL,
    "city" "text" NOT NULL,
    "hotel_name" "text" NOT NULL,
    "check_in_date" "date" NOT NULL,
    "check_out_date" "date" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "check_in_time" time without time zone,
    "check_out_time" time without time zone
);


ALTER TABLE "public"."trip_accommodations" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."trip_booking_settings" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "trip_id" "uuid" NOT NULL,
    "use_organisation_branding" boolean DEFAULT true,
    "persons_config_override" "jsonb",
    "roomtypes_config_override" "jsonb",
    "extras_config_override" "jsonb",
    "deposit_enabled" boolean,
    "deposit_percentage" integer,
    "payment_providers" "jsonb",
    "modal_config_override" "jsonb",
    "longinfo_override" "text",
    "faq" "jsonb",
    "enable_booking_url" boolean DEFAULT false,
    "trip_is_bookable" boolean DEFAULT true,
    "is_sold_out" boolean DEFAULT false,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."trip_booking_settings" OWNER TO "postgres";


COMMENT ON COLUMN "public"."trip_booking_settings"."payment_providers" IS 'Trip-specific payment providers (iDEAL, Bancontact, etc.) override. JSONB format. Takes precedence over organization default.';



CREATE TABLE IF NOT EXISTS "public"."trip_flights" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "trip_id" "uuid" NOT NULL,
    "flight_type" "text" NOT NULL,
    "airline" "text" NOT NULL,
    "flight_number" "text" NOT NULL,
    "departure_time" time without time zone NOT NULL,
    "departure_airport" "text" NOT NULL,
    "arrival_airport" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "arrival_time" time without time zone,
    "connection_type" "text" DEFAULT 'direct'::"text",
    "leg_order" integer DEFAULT 1 NOT NULL,
    CONSTRAINT "trip_flights_connection_type_check" CHECK (("connection_type" = ANY (ARRAY['direct'::"text", 'met_overstap'::"text"])))
);


ALTER TABLE "public"."trip_flights" OWNER TO "postgres";


COMMENT ON COLUMN "public"."trip_flights"."leg_order" IS 'Order of flight segment within a trip and flight type (1 = first segment, 2 = second segment, etc.)';



CREATE TABLE IF NOT EXISTS "public"."trip_pilgrims" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "trip_id" "uuid" NOT NULL,
    "pilgrim_id" "uuid" NOT NULL,
    "groep_naam" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "booking_number" character varying(50),
    "co_bookers_together" boolean DEFAULT true,
    "room_type_booked" character varying(20),
    "extra_care" boolean DEFAULT false,
    CONSTRAINT "trip_pilgrims_room_type_booked_check" CHECK ((("room_type_booked")::"text" = ANY ((ARRAY['1-persoons'::character varying, '2-persoons'::character varying, '3-persoons'::character varying, '4-persoons'::character varying])::"text"[])))
);


ALTER TABLE "public"."trip_pilgrims" OWNER TO "postgres";


COMMENT ON TABLE "public"."trip_pilgrims" IS 'Junction table linking pilgrims to trips';



COMMENT ON COLUMN "public"."trip_pilgrims"."booking_number" IS 'Booking number linking co-bookers together';



COMMENT ON COLUMN "public"."trip_pilgrims"."co_bookers_together" IS 'Whether co-bookers should be placed together in rooms';



COMMENT ON COLUMN "public"."trip_pilgrims"."room_type_booked" IS 'The room type booked by this pilgrim (1-persoons, 2-persoons, 3-persoons, 4-persoons)';



CREATE TABLE IF NOT EXISTS "public"."trip_settings" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organisatie_id" "uuid" NOT NULL,
    "max_groepsgrootte" integer DEFAULT 15 NOT NULL,
    "pushbericht_reisschema_wijziging" boolean DEFAULT true,
    "toon_reisschema_dagen_voor_vertrek" integer DEFAULT 7,
    "stuur_survey_dagen_na_reis" integer DEFAULT 1,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "auto_deactiveer_pelgrims_dagen_na_reis" integer DEFAULT 14
);


ALTER TABLE "public"."trip_settings" OWNER TO "postgres";


COMMENT ON COLUMN "public"."trip_settings"."auto_deactiveer_pelgrims_dagen_na_reis" IS 'Standaard aantal dagen na einddatum dat pelgrims automatisch worden gedeactiveerd voor nieuwe reizen. Default: 14 dagen.';



CREATE TABLE IF NOT EXISTS "public"."trip_transport" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "trip_id" "uuid" NOT NULL,
    "route_name" "text" NOT NULL,
    "transport_type" "text" NOT NULL,
    "transport_date" "date" NOT NULL,
    "transport_time" time without time zone NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."trip_transport" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."trips" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organisatie_id" "uuid" NOT NULL,
    "reisnaam" "text" NOT NULL,
    "reiscode" "text" NOT NULL,
    "aantal_dagen" integer NOT NULL,
    "status" "text" DEFAULT 'gepland'::"text" NOT NULL,
    "startdatum" "date" NOT NULL,
    "einddatum" "date" NOT NULL,
    "beschrijving" "text",
    "groepen_count" integer DEFAULT 0,
    "pelgrims_count" integer DEFAULT 0,
    "begeleiders_info" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "begeleider_id" "uuid",
    "aantal_steden" integer DEFAULT 2,
    "max_groepsgrootte" integer,
    "reis_publiceren_op_site" boolean DEFAULT true,
    "pushbericht_reisschema_wijziging" boolean DEFAULT true,
    "toon_reisschema_dagen_voor_vertrek" integer DEFAULT 7,
    "stuur_survey_dagen_na_reis" integer DEFAULT 1,
    "auto_deactiveer_pelgrims_dagen_na_reis" integer DEFAULT 14,
    "slug" "text"
);


ALTER TABLE "public"."trips" OWNER TO "postgres";


COMMENT ON COLUMN "public"."trips"."auto_deactiveer_pelgrims_dagen_na_reis" IS 'Aantal dagen na einddatum van reis dat pelgrims automatisch worden gedeactiveerd. Default: 14 dagen.';



COMMENT ON COLUMN "public"."trips"."slug" IS 'URL-friendly identifier for trip, auto-generated from reisnaam';



CREATE TABLE IF NOT EXISTS "public"."umrah_steps" (
    "id" bigint NOT NULL,
    "step_number" integer NOT NULL,
    "title" "text" NOT NULL,
    "subtitle" "text",
    "content" "jsonb" NOT NULL
);


ALTER TABLE "public"."umrah_steps" OWNER TO "postgres";


ALTER TABLE "public"."umrah_steps" ALTER COLUMN "id" ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME "public"."umrah_steps_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."unassigned_pilgrim_reasons" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "pilgrim_id" "uuid" NOT NULL,
    "accommodation_id" "uuid" NOT NULL,
    "reason" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "created_by" "uuid",
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."unassigned_pilgrim_reasons" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."user_dua_favorites" (
    "id" bigint NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "user_id" "uuid" NOT NULL,
    "dua_id" bigint NOT NULL
);


ALTER TABLE "public"."user_dua_favorites" OWNER TO "postgres";


ALTER TABLE "public"."user_dua_favorites" ALTER COLUMN "id" ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME "public"."user_dua_favorites_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."user_dua_topics" (
    "id" bigint NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "user_id" "uuid" NOT NULL,
    "topic" "text" NOT NULL,
    "notes" "text",
    "is_completed" boolean DEFAULT false
);


ALTER TABLE "public"."user_dua_topics" OWNER TO "postgres";


ALTER TABLE "public"."user_dua_topics" ALTER COLUMN "id" ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME "public"."user_dua_topics_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."user_fcm_tokens" (
    "user_id" "uuid" NOT NULL,
    "fcm_token" "text" NOT NULL,
    "last_updated" timestamp with time zone DEFAULT "now"(),
    "active_org_id" "uuid",
    "active_role" "text"
);


ALTER TABLE "public"."user_fcm_tokens" OWNER TO "postgres";


ALTER TABLE ONLY "public"."backup_metadata" ALTER COLUMN "backup_id" SET DEFAULT "nextval"('"public"."backup_metadata_backup_id_seq"'::"regclass");



ALTER TABLE ONLY "public"."survey_answers" ALTER COLUMN "id" SET DEFAULT "nextval"('"public"."survey_answers_id_seq"'::"regclass");



ALTER TABLE ONLY "public"."survey_questions" ALTER COLUMN "id" SET DEFAULT "nextval"('"public"."survey_questions_id_seq"'::"regclass");



ALTER TABLE ONLY "public"."activiteiten"
    ADD CONSTRAINT "activiteiten_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."activity_responses"
    ADD CONSTRAINT "activity_responses_activity_id_pilgrim_id_key" UNIQUE ("activity_id", "pilgrim_id");



ALTER TABLE ONLY "public"."activity_responses"
    ADD CONSTRAINT "activity_responses_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."admin_whitelist"
    ADD CONSTRAINT "admin_whitelist_auth_user_id_key" UNIQUE ("auth_user_id");



ALTER TABLE ONLY "public"."admin_whitelist"
    ADD CONSTRAINT "admin_whitelist_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."app_notifications"
    ADD CONSTRAINT "app_notifications_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."backup_metadata"
    ADD CONSTRAINT "backup_metadata_pkey" PRIMARY KEY ("backup_id");



ALTER TABLE ONLY "public"."booking_analytics_events"
    ADD CONSTRAINT "booking_analytics_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."booking_completion_tokens"
    ADD CONSTRAINT "booking_completion_tokens_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."booking_completion_tokens"
    ADD CONSTRAINT "booking_completion_tokens_token_key" UNIQUE ("token");



ALTER TABLE ONLY "public"."booking_notes"
    ADD CONSTRAINT "booking_notes_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."booking_payments"
    ADD CONSTRAINT "booking_payments_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."booking_pilgrims"
    ADD CONSTRAINT "booking_pilgrims_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."bookings"
    ADD CONSTRAINT "bookings_booking_number_key" UNIQUE ("booking_number");



ALTER TABLE ONLY "public"."bookings"
    ADD CONSTRAINT "bookings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."discount_code_trips"
    ADD CONSTRAINT "discount_code_trips_pkey" PRIMARY KEY ("discount_code_id", "trip_id");



ALTER TABLE ONLY "public"."discount_codes"
    ADD CONSTRAINT "discount_codes_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."duas"
    ADD CONSTRAINT "duas_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."group_pilgrims"
    ADD CONSTRAINT "group_pilgrims_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."groups"
    ADD CONSTRAINT "groups_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."groups"
    ADD CONSTRAINT "groups_trip_id_group_name_key" UNIQUE ("trip_id", "group_name");



ALTER TABLE ONLY "public"."guide_documents"
    ADD CONSTRAINT "guide_documents_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."guide_travels"
    ADD CONSTRAINT "guide_travels_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."guides"
    ADD CONSTRAINT "guides_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."invoices"
    ADD CONSTRAINT "invoices_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."mail_logs"
    ADD CONSTRAINT "mail_logs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."org_alerts"
    ADD CONSTRAINT "org_alerts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."organisaties"
    ADD CONSTRAINT "organisaties_email_key" UNIQUE ("email");



ALTER TABLE ONLY "public"."organisaties"
    ADD CONSTRAINT "organisaties_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."organisaties"
    ADD CONSTRAINT "organisaties_slug_key" UNIQUE ("slug");



ALTER TABLE ONLY "public"."organisation_sequences"
    ADD CONSTRAINT "organisation_sequences_organisatie_id_key" PRIMARY KEY ("organisatie_id");



ALTER TABLE ONLY "public"."organization_booking_settings"
    ADD CONSTRAINT "organization_booking_settings_organisatie_id_key" UNIQUE ("organisatie_id");



ALTER TABLE ONLY "public"."organization_booking_settings"
    ADD CONSTRAINT "organization_booking_settings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."organization_invoice_payments"
    ADD CONSTRAINT "organization_invoice_payments_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."organization_invoice_payments"
    ADD CONSTRAINT "organization_invoice_payments_unique" UNIQUE ("organisation_id", "month", "year");



ALTER TABLE ONLY "public"."organization_invoice_sequences"
    ADD CONSTRAINT "organization_invoice_sequences_pkey" PRIMARY KEY ("organization_id", "year");



ALTER TABLE ONLY "public"."organization_subscriptions"
    ADD CONSTRAINT "organization_subscriptions_organisatie_id_plan_id_start_dat_key" UNIQUE ("organisatie_id", "plan_id", "start_datum");



ALTER TABLE ONLY "public"."organization_subscriptions"
    ADD CONSTRAINT "organization_subscriptions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."pilgrim_documents"
    ADD CONSTRAINT "pilgrim_documents_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."pilgrim_notes"
    ADD CONSTRAINT "pilgrim_notes_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."pilgrim_relationships"
    ADD CONSTRAINT "pilgrim_relationships_pilgrim_id_related_pilgrim_id_trip_id_key" UNIQUE ("pilgrim_id", "related_pilgrim_id", "trip_id");



ALTER TABLE ONLY "public"."pilgrim_relationships"
    ADD CONSTRAINT "pilgrim_relationships_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."pilgrim_status_updates_log"
    ADD CONSTRAINT "pilgrim_status_updates_log_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."pilgrims"
    ADD CONSTRAINT "pilgrims_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."room_assignments"
    ADD CONSTRAINT "room_assignments_pilgrim_id_room_availability_id_key" UNIQUE ("pilgrim_id", "room_availability_id");



ALTER TABLE ONLY "public"."room_assignments"
    ADD CONSTRAINT "room_assignments_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."room_availability"
    ADD CONSTRAINT "room_availability_accommodation_id_room_number_key" UNIQUE ("accommodation_id", "room_number");



ALTER TABLE ONLY "public"."room_availability"
    ADD CONSTRAINT "room_availability_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."room_type_counts"
    ADD CONSTRAINT "room_type_counts_accommodation_id_room_type_key" UNIQUE ("accommodation_id", "room_type");



ALTER TABLE ONLY "public"."room_type_counts"
    ADD CONSTRAINT "room_type_counts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."stripe_event_log"
    ADD CONSTRAINT "stripe_event_log_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."subscription_plans"
    ADD CONSTRAINT "subscription_plans_naam_key" UNIQUE ("naam");



ALTER TABLE ONLY "public"."subscription_plans"
    ADD CONSTRAINT "subscription_plans_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."survey_answers"
    ADD CONSTRAINT "survey_answers_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."survey_questions"
    ADD CONSTRAINT "survey_questions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."survey_submissions"
    ADD CONSTRAINT "survey_submissions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."survey_submissions"
    ADD CONSTRAINT "survey_submissions_user_id_trip_id_key" UNIQUE ("user_id", "trip_id");



ALTER TABLE ONLY "public"."trip_accommodations"
    ADD CONSTRAINT "trip_accommodations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."trip_booking_settings"
    ADD CONSTRAINT "trip_booking_settings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."trip_booking_settings"
    ADD CONSTRAINT "trip_booking_settings_trip_id_key" UNIQUE ("trip_id");



ALTER TABLE ONLY "public"."trip_flights"
    ADD CONSTRAINT "trip_flights_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."trip_pilgrims"
    ADD CONSTRAINT "trip_pilgrims_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."trip_pilgrims"
    ADD CONSTRAINT "trip_pilgrims_trip_id_pilgrim_id_key" UNIQUE ("trip_id", "pilgrim_id");



ALTER TABLE ONLY "public"."trip_settings"
    ADD CONSTRAINT "trip_settings_organisatie_id_key" UNIQUE ("organisatie_id");



ALTER TABLE ONLY "public"."trip_settings"
    ADD CONSTRAINT "trip_settings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."trip_transport"
    ADD CONSTRAINT "trip_transport_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."trips"
    ADD CONSTRAINT "trips_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."trips"
    ADD CONSTRAINT "trips_reiscode_key" UNIQUE ("reiscode");



ALTER TABLE ONLY "public"."trips"
    ADD CONSTRAINT "trips_slug_key" UNIQUE ("slug");



ALTER TABLE ONLY "public"."umrah_steps"
    ADD CONSTRAINT "umrah_steps_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."unassigned_pilgrim_reasons"
    ADD CONSTRAINT "unassigned_pilgrim_reasons_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."trip_flights"
    ADD CONSTRAINT "unique_leg_order_per_trip_type" UNIQUE ("trip_id", "flight_type", "leg_order");



ALTER TABLE ONLY "public"."group_pilgrims"
    ADD CONSTRAINT "unique_pilgrim_per_trip_group" UNIQUE ("trip_id", "pilgrim_id");



ALTER TABLE ONLY "public"."user_dua_favorites"
    ADD CONSTRAINT "user_dua_favorites_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_dua_favorites"
    ADD CONSTRAINT "user_dua_favorites_user_id_dua_id_key" UNIQUE ("user_id", "dua_id");



ALTER TABLE ONLY "public"."user_dua_topics"
    ADD CONSTRAINT "user_dua_topics_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_fcm_tokens"
    ADD CONSTRAINT "user_fcm_tokens_pkey" PRIMARY KEY ("user_id", "fcm_token");



ALTER TABLE ONLY "public"."users"
    ADD CONSTRAINT "users_pkey" PRIMARY KEY ("id");



CREATE INDEX "idx_activiteiten_datum" ON "public"."activiteiten" USING "btree" ("datum");



CREATE INDEX "idx_activiteiten_datum_tijd" ON "public"."activiteiten" USING "btree" ("datum", "tijd");



CREATE INDEX "idx_activiteiten_is_manual" ON "public"."activiteiten" USING "btree" ("is_manual");



CREATE INDEX "idx_activiteiten_reis_id" ON "public"."activiteiten" USING "btree" ("reis_id");



CREATE INDEX "idx_activity_responses_activity_id" ON "public"."activity_responses" USING "btree" ("activity_id");



CREATE INDEX "idx_activity_responses_pilgrim_id" ON "public"."activity_responses" USING "btree" ("pilgrim_id");



CREATE INDEX "idx_admin_whitelist_auth_user_id" ON "public"."admin_whitelist" USING "btree" ("auth_user_id");



CREATE INDEX "idx_admin_whitelist_email" ON "public"."admin_whitelist" USING "btree" ("email");



CREATE INDEX "idx_analytics_event_type" ON "public"."booking_analytics_events" USING "btree" ("event_type");



CREATE INDEX "idx_analytics_session" ON "public"."booking_analytics_events" USING "btree" ("session_id");



CREATE INDEX "idx_analytics_trip_date" ON "public"."booking_analytics_events" USING "btree" ("trip_id", "created_at");



CREATE INDEX "idx_booking_analytics_events_created_at" ON "public"."booking_analytics_events" USING "btree" ("created_at");



CREATE INDEX "idx_booking_analytics_events_event_type" ON "public"."booking_analytics_events" USING "btree" ("event_type");



CREATE INDEX "idx_booking_analytics_events_session_id" ON "public"."booking_analytics_events" USING "btree" ("session_id");



CREATE INDEX "idx_booking_analytics_events_trip_id" ON "public"."booking_analytics_events" USING "btree" ("trip_id");



CREATE INDEX "idx_booking_analytics_events_trip_session" ON "public"."booking_analytics_events" USING "btree" ("trip_id", "session_id");



CREATE INDEX "idx_booking_completion_tokens_booking_id" ON "public"."booking_completion_tokens" USING "btree" ("booking_id");



CREATE INDEX "idx_booking_completion_tokens_expires_at" ON "public"."booking_completion_tokens" USING "btree" ("expires_at");



CREATE INDEX "idx_booking_completion_tokens_reminders" ON "public"."booking_completion_tokens" USING "btree" ("expires_at", "created_at", "used_at") WHERE ("used_at" IS NULL);



CREATE INDEX "idx_booking_completion_tokens_token" ON "public"."booking_completion_tokens" USING "btree" ("token");



CREATE INDEX "idx_booking_completion_tokens_used_at" ON "public"."booking_completion_tokens" USING "btree" ("used_at") WHERE ("used_at" IS NULL);



CREATE INDEX "idx_booking_notes_attachments" ON "public"."booking_notes" USING "gin" ("attachments");



CREATE INDEX "idx_booking_notes_booking_id" ON "public"."booking_notes" USING "btree" ("booking_id");



CREATE INDEX "idx_booking_notes_user_id" ON "public"."booking_notes" USING "btree" ("user_id");



CREATE INDEX "idx_booking_payments_booking_id" ON "public"."booking_payments" USING "btree" ("booking_id");



CREATE INDEX "idx_booking_payments_payment_type" ON "public"."booking_payments" USING "btree" ("payment_type");



CREATE INDEX "idx_booking_payments_stripe_checkout_session_id" ON "public"."booking_payments" USING "btree" ("stripe_checkout_session_id");



CREATE INDEX "idx_booking_payments_stripe_payment_intent_id" ON "public"."booking_payments" USING "btree" ("stripe_payment_intent_id");



CREATE INDEX "idx_booking_pilgrims_booking_id" ON "public"."booking_pilgrims" USING "btree" ("booking_id");



CREATE INDEX "idx_booking_pilgrims_booking_id_null_pilgrim" ON "public"."booking_pilgrims" USING "btree" ("booking_id") WHERE ("pilgrim_id" IS NULL);



COMMENT ON INDEX "public"."idx_booking_pilgrims_booking_id_null_pilgrim" IS 'Partial index for finding open pilgrims (without pilgrim_id) in booking-complete flow';



CREATE INDEX "idx_booking_pilgrims_booking_id_type" ON "public"."booking_pilgrims" USING "btree" ("booking_id", "type");



COMMENT ON INDEX "public"."idx_booking_pilgrims_booking_id_type" IS 'Composite index for finding main booker or additional pilgrims by booking_id and type';



CREATE INDEX "idx_booking_pilgrims_pilgrim_id" ON "public"."booking_pilgrims" USING "btree" ("pilgrim_id");



CREATE INDEX "idx_bookings_booking_number" ON "public"."bookings" USING "btree" ("booking_number");



CREATE INDEX "idx_bookings_booking_status" ON "public"."bookings" USING "btree" ("booking_status");



CREATE INDEX "idx_bookings_created_at_desc" ON "public"."bookings" USING "btree" ("created_at" DESC);



CREATE INDEX "idx_bookings_id_version" ON "public"."bookings" USING "btree" ("id", "version");



CREATE INDEX "idx_bookings_main_pilgrim_id" ON "public"."bookings" USING "btree" ("main_pilgrim_id");



CREATE INDEX "idx_bookings_org_status_composite" ON "public"."bookings" USING "btree" ("organisation_id", "booking_status", "payment_status", "created_at" DESC);



COMMENT ON INDEX "public"."idx_bookings_org_status_composite" IS 'Composite index for organizer bookings list queries with status filters and sorting';



CREATE INDEX "idx_bookings_organisation_id" ON "public"."bookings" USING "btree" ("organisation_id");



CREATE INDEX "idx_bookings_payment_reminder_sent" ON "public"."bookings" USING "btree" ("payment_reminder_sent", "booking_status", "payment_status") WHERE (("payment_reminder_sent" = false) AND ("booking_status" = 'confirmed'::"text"));



CREATE INDEX "idx_bookings_payment_status" ON "public"."bookings" USING "btree" ("payment_status");



CREATE INDEX "idx_bookings_trip_id" ON "public"."bookings" USING "btree" ("trip_id");



CREATE INDEX "idx_bookings_trip_status_composite" ON "public"."bookings" USING "btree" ("trip_id", "booking_status", "payment_status");



CREATE INDEX "idx_fcm_tokens_active_org" ON "public"."user_fcm_tokens" USING "btree" ("active_org_id");



CREATE INDEX "idx_group_pilgrims_group_id" ON "public"."group_pilgrims" USING "btree" ("group_id");



CREATE INDEX "idx_group_pilgrims_pilgrim_id" ON "public"."group_pilgrims" USING "btree" ("pilgrim_id");



CREATE INDEX "idx_groups_guide_id" ON "public"."groups" USING "btree" ("guide_id");



CREATE INDEX "idx_groups_trip_id" ON "public"."groups" USING "btree" ("trip_id");



CREATE INDEX "idx_guide_documents_document_type" ON "public"."guide_documents" USING "btree" ("document_type");



CREATE INDEX "idx_guide_documents_guide_id" ON "public"."guide_documents" USING "btree" ("guide_id");



CREATE INDEX "idx_guide_travels_guide_id" ON "public"."guide_travels" USING "btree" ("guide_id");



CREATE INDEX "idx_guide_travels_travel_date" ON "public"."guide_travels" USING "btree" ("travel_date");



CREATE INDEX "idx_guide_travels_travel_status" ON "public"."guide_travels" USING "btree" ("travel_status");



CREATE INDEX "idx_guides_auth_user_id" ON "public"."guides" USING "btree" ("auth_user_id");



CREATE INDEX "idx_guides_documenten_verificatiestatus" ON "public"."guides" USING "btree" ("documenten_verificatiestatus");



CREATE INDEX "idx_guides_email" ON "public"."guides" USING "btree" ("email");



CREATE INDEX "idx_guides_geboortedatum" ON "public"."guides" USING "btree" ("geboortedatum");



CREATE INDEX "idx_guides_groep_id" ON "public"."guides" USING "btree" ("groep_id");



CREATE INDEX "idx_guides_nationaliteit" ON "public"."guides" USING "btree" ("nationaliteit");



CREATE INDEX "idx_guides_org_auth" ON "public"."guides" USING "btree" ("organisatie_id", "auth_user_id");



CREATE INDEX "idx_guides_organisatie_id" ON "public"."guides" USING "btree" ("organisatie_id");



CREATE INDEX "idx_guides_paspoortnummer" ON "public"."guides" USING "btree" ("paspoortnummer");



CREATE INDEX "idx_invoices_booking_id" ON "public"."invoices" USING "btree" ("booking_id");



CREATE INDEX "idx_invoices_invoice_number" ON "public"."invoices" USING "btree" ("invoice_number");



CREATE INDEX "idx_invoices_type" ON "public"."invoices" USING "btree" ("type");



CREATE INDEX "idx_mail_logs_booking_id" ON "public"."mail_logs" USING "btree" ("booking_id");



CREATE INDEX "idx_mail_logs_email" ON "public"."mail_logs" USING "btree" ("recipient_email");



CREATE INDEX "idx_mail_logs_organisation_id" ON "public"."mail_logs" USING "btree" ("organisation_id");



CREATE INDEX "idx_mail_logs_pilgrim_id" ON "public"."mail_logs" USING "btree" ("pilgrim_id");



CREATE INDEX "idx_org_alerts_active" ON "public"."org_alerts" USING "btree" ("organisatie_id", "is_resolved");



CREATE INDEX "idx_org_alerts_dedup" ON "public"."org_alerts" USING "btree" ("organisatie_id", "trip_id", "booking_id", "pilgrim_id", "title");



CREATE INDEX "idx_org_alerts_resolved_at" ON "public"."org_alerts" USING "btree" ("resolved_at");



CREATE INDEX "idx_organisaties_bedrijfsnaam_status" ON "public"."organisaties" USING "btree" ("lower"("bedrijfsnaam"), "status") WHERE ("status" = 'actief'::"text");



CREATE INDEX "idx_organisaties_email" ON "public"."organisaties" USING "btree" ("email");



CREATE INDEX "idx_organisaties_slug_status" ON "public"."organisaties" USING "btree" ("slug", "status") WHERE ("status" = 'actief'::"text");



COMMENT ON INDEX "public"."idx_organisaties_slug_status" IS 'Composite index for slug-based organisation lookup in booking-public-config';



CREATE INDEX "idx_organisaties_status" ON "public"."organisaties" USING "btree" ("status");



CREATE INDEX "idx_organisation_sequences_organisatie_id" ON "public"."organisation_sequences" USING "btree" ("organisatie_id");



CREATE INDEX "idx_organization_booking_settings_organisatie_id" ON "public"."organization_booking_settings" USING "btree" ("organisatie_id");



CREATE INDEX "idx_organization_invoice_payments_org_month_year" ON "public"."organization_invoice_payments" USING "btree" ("organisation_id", "year", "month");



CREATE INDEX "idx_organization_invoice_payments_status" ON "public"."organization_invoice_payments" USING "btree" ("status");



CREATE INDEX "idx_organization_invoice_sequences_org_year" ON "public"."organization_invoice_sequences" USING "btree" ("organization_id", "year");



CREATE INDEX "idx_organization_subscriptions_dates" ON "public"."organization_subscriptions" USING "btree" ("start_datum", "eind_datum");



CREATE INDEX "idx_organization_subscriptions_organisatie_id" ON "public"."organization_subscriptions" USING "btree" ("organisatie_id");



CREATE INDEX "idx_organization_subscriptions_plan_id" ON "public"."organization_subscriptions" USING "btree" ("plan_id");



CREATE INDEX "idx_organization_subscriptions_status" ON "public"."organization_subscriptions" USING "btree" ("status");



CREATE INDEX "idx_pilgrim_documents_pilgrim_id" ON "public"."pilgrim_documents" USING "btree" ("pilgrim_id");



CREATE INDEX "idx_pilgrim_notes_created_at" ON "public"."pilgrim_notes" USING "btree" ("created_at");



CREATE INDEX "idx_pilgrim_notes_pilgrim_id" ON "public"."pilgrim_notes" USING "btree" ("pilgrim_id");



CREATE INDEX "idx_pilgrim_notes_user_id" ON "public"."pilgrim_notes" USING "btree" ("user_id");



CREATE INDEX "idx_pilgrim_relationships_booking_number" ON "public"."pilgrim_relationships" USING "btree" ("booking_number");



CREATE INDEX "idx_pilgrim_relationships_pilgrim_id" ON "public"."pilgrim_relationships" USING "btree" ("pilgrim_id");



CREATE INDEX "idx_pilgrim_relationships_related_pilgrim_id" ON "public"."pilgrim_relationships" USING "btree" ("related_pilgrim_id");



CREATE INDEX "idx_pilgrim_relationships_trip_id" ON "public"."pilgrim_relationships" USING "btree" ("trip_id");



CREATE INDEX "idx_pilgrim_status_log_created_at" ON "public"."pilgrim_status_updates_log" USING "btree" ("created_at");



CREATE INDEX "idx_pilgrim_status_log_organisatie_id" ON "public"."pilgrim_status_updates_log" USING "btree" ("organisatie_id");



CREATE INDEX "idx_pilgrim_status_log_trip_id" ON "public"."pilgrim_status_updates_log" USING "btree" ("trip_id");



CREATE INDEX "idx_pilgrim_status_log_user_id" ON "public"."pilgrim_status_updates_log" USING "btree" ("user_id");



CREATE INDEX "idx_pilgrims_achternaam_trgm" ON "public"."pilgrims" USING "gin" ("achternaam" "public"."gin_trgm_ops");



CREATE INDEX "idx_pilgrims_auth_user_id" ON "public"."pilgrims" USING "btree" ("auth_user_id");



CREATE INDEX "idx_pilgrims_deduplication" ON "public"."pilgrims" USING "btree" ("organisatie_id", "lower"("voornaam"), "lower"("achternaam"), "geboortedatum");



CREATE INDEX "idx_pilgrims_email" ON "public"."pilgrims" USING "btree" ("email");



CREATE INDEX "idx_pilgrims_email_trgm" ON "public"."pilgrims" USING "gin" ("email" "public"."gin_trgm_ops");



CREATE INDEX "idx_pilgrims_mobiel_trgm" ON "public"."pilgrims" USING "gin" ("mobiel" "public"."gin_trgm_ops");



CREATE INDEX "idx_pilgrims_org_achternaam" ON "public"."pilgrims" USING "btree" ("organisatie_id", "achternaam");



CREATE INDEX "idx_pilgrims_org_auth" ON "public"."pilgrims" USING "btree" ("organisatie_id", "auth_user_id");



CREATE INDEX "idx_pilgrims_org_created_at_desc" ON "public"."pilgrims" USING "btree" ("organisatie_id", "created_at" DESC);



CREATE INDEX "idx_pilgrims_org_email" ON "public"."pilgrims" USING "btree" ("organisatie_id", "email");



CREATE INDEX "idx_pilgrims_org_search_composite" ON "public"."pilgrims" USING "gin" ("organisatie_id", "search_text" "public"."gin_trgm_ops");



CREATE INDEX "idx_pilgrims_org_voornaam" ON "public"."pilgrims" USING "btree" ("organisatie_id", "voornaam");



CREATE INDEX "idx_pilgrims_organisatie_email" ON "public"."pilgrims" USING "btree" ("organisatie_id", "lower"("email"));



COMMENT ON INDEX "public"."idx_pilgrims_organisatie_email" IS 'Composite index supporting unique constraint check in rpc_complete_booking_with_pilgrims';



CREATE INDEX "idx_pilgrims_organisatie_id" ON "public"."pilgrims" USING "btree" ("organisatie_id");



CREATE INDEX "idx_pilgrims_voornaam_trgm" ON "public"."pilgrims" USING "gin" ("voornaam" "public"."gin_trgm_ops");



CREATE INDEX "idx_room_assignments_pilgrim_id" ON "public"."room_assignments" USING "btree" ("pilgrim_id");



CREATE INDEX "idx_room_assignments_room_avail_id" ON "public"."room_assignments" USING "btree" ("room_availability_id");



CREATE INDEX "idx_room_assignments_room_availability_id" ON "public"."room_assignments" USING "btree" ("room_availability_id");



CREATE INDEX "idx_room_availability_accommodation_available" ON "public"."room_availability" USING "btree" ("accommodation_id", "is_available") WHERE ("is_available" = true);



CREATE INDEX "idx_room_availability_accommodation_id" ON "public"."room_availability" USING "btree" ("accommodation_id");



CREATE INDEX "idx_room_availability_gender_type" ON "public"."room_availability" USING "btree" ("gender_type");



CREATE INDEX "idx_room_availability_room_number" ON "public"."room_availability" USING "btree" ("room_number");



CREATE INDEX "idx_room_type_counts_accommodation_bookable" ON "public"."room_type_counts" USING "btree" ("accommodation_id", "is_bookable") WHERE ("is_bookable" = true);



COMMENT ON INDEX "public"."idx_room_type_counts_accommodation_bookable" IS 'Composite index for finding bookable room types by accommodation';



CREATE INDEX "idx_room_type_counts_accommodation_id" ON "public"."room_type_counts" USING "btree" ("accommodation_id");



CREATE INDEX "idx_room_type_counts_count_positive" ON "public"."room_type_counts" USING "btree" ("count") WHERE ("count" > 0);



CREATE INDEX "idx_room_type_counts_room_type" ON "public"."room_type_counts" USING "btree" ("room_type");



CREATE INDEX "idx_stripe_event_log_booking_id" ON "public"."stripe_event_log" USING "btree" ("booking_id");



CREATE INDEX "idx_stripe_event_log_event_type" ON "public"."stripe_event_log" USING "btree" ("event_type");



CREATE INDEX "idx_stripe_event_log_received_at" ON "public"."stripe_event_log" USING "btree" ("received_at");



CREATE INDEX "idx_subscription_plans_naam" ON "public"."subscription_plans" USING "btree" ("naam");



CREATE INDEX "idx_trip_accommodations_trip_id" ON "public"."trip_accommodations" USING "btree" ("trip_id");



CREATE INDEX "idx_trip_booking_settings_trip_id" ON "public"."trip_booking_settings" USING "btree" ("trip_id");



CREATE INDEX "idx_trip_flights_leg_order" ON "public"."trip_flights" USING "btree" ("trip_id", "flight_type", "leg_order");



CREATE INDEX "idx_trip_pilgrims_booking_number" ON "public"."trip_pilgrims" USING "btree" ("booking_number");



CREATE INDEX "idx_trip_pilgrims_pilgrim_id" ON "public"."trip_pilgrims" USING "btree" ("pilgrim_id");



CREATE INDEX "idx_trip_pilgrims_room_type_booked" ON "public"."trip_pilgrims" USING "btree" ("room_type_booked");



CREATE INDEX "idx_trip_pilgrims_trip_id" ON "public"."trip_pilgrims" USING "btree" ("trip_id");



CREATE INDEX "idx_trip_pilgrims_trip_pilgrim" ON "public"."trip_pilgrims" USING "btree" ("trip_id", "pilgrim_id");



COMMENT ON INDEX "public"."idx_trip_pilgrims_trip_pilgrim" IS 'Composite index supporting unique constraint check in rpc_complete_booking_with_pilgrims';



CREATE INDEX "idx_trip_settings_organisatie_id" ON "public"."trip_settings" USING "btree" ("organisatie_id");



CREATE INDEX "idx_trips_begeleider_id" ON "public"."trips" USING "btree" ("begeleider_id");



CREATE INDEX "idx_trips_reiscode_organisatie" ON "public"."trips" USING "btree" ("reiscode", "organisatie_id");



CREATE INDEX "idx_trips_slug_organisatie" ON "public"."trips" USING "btree" ("slug", "organisatie_id");



COMMENT ON INDEX "public"."idx_trips_slug_organisatie" IS 'Composite index for slug-based trip lookup in booking-public-config';



CREATE INDEX "idx_unassigned_pilgrim_reasons_accommodation_id" ON "public"."unassigned_pilgrim_reasons" USING "btree" ("accommodation_id");



CREATE INDEX "idx_unassigned_pilgrim_reasons_created_at" ON "public"."unassigned_pilgrim_reasons" USING "btree" ("created_at");



CREATE INDEX "idx_unassigned_pilgrim_reasons_pilgrim_id" ON "public"."unassigned_pilgrim_reasons" USING "btree" ("pilgrim_id");



CREATE INDEX "idx_users_auth_user_id" ON "public"."users" USING "btree" ("auth_user_id");



CREATE INDEX "idx_users_created_by" ON "public"."users" USING "btree" ("created_by");



CREATE INDEX "idx_users_email" ON "public"."users" USING "btree" ("email");



CREATE INDEX "idx_users_mobiel" ON "public"."users" USING "btree" ("mobiel");



CREATE INDEX "idx_users_org_auth" ON "public"."users" USING "btree" ("organisatie_id", "auth_user_id");



CREATE INDEX "idx_users_organisatie_id" ON "public"."users" USING "btree" ("organisatie_id");



CREATE INDEX "idx_users_status" ON "public"."users" USING "btree" ("status");



CREATE UNIQUE INDEX "unique_guide_email_per_org" ON "public"."guides" USING "btree" ("organisatie_id", "lower"(("email")::"text"));



CREATE UNIQUE INDEX "unique_pilgrim_email_per_org" ON "public"."pilgrims" USING "btree" ("organisatie_id", "lower"("email"));



CREATE UNIQUE INDEX "unique_user_email_per_org" ON "public"."users" USING "btree" ("organisatie_id", "lower"("email"));



CREATE INDEX "users_role_gin_idx" ON "public"."users" USING "gin" ("role");



CREATE OR REPLACE TRIGGER "after_delete_cleanup_specific_auth_user" AFTER DELETE ON "public"."users" FOR EACH ROW EXECUTE FUNCTION "public"."trigger_cleanup_specific_auth_user"();



CREATE OR REPLACE TRIGGER "invoices_updated_at_trigger" BEFORE UPDATE ON "public"."invoices" FOR EACH ROW EXECUTE FUNCTION "public"."update_invoices_updated_at"();



CREATE OR REPLACE TRIGGER "organization_invoice_sequences_updated_at_trigger" BEFORE UPDATE ON "public"."organization_invoice_sequences" FOR EACH ROW EXECUTE FUNCTION "public"."update_organization_invoice_sequences_updated_at"();



CREATE OR REPLACE TRIGGER "send-push" AFTER INSERT ON "public"."app_notifications" FOR EACH ROW EXECUTE FUNCTION "supabase_functions"."http_request"('https://wtukjbzgkimqfrotrneg.supabase.co/functions/v1/push-notifications', 'POST', '{"Content-type":"application/json"}', '{}', '5000');



CREATE OR REPLACE TRIGGER "set_trip_accommodations_updated_at" BEFORE UPDATE ON "public"."trip_accommodations" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at_timestamp"();



CREATE OR REPLACE TRIGGER "set_trip_flights_updated_at" BEFORE UPDATE ON "public"."trip_flights" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at_timestamp"();



CREATE OR REPLACE TRIGGER "set_trip_transport_updated_at" BEFORE UPDATE ON "public"."trip_transport" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at_timestamp"();



CREATE OR REPLACE TRIGGER "set_trips_updated_at" BEFORE UPDATE ON "public"."trips" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at_timestamp"();



CREATE OR REPLACE TRIGGER "set_updated_at" BEFORE UPDATE ON "public"."discount_codes" FOR EACH ROW EXECUTE FUNCTION "public"."handle_updated_at"();



CREATE OR REPLACE TRIGGER "sync_guide_names_to_users_trigger" AFTER INSERT OR UPDATE OF "voornaam", "achternaam", "email" ON "public"."guides" FOR EACH ROW EXECUTE FUNCTION "public"."sync_guide_names_to_users"();



CREATE OR REPLACE TRIGGER "sync_pilgrim_names_to_users_trigger" AFTER INSERT OR UPDATE OF "voornaam", "achternaam" ON "public"."pilgrims" FOR EACH ROW EXECUTE FUNCTION "public"."sync_pilgrim_names_to_users"();



CREATE OR REPLACE TRIGGER "tr_update_discount_usage" AFTER INSERT OR UPDATE ON "public"."bookings" FOR EACH ROW EXECUTE FUNCTION "public"."update_discount_usage_on_status_change"();



CREATE OR REPLACE TRIGGER "trg_check_unique_active_discount_code" BEFORE INSERT OR UPDATE ON "public"."discount_codes" FOR EACH ROW EXECUTE FUNCTION "public"."check_unique_active_discount_code"();



CREATE OR REPLACE TRIGGER "trg_validate_discount_org" BEFORE INSERT OR UPDATE ON "public"."bookings" FOR EACH ROW EXECUTE FUNCTION "public"."check_discount_org_match"();



CREATE OR REPLACE TRIGGER "trigger_auto_add_admin_to_whitelist" AFTER INSERT OR UPDATE OF "role" ON "public"."users" FOR EACH ROW WHEN (("new"."role" && ARRAY['admin'::"text"])) EXECUTE FUNCTION "public"."auto_add_admin_to_whitelist"();



CREATE OR REPLACE TRIGGER "trigger_calculate_booking_fee" BEFORE INSERT OR UPDATE ON "public"."bookings" FOR EACH ROW EXECUTE FUNCTION "public"."trg_calculate_total_fee"();



COMMENT ON TRIGGER "trigger_calculate_booking_fee" ON "public"."bookings" IS 'Automatically calculates total_fee when booking status changes to confirmed.
Fires on INSERT (for cash payments) and UPDATE (for Stripe payments).';



CREATE OR REPLACE TRIGGER "trigger_create_invoice_on_confirm" AFTER UPDATE ON "public"."bookings" FOR EACH ROW WHEN ((("new"."booking_status" = 'confirmed'::"text") AND (("old"."booking_status" IS NULL) OR ("old"."booking_status" <> 'confirmed'::"text")))) EXECUTE FUNCTION "public"."trg_create_invoice_on_confirm"();



COMMENT ON TRIGGER "trigger_create_invoice_on_confirm" ON "public"."bookings" IS 'Automatically creates an invoice when a booking is confirmed.
Fires after UPDATE on bookings table when status changes to confirmed.';



CREATE OR REPLACE TRIGGER "trigger_create_organisation_sequence" AFTER INSERT ON "public"."organisaties" FOR EACH ROW EXECUTE FUNCTION "public"."create_organisation_sequence"();



CREATE OR REPLACE TRIGGER "trigger_set_organisatie_slug" BEFORE INSERT OR UPDATE OF "bedrijfsnaam" ON "public"."organisaties" FOR EACH ROW EXECUTE FUNCTION "public"."set_organisatie_slug"();



CREATE OR REPLACE TRIGGER "trigger_set_trip_slug" BEFORE INSERT OR UPDATE OF "reisnaam" ON "public"."trips" FOR EACH ROW EXECUTE FUNCTION "public"."set_trip_slug"();



CREATE OR REPLACE TRIGGER "trigger_update_guide_documents_updated_at" BEFORE UPDATE ON "public"."guide_documents" FOR EACH ROW EXECUTE FUNCTION "public"."update_guides_updated_at"();



CREATE OR REPLACE TRIGGER "trigger_update_guide_travels_updated_at" BEFORE UPDATE ON "public"."guide_travels" FOR EACH ROW EXECUTE FUNCTION "public"."update_guides_updated_at"();



CREATE OR REPLACE TRIGGER "trigger_update_guides_updated_at" BEFORE UPDATE ON "public"."guides" FOR EACH ROW EXECUTE FUNCTION "public"."update_guides_updated_at"();



CREATE OR REPLACE TRIGGER "trigger_update_organisation_sequences_updated_at" BEFORE UPDATE ON "public"."organisation_sequences" FOR EACH ROW EXECUTE FUNCTION "public"."update_organisation_sequences_updated_at"();



CREATE OR REPLACE TRIGGER "trip_dates_changed_update_pilgrim_status" AFTER UPDATE OF "startdatum", "einddatum", "toon_reisschema_dagen_voor_vertrek", "auto_deactiveer_pelgrims_dagen_na_reis", "status" ON "public"."trips" FOR EACH ROW WHEN ((("old"."startdatum" IS DISTINCT FROM "new"."startdatum") OR ("old"."einddatum" IS DISTINCT FROM "new"."einddatum") OR ("old"."toon_reisschema_dagen_voor_vertrek" IS DISTINCT FROM "new"."toon_reisschema_dagen_voor_vertrek") OR ("old"."auto_deactiveer_pelgrims_dagen_na_reis" IS DISTINCT FROM "new"."auto_deactiveer_pelgrims_dagen_na_reis") OR ("old"."status" IS DISTINCT FROM "new"."status"))) EXECUTE FUNCTION "public"."update_pilgrim_status_for_trip"();



COMMENT ON TRIGGER "trip_dates_changed_update_pilgrim_status" ON "public"."trips" IS 'Update pelgrim status direct bij wijziging van trip data.';



CREATE OR REPLACE TRIGGER "update_booking_notes_updated_at" BEFORE UPDATE ON "public"."booking_notes" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_groups_updated_at" BEFORE UPDATE ON "public"."groups" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_organisaties_updated_at" BEFORE UPDATE ON "public"."organisaties" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_organization_subscriptions_updated_at" BEFORE UPDATE ON "public"."organization_subscriptions" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_pilgrim_notes_updated_at" BEFORE UPDATE ON "public"."pilgrim_notes" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_pilgrim_relationships_updated_at" BEFORE UPDATE ON "public"."pilgrim_relationships" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_subscription_plans_updated_at" BEFORE UPDATE ON "public"."subscription_plans" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_trip_settings_updated_at" BEFORE UPDATE ON "public"."trip_settings" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_trip_status_on_insert" BEFORE INSERT ON "public"."trips" FOR EACH ROW EXECUTE FUNCTION "public"."update_trip_status"();



CREATE OR REPLACE TRIGGER "update_trip_status_on_update" BEFORE UPDATE ON "public"."trips" FOR EACH ROW WHEN ((("old"."startdatum" IS DISTINCT FROM "new"."startdatum") OR ("old"."einddatum" IS DISTINCT FROM "new"."einddatum"))) EXECUTE FUNCTION "public"."update_trip_status"();



CREATE OR REPLACE TRIGGER "update_users_updated_at" BEFORE UPDATE ON "public"."users" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



ALTER TABLE ONLY "public"."activiteiten"
    ADD CONSTRAINT "activiteiten_reis_id_fkey" FOREIGN KEY ("reis_id") REFERENCES "public"."trips"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."activity_responses"
    ADD CONSTRAINT "activity_responses_activity_id_fkey" FOREIGN KEY ("activity_id") REFERENCES "public"."activiteiten"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."activity_responses"
    ADD CONSTRAINT "activity_responses_pilgrim_id_fkey" FOREIGN KEY ("pilgrim_id") REFERENCES "public"."pilgrims"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."admin_whitelist"
    ADD CONSTRAINT "admin_whitelist_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id");



ALTER TABLE ONLY "public"."app_notifications"
    ADD CONSTRAINT "app_notifications_sender_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "public"."guides"("id");



ALTER TABLE ONLY "public"."app_notifications"
    ADD CONSTRAINT "app_notifications_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."booking_analytics_events"
    ADD CONSTRAINT "booking_analytics_events_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."booking_completion_tokens"
    ADD CONSTRAINT "booking_completion_tokens_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."booking_notes"
    ADD CONSTRAINT "booking_notes_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."booking_notes"
    ADD CONSTRAINT "booking_notes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."booking_payments"
    ADD CONSTRAINT "booking_payments_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."booking_pilgrims"
    ADD CONSTRAINT "booking_pilgrims_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."booking_pilgrims"
    ADD CONSTRAINT "booking_pilgrims_pilgrim_id_fkey" FOREIGN KEY ("pilgrim_id") REFERENCES "public"."pilgrims"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."bookings"
    ADD CONSTRAINT "bookings_discount_code_id_fkey" FOREIGN KEY ("discount_code_id") REFERENCES "public"."discount_codes"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."bookings"
    ADD CONSTRAINT "bookings_main_pilgrim_id_fkey" FOREIGN KEY ("main_pilgrim_id") REFERENCES "public"."pilgrims"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."bookings"
    ADD CONSTRAINT "bookings_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisaties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."bookings"
    ADD CONSTRAINT "bookings_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."discount_code_trips"
    ADD CONSTRAINT "discount_code_trips_discount_code_id_fkey" FOREIGN KEY ("discount_code_id") REFERENCES "public"."discount_codes"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."discount_code_trips"
    ADD CONSTRAINT "discount_code_trips_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."discount_codes"
    ADD CONSTRAINT "discount_codes_organisatie_id_fkey" FOREIGN KEY ("organisatie_id") REFERENCES "public"."organisaties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."group_pilgrims"
    ADD CONSTRAINT "group_pilgrims_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "public"."groups"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."group_pilgrims"
    ADD CONSTRAINT "group_pilgrims_pilgrim_id_fkey" FOREIGN KEY ("pilgrim_id") REFERENCES "public"."pilgrims"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."group_pilgrims"
    ADD CONSTRAINT "group_pilgrims_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."groups"
    ADD CONSTRAINT "groups_guide_id_fkey" FOREIGN KEY ("guide_id") REFERENCES "public"."guides"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."groups"
    ADD CONSTRAINT "groups_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."guide_documents"
    ADD CONSTRAINT "guide_documents_guide_id_fkey" FOREIGN KEY ("guide_id") REFERENCES "public"."guides"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."guide_travels"
    ADD CONSTRAINT "guide_travels_guide_id_fkey" FOREIGN KEY ("guide_id") REFERENCES "public"."guides"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."guides"
    ADD CONSTRAINT "guides_auth_user_id_fkey" FOREIGN KEY ("auth_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."guides"
    ADD CONSTRAINT "guides_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id");



ALTER TABLE ONLY "public"."guides"
    ADD CONSTRAINT "guides_organisatie_id_fkey" FOREIGN KEY ("organisatie_id") REFERENCES "public"."organisaties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."invoices"
    ADD CONSTRAINT "invoices_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."mail_logs"
    ADD CONSTRAINT "mail_logs_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."mail_logs"
    ADD CONSTRAINT "mail_logs_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisaties"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."mail_logs"
    ADD CONSTRAINT "mail_logs_pilgrim_id_fkey" FOREIGN KEY ("pilgrim_id") REFERENCES "public"."pilgrims"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."org_alerts"
    ADD CONSTRAINT "org_alerts_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."org_alerts"
    ADD CONSTRAINT "org_alerts_organisatie_id_fkey" FOREIGN KEY ("organisatie_id") REFERENCES "public"."organisaties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."org_alerts"
    ADD CONSTRAINT "org_alerts_pilgrim_id_fkey" FOREIGN KEY ("pilgrim_id") REFERENCES "public"."pilgrims"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."org_alerts"
    ADD CONSTRAINT "org_alerts_resolved_by_fkey" FOREIGN KEY ("resolved_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."org_alerts"
    ADD CONSTRAINT "org_alerts_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."organisation_sequences"
    ADD CONSTRAINT "organisation_sequences_organisatie_id_fkey" FOREIGN KEY ("organisatie_id") REFERENCES "public"."organisaties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."organization_booking_settings"
    ADD CONSTRAINT "organization_booking_settings_organisatie_id_fkey" FOREIGN KEY ("organisatie_id") REFERENCES "public"."organisaties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."organization_invoice_payments"
    ADD CONSTRAINT "organization_invoice_payments_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisaties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."organization_invoice_sequences"
    ADD CONSTRAINT "organization_invoice_sequences_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organisaties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."organization_subscriptions"
    ADD CONSTRAINT "organization_subscriptions_organisatie_id_fkey" FOREIGN KEY ("organisatie_id") REFERENCES "public"."organisaties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."organization_subscriptions"
    ADD CONSTRAINT "organization_subscriptions_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "public"."subscription_plans"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."pilgrim_documents"
    ADD CONSTRAINT "pilgrim_documents_pilgrim_id_fkey" FOREIGN KEY ("pilgrim_id") REFERENCES "public"."pilgrims"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."pilgrim_notes"
    ADD CONSTRAINT "pilgrim_notes_pilgrim_id_fkey" FOREIGN KEY ("pilgrim_id") REFERENCES "public"."pilgrims"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."pilgrim_notes"
    ADD CONSTRAINT "pilgrim_notes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."pilgrim_relationships"
    ADD CONSTRAINT "pilgrim_relationships_pilgrim_id_fkey" FOREIGN KEY ("pilgrim_id") REFERENCES "public"."pilgrims"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."pilgrim_relationships"
    ADD CONSTRAINT "pilgrim_relationships_related_pilgrim_id_fkey" FOREIGN KEY ("related_pilgrim_id") REFERENCES "public"."pilgrims"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."pilgrim_relationships"
    ADD CONSTRAINT "pilgrim_relationships_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."pilgrim_status_updates_log"
    ADD CONSTRAINT "pilgrim_status_updates_log_organisatie_id_fkey" FOREIGN KEY ("organisatie_id") REFERENCES "public"."organisaties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."pilgrim_status_updates_log"
    ADD CONSTRAINT "pilgrim_status_updates_log_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."pilgrim_status_updates_log"
    ADD CONSTRAINT "pilgrim_status_updates_log_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."pilgrims"
    ADD CONSTRAINT "pilgrims_auth_user_id_fkey" FOREIGN KEY ("auth_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."pilgrims"
    ADD CONSTRAINT "pilgrims_organisatie_id_fkey" FOREIGN KEY ("organisatie_id") REFERENCES "public"."organisaties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."room_assignments"
    ADD CONSTRAINT "room_assignments_assigned_by_fkey" FOREIGN KEY ("assigned_by") REFERENCES "public"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."room_assignments"
    ADD CONSTRAINT "room_assignments_pilgrim_id_fkey" FOREIGN KEY ("pilgrim_id") REFERENCES "public"."pilgrims"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."room_assignments"
    ADD CONSTRAINT "room_assignments_room_availability_id_fkey" FOREIGN KEY ("room_availability_id") REFERENCES "public"."room_availability"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."room_availability"
    ADD CONSTRAINT "room_availability_accommodation_id_fkey" FOREIGN KEY ("accommodation_id") REFERENCES "public"."trip_accommodations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."room_type_counts"
    ADD CONSTRAINT "room_type_counts_accommodation_id_fkey" FOREIGN KEY ("accommodation_id") REFERENCES "public"."trip_accommodations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."stripe_event_log"
    ADD CONSTRAINT "stripe_event_log_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."survey_answers"
    ADD CONSTRAINT "survey_answers_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "public"."survey_questions"("id");



ALTER TABLE ONLY "public"."survey_answers"
    ADD CONSTRAINT "survey_answers_submission_id_fkey" FOREIGN KEY ("submission_id") REFERENCES "public"."survey_submissions"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."survey_submissions"
    ADD CONSTRAINT "survey_submissions_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id");



ALTER TABLE ONLY "public"."survey_submissions"
    ADD CONSTRAINT "survey_submissions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."trip_accommodations"
    ADD CONSTRAINT "trip_accommodations_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."trip_booking_settings"
    ADD CONSTRAINT "trip_booking_settings_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."trip_flights"
    ADD CONSTRAINT "trip_flights_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."trip_pilgrims"
    ADD CONSTRAINT "trip_pilgrims_pilgrim_id_fkey" FOREIGN KEY ("pilgrim_id") REFERENCES "public"."pilgrims"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."trip_pilgrims"
    ADD CONSTRAINT "trip_pilgrims_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."trip_settings"
    ADD CONSTRAINT "trip_settings_organisatie_id_fkey" FOREIGN KEY ("organisatie_id") REFERENCES "public"."organisaties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."trip_transport"
    ADD CONSTRAINT "trip_transport_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."trips"
    ADD CONSTRAINT "trips_begeleider_id_fkey" FOREIGN KEY ("begeleider_id") REFERENCES "public"."guides"("id");



ALTER TABLE ONLY "public"."trips"
    ADD CONSTRAINT "trips_organisatie_id_fkey" FOREIGN KEY ("organisatie_id") REFERENCES "public"."organisaties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."unassigned_pilgrim_reasons"
    ADD CONSTRAINT "unassigned_pilgrim_reasons_accommodation_id_fkey" FOREIGN KEY ("accommodation_id") REFERENCES "public"."trip_accommodations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."unassigned_pilgrim_reasons"
    ADD CONSTRAINT "unassigned_pilgrim_reasons_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id");



ALTER TABLE ONLY "public"."unassigned_pilgrim_reasons"
    ADD CONSTRAINT "unassigned_pilgrim_reasons_pilgrim_id_fkey" FOREIGN KEY ("pilgrim_id") REFERENCES "public"."pilgrims"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."user_dua_favorites"
    ADD CONSTRAINT "user_dua_favorites_dua_id_fkey" FOREIGN KEY ("dua_id") REFERENCES "public"."duas"("id");



ALTER TABLE ONLY "public"."user_dua_favorites"
    ADD CONSTRAINT "user_dua_favorites_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."user_dua_topics"
    ADD CONSTRAINT "user_dua_topics_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."user_fcm_tokens"
    ADD CONSTRAINT "user_fcm_tokens_active_org_id_fkey" FOREIGN KEY ("active_org_id") REFERENCES "public"."organisaties"("id");



ALTER TABLE ONLY "public"."users"
    ADD CONSTRAINT "users_auth_user_id_fkey" FOREIGN KEY ("auth_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."users"
    ADD CONSTRAINT "users_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."users"
    ADD CONSTRAINT "users_organisatie_id_fkey" FOREIGN KEY ("organisatie_id") REFERENCES "public"."organisaties"("id") ON DELETE CASCADE;



CREATE POLICY "Access via discount code" ON "public"."discount_code_trips" USING (("discount_code_id" IN ( SELECT "discount_codes"."id"
   FROM "public"."discount_codes"))) WITH CHECK (("discount_code_id" IN ( SELECT "discount_codes"."id"
   FROM "public"."discount_codes")));



CREATE POLICY "Admin users can delete activities for any trip" ON "public"."activiteiten" FOR DELETE USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['admin'::"text"])))));



CREATE POLICY "Admin users can delete notes for any pilgrim" ON "public"."pilgrim_notes" FOR DELETE USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['admin'::"text"])))));



CREATE POLICY "Admin users can delete relationships for any pilgrim" ON "public"."pilgrim_relationships" FOR DELETE USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['admin'::"text"])))));



CREATE POLICY "Admin users can insert activities for any trip" ON "public"."activiteiten" FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['admin'::"text"])))));



CREATE POLICY "Admin users can insert notes for any pilgrim" ON "public"."pilgrim_notes" FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['admin'::"text"])))));



CREATE POLICY "Admin users can insert relationships for any pilgrim" ON "public"."pilgrim_relationships" FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['admin'::"text"])))));



CREATE POLICY "Admin users can update activities for any trip" ON "public"."activiteiten" FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['admin'::"text"])))));



CREATE POLICY "Admin users can update notes for any pilgrim" ON "public"."pilgrim_notes" FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['admin'::"text"])))));



CREATE POLICY "Admin users can update relationships for any pilgrim" ON "public"."pilgrim_relationships" FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['admin'::"text"])))));



CREATE POLICY "Admin users can view all activities" ON "public"."activiteiten" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['admin'::"text"])))));



CREATE POLICY "Admin users can view all notes" ON "public"."pilgrim_notes" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['admin'::"text"])))));



CREATE POLICY "Admin users can view all relationships" ON "public"."pilgrim_relationships" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['admin'::"text"])))));



CREATE POLICY "Admins can delete organisaties" ON "public"."organisaties" FOR DELETE USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['admin'::"text"])))));



CREATE POLICY "Admins can do everything with group pilgrim assignments" ON "public"."group_pilgrims" USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['admin'::"text"])))));



CREATE POLICY "Admins can do everything with groups" ON "public"."groups" USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['admin'::"text"])))));



CREATE POLICY "Admins can insert invoice payments" ON "public"."organization_invoice_payments" FOR INSERT TO "authenticated" WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ('admin'::"text" = ANY ("users"."role")) AND ("users"."status" = 'actief'::"text")))));



CREATE POLICY "Admins can insert organisaties" ON "public"."organisaties" FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['admin'::"text"])))));



CREATE POLICY "Admins can manage all activities" ON "public"."activiteiten" USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['admin'::"text"]) AND ("users"."status" = 'active'::"text")))));



CREATE POLICY "Admins can manage all group pilgrims" ON "public"."group_pilgrims" USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['admin'::"text"])))));



CREATE POLICY "Admins can manage all groups" ON "public"."groups" USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['admin'::"text"])))));



CREATE POLICY "Admins can manage all guide documents table" ON "public"."guide_documents" USING ((EXISTS ( SELECT 1
   FROM "public"."users" "u"
  WHERE (("u"."id" = "auth"."uid"()) AND ("u"."role" && ARRAY['admin'::"text"])))));



CREATE POLICY "Admins can manage all guides" ON "public"."guides" USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['admin'::"text"]) AND ("users"."status" = 'actief'::"text")))));



CREATE POLICY "Admins can manage all pilgrims" ON "public"."pilgrims" USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['admin'::"text"]) AND ("users"."status" = 'active'::"text")))));



CREATE POLICY "Admins can manage all room assignments" ON "public"."room_assignments" USING ((EXISTS ( SELECT 1
   FROM "public"."users" "u"
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" && ARRAY['admin'::"text"])))));



CREATE POLICY "Admins can manage all room availability" ON "public"."room_availability" USING ((EXISTS ( SELECT 1
   FROM "public"."users" "u"
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" && ARRAY['admin'::"text"])))));



CREATE POLICY "Admins can manage all room type counts" ON "public"."room_type_counts" USING ((EXISTS ( SELECT 1
   FROM "public"."users" "u"
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" && ARRAY['admin'::"text"])))));



CREATE POLICY "Admins can manage all trip settings" ON "public"."trip_settings" USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['admin'::"text"])))));



CREATE POLICY "Admins can manage all trips" ON "public"."trips" USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['admin'::"text"]) AND ("users"."status" = 'active'::"text")))));



CREATE POLICY "Admins can manage all unassigned pilgrim reasons" ON "public"."unassigned_pilgrim_reasons" USING ((EXISTS ( SELECT 1
   FROM "public"."users" "u"
  WHERE (("u"."id" = "auth"."uid"()) AND ("u"."role" && ARRAY['admin'::"text"])))));



CREATE POLICY "Admins can manage organization subscriptions" ON "public"."organization_subscriptions" USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['admin'::"text"]) AND ("users"."status" = 'actief'::"text")))));



CREATE POLICY "Admins can manage subscription plans" ON "public"."subscription_plans" USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['admin'::"text"]) AND ("users"."status" = 'actief'::"text")))));



CREATE POLICY "Admins can update invoice payments" ON "public"."organization_invoice_payments" FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ('admin'::"text" = ANY ("users"."role")) AND ("users"."status" = 'actief'::"text"))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ('admin'::"text" = ANY ("users"."role")) AND ("users"."status" = 'actief'::"text")))));



CREATE POLICY "Admins can update organisaties" ON "public"."organisaties" FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['admin'::"text"])))));



CREATE POLICY "Admins can view all invoice payments" ON "public"."organization_invoice_payments" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ('admin'::"text" = ANY ("users"."role")) AND ("users"."status" = 'actief'::"text")))));



CREATE POLICY "Admins can view all organisaties" ON "public"."organisaties" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['admin'::"text"])))));



CREATE POLICY "Admins can view all room assignments" ON "public"."room_assignments" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."users" "u"
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" && ARRAY['admin'::"text"])))));



CREATE POLICY "Admins can view all room availability" ON "public"."room_availability" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."users" "u"
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" && ARRAY['admin'::"text"])))));



CREATE POLICY "Admins can view all room type counts" ON "public"."room_type_counts" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."users" "u"
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" && ARRAY['admin'::"text"])))));



CREATE POLICY "Allow admins to read all analytics" ON "public"."booking_analytics_events" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."users" "u"
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" && ARRAY['admin'::"text"])))));



CREATE POLICY "Allow anonymous inserts for booking analytics" ON "public"."booking_analytics_events" FOR INSERT TO "authenticated", "anon" WITH CHECK (true);



CREATE POLICY "Allow organisators to read their trips analytics" ON "public"."booking_analytics_events" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM ("public"."trips" "t"
     JOIN "public"."users" "u" ON (("u"."organisatie_id" = "t"."organisatie_id")))
  WHERE (("t"."id" = "booking_analytics_events"."trip_id") AND ("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" && ARRAY['organisator'::"text"])))));



CREATE POLICY "Anyone can view subscription plans" ON "public"."subscription_plans" FOR SELECT USING (true);



CREATE POLICY "Authenticated users can view their organisation sequences" ON "public"."organisation_sequences" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."users" "u"
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."organisatie_id" = "organisation_sequences"."organisatie_id")))));



CREATE POLICY "Eigen favorieten lezen" ON "public"."user_dua_favorites" FOR SELECT USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Eigen favorieten toevoegen" ON "public"."user_dua_favorites" FOR INSERT WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "Eigen favorieten verwijderen" ON "public"."user_dua_favorites" FOR DELETE USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Eigen onderwerpen aanpassen" ON "public"."user_dua_topics" FOR UPDATE USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Eigen onderwerpen lezen" ON "public"."user_dua_topics" FOR SELECT USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Eigen onderwerpen toevoegen" ON "public"."user_dua_topics" FOR INSERT WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "Eigen onderwerpen verwijderen" ON "public"."user_dua_topics" FOR DELETE USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Enable insert access for service role" ON "public"."mail_logs" FOR INSERT TO "authenticated", "service_role" WITH CHECK (true);



CREATE POLICY "Enable read access for authenticated users" ON "public"."mail_logs" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Gidsen kunnen activiteiten aanmaken" ON "public"."activiteiten" FOR INSERT TO "authenticated" WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."guides" "g"
  WHERE (("g"."auth_user_id" = "auth"."uid"()) AND ((EXISTS ( SELECT 1
           FROM "public"."trips" "t"
          WHERE (("t"."id" = "activiteiten"."reis_id") AND ("t"."begeleider_id" = "g"."id")))) OR (EXISTS ( SELECT 1
           FROM "public"."groups" "gr"
          WHERE (("gr"."trip_id" = "activiteiten"."reis_id") AND ("gr"."guide_id" = "g"."id")))))))));



CREATE POLICY "Gidsen kunnen activiteiten bewerken" ON "public"."activiteiten" FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."guides" "g"
  WHERE (("g"."auth_user_id" = "auth"."uid"()) AND ((EXISTS ( SELECT 1
           FROM "public"."trips" "t"
          WHERE (("t"."id" = "activiteiten"."reis_id") AND ("t"."begeleider_id" = "g"."id")))) OR (EXISTS ( SELECT 1
           FROM "public"."groups" "gr"
          WHERE (("gr"."trip_id" = "activiteiten"."reis_id") AND ("gr"."guide_id" = "g"."id")))))))));



CREATE POLICY "Gidsen kunnen activiteiten verwijderen" ON "public"."activiteiten" FOR DELETE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."guides" "g"
  WHERE (("g"."auth_user_id" = "auth"."uid"()) AND ((EXISTS ( SELECT 1
           FROM "public"."trips" "t"
          WHERE (("t"."id" = "activiteiten"."reis_id") AND ("t"."begeleider_id" = "g"."id")))) OR (EXISTS ( SELECT 1
           FROM "public"."groups" "gr"
          WHERE (("gr"."trip_id" = "activiteiten"."reis_id") AND ("gr"."guide_id" = "g"."id")))))))));



CREATE POLICY "Gidsen kunnen transport zien" ON "public"."trip_transport" FOR SELECT TO "authenticated" USING (("trip_id" IN ( SELECT "trips"."id"
   FROM "public"."trips"
  WHERE (("trips"."begeleider_id" IN ( SELECT "guides"."id"
           FROM "public"."guides"
          WHERE ("guides"."auth_user_id" = "auth"."uid"()))) OR ("trips"."id" IN ( SELECT "groups"."trip_id"
           FROM "public"."groups"
          WHERE ("groups"."guide_id" IN ( SELECT "guides"."id"
                   FROM "public"."guides"
                  WHERE ("guides"."auth_user_id" = "auth"."uid"())))))))));



CREATE POLICY "Gidsen kunnen verblijven zien" ON "public"."trip_accommodations" FOR SELECT TO "authenticated" USING (("trip_id" IN ( SELECT "trips"."id"
   FROM "public"."trips"
  WHERE (("trips"."begeleider_id" IN ( SELECT "guides"."id"
           FROM "public"."guides"
          WHERE ("guides"."auth_user_id" = "auth"."uid"()))) OR ("trips"."id" IN ( SELECT "groups"."trip_id"
           FROM "public"."groups"
          WHERE ("groups"."guide_id" IN ( SELECT "guides"."id"
                   FROM "public"."guides"
                  WHERE ("guides"."auth_user_id" = "auth"."uid"())))))))));



CREATE POLICY "Gidsen kunnen vluchten zien" ON "public"."trip_flights" FOR SELECT TO "authenticated" USING (("trip_id" IN ( SELECT "trips"."id"
   FROM "public"."trips"
  WHERE (("trips"."begeleider_id" IN ( SELECT "guides"."id"
           FROM "public"."guides"
          WHERE ("guides"."auth_user_id" = "auth"."uid"()))) OR ("trips"."id" IN ( SELECT "groups"."trip_id"
           FROM "public"."groups"
          WHERE ("groups"."guide_id" IN ( SELECT "guides"."id"
                   FROM "public"."guides"
                  WHERE ("guides"."auth_user_id" = "auth"."uid"())))))))));



CREATE POLICY "Guides can create notifications" ON "public"."app_notifications" FOR INSERT TO "authenticated" WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."guides"
  WHERE ("guides"."auth_user_id" = "auth"."uid"()))));



CREATE POLICY "Guides can delete activities for their trip" ON "public"."activiteiten" FOR DELETE TO "authenticated" USING (("reis_id" IN ( SELECT "public"."get_guide_trip_ids"() AS "get_guide_trip_ids")));



CREATE POLICY "Guides can delete own documents" ON "public"."guide_documents" FOR DELETE TO "authenticated" USING (("guide_id" IN ( SELECT "guides"."id"
   FROM "public"."guides"
  WHERE ("guides"."auth_user_id" = "auth"."uid"()))));



CREATE POLICY "Guides can delete room assignments" ON "public"."room_assignments" FOR DELETE TO "authenticated" USING (("room_availability_id" IN ( SELECT "room_availability"."id"
   FROM "public"."room_availability"
  WHERE ("room_availability"."accommodation_id" IN ( SELECT "trip_accommodations"."id"
           FROM "public"."trip_accommodations"
          WHERE ("trip_accommodations"."trip_id" IN ( SELECT "trips"."id"
                   FROM "public"."trips"
                  WHERE ("trips"."begeleider_id" IN ( SELECT "guides"."id"
                           FROM "public"."guides"
                          WHERE ("guides"."auth_user_id" = "auth"."uid"())))
                UNION
                 SELECT "groups"."trip_id"
                   FROM "public"."groups"
                  WHERE ("groups"."guide_id" IN ( SELECT "guides"."id"
                           FROM "public"."guides"
                          WHERE ("guides"."auth_user_id" = "auth"."uid"()))))))))));



CREATE POLICY "Guides can delete trip pilgrim documents" ON "public"."pilgrim_documents" FOR DELETE TO "authenticated" USING (("pilgrim_id" IN ( SELECT "tp"."pilgrim_id"
   FROM "public"."trip_pilgrims" "tp"
  WHERE ("tp"."trip_id" IN ( SELECT "public"."get_guide_trip_ids"() AS "get_guide_trip_ids")))));



CREATE POLICY "Guides can insert own documents" ON "public"."guide_documents" FOR INSERT TO "authenticated" WITH CHECK (("guide_id" IN ( SELECT "guides"."id"
   FROM "public"."guides"
  WHERE ("guides"."auth_user_id" = "auth"."uid"()))));



CREATE POLICY "Guides can insert room assignments" ON "public"."room_assignments" FOR INSERT TO "authenticated" WITH CHECK (("room_availability_id" IN ( SELECT "room_availability"."id"
   FROM "public"."room_availability"
  WHERE ("room_availability"."accommodation_id" IN ( SELECT "trip_accommodations"."id"
           FROM "public"."trip_accommodations"
          WHERE ("trip_accommodations"."trip_id" IN ( SELECT "trips"."id"
                   FROM "public"."trips"
                  WHERE ("trips"."begeleider_id" IN ( SELECT "guides"."id"
                           FROM "public"."guides"
                          WHERE ("guides"."auth_user_id" = "auth"."uid"())))
                UNION
                 SELECT "groups"."trip_id"
                   FROM "public"."groups"
                  WHERE ("groups"."guide_id" IN ( SELECT "guides"."id"
                           FROM "public"."guides"
                          WHERE ("guides"."auth_user_id" = "auth"."uid"()))))))))));



CREATE POLICY "Guides can insert trip pilgrim documents" ON "public"."pilgrim_documents" FOR INSERT TO "authenticated" WITH CHECK (("pilgrim_id" IN ( SELECT "tp"."pilgrim_id"
   FROM "public"."trip_pilgrims" "tp"
  WHERE ("tp"."trip_id" IN ( SELECT "public"."get_guide_trip_ids"() AS "get_guide_trip_ids")))));



CREATE POLICY "Guides can update activities for their trip" ON "public"."activiteiten" FOR UPDATE TO "authenticated" USING (("reis_id" IN ( SELECT "public"."get_guide_trip_ids"() AS "get_guide_trip_ids"))) WITH CHECK (("reis_id" IN ( SELECT "public"."get_guide_trip_ids"() AS "get_guide_trip_ids")));



CREATE POLICY "Guides can update room availability" ON "public"."room_availability" FOR UPDATE TO "authenticated" USING (("accommodation_id" IN ( SELECT "trip_accommodations"."id"
   FROM "public"."trip_accommodations"
  WHERE ("trip_accommodations"."trip_id" IN ( SELECT "trips"."id"
           FROM "public"."trips"
          WHERE ("trips"."begeleider_id" IN ( SELECT "guides"."id"
                   FROM "public"."guides"
                  WHERE ("guides"."auth_user_id" = "auth"."uid"())))
        UNION
         SELECT "groups"."trip_id"
           FROM "public"."groups"
          WHERE ("groups"."guide_id" IN ( SELECT "guides"."id"
                   FROM "public"."guides"
                  WHERE ("guides"."auth_user_id" = "auth"."uid"())))))))) WITH CHECK (("accommodation_id" IN ( SELECT "trip_accommodations"."id"
   FROM "public"."trip_accommodations"
  WHERE ("trip_accommodations"."trip_id" IN ( SELECT "trips"."id"
           FROM "public"."trips"
          WHERE ("trips"."begeleider_id" IN ( SELECT "guides"."id"
                   FROM "public"."guides"
                  WHERE ("guides"."auth_user_id" = "auth"."uid"())))
        UNION
         SELECT "groups"."trip_id"
           FROM "public"."groups"
          WHERE ("groups"."guide_id" IN ( SELECT "guides"."id"
                   FROM "public"."guides"
                  WHERE ("guides"."auth_user_id" = "auth"."uid"()))))))));



CREATE POLICY "Guides can update their own data" ON "public"."guides" FOR UPDATE USING (("auth_user_id" = "auth"."uid"()));



CREATE POLICY "Guides can view activities for their trip" ON "public"."activiteiten" FOR SELECT TO "authenticated" USING (("reis_id" IN ( SELECT "public"."get_guide_trip_ids"() AS "get_guide_trip_ids")));



CREATE POLICY "Guides can view all groups for their trips" ON "public"."groups" FOR SELECT TO "authenticated" USING (("trip_id" IN ( SELECT "public"."get_guide_trip_ids"() AS "get_guide_trip_ids")));



CREATE POLICY "Guides can view all room assignments" ON "public"."room_assignments" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['guide'::"text"])))));



CREATE POLICY "Guides can view all room availability" ON "public"."room_availability" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['guide'::"text"])))));



CREATE POLICY "Guides can view group_pilgrims for their trips" ON "public"."group_pilgrims" FOR SELECT TO "authenticated" USING (("trip_id" IN ( SELECT "public"."get_guide_trip_ids"() AS "get_guide_trip_ids")));



CREATE POLICY "Guides can view own documents" ON "public"."guide_documents" FOR SELECT TO "authenticated" USING (("guide_id" IN ( SELECT "guides"."id"
   FROM "public"."guides"
  WHERE ("guides"."auth_user_id" = "auth"."uid"()))));



CREATE POLICY "Guides can view pilgrim documents" ON "public"."pilgrim_documents" FOR SELECT TO "authenticated" USING (("pilgrim_id" IN ( SELECT "trip_pilgrims"."pilgrim_id"
   FROM "public"."trip_pilgrims"
  WHERE ("trip_pilgrims"."trip_id" IN ( SELECT "public"."get_guide_trip_ids"() AS "get_guide_trip_ids")))));



CREATE POLICY "Guides can view pilgrim_relationships for their trip" ON "public"."pilgrim_relationships" FOR SELECT TO "authenticated" USING (("trip_id" IN ( SELECT "public"."get_guide_trip_ids"() AS "get_guide_trip_ids")));



CREATE POLICY "Guides can view pilgrims for their trip" ON "public"."pilgrims" FOR SELECT TO "authenticated" USING (("id" IN ( SELECT "trip_pilgrims"."pilgrim_id"
   FROM "public"."trip_pilgrims"
  WHERE ("trip_pilgrims"."trip_id" IN ( SELECT "public"."get_guide_trip_ids"() AS "get_guide_trip_ids")))));



CREATE POLICY "Guides can view their assigned trips" ON "public"."trips" FOR SELECT TO "authenticated" USING (("id" IN ( SELECT "public"."get_guide_trip_ids"() AS "get_guide_trip_ids")));



CREATE POLICY "Guides can view their own data" ON "public"."guides" FOR SELECT USING (("auth_user_id" = "auth"."uid"()));



CREATE POLICY "Guides can view trip pilgrim documents" ON "public"."pilgrim_documents" FOR SELECT TO "authenticated" USING (("pilgrim_id" IN ( SELECT "tp"."pilgrim_id"
   FROM "public"."trip_pilgrims" "tp"
  WHERE ("tp"."trip_id" IN ( SELECT "public"."get_guide_trip_ids"() AS "get_guide_trip_ids")))));



CREATE POLICY "Guides can view trip_pilgrims for their trip" ON "public"."trip_pilgrims" FOR SELECT TO "authenticated" USING (("trip_id" IN ( SELECT "public"."get_guide_trip_ids"() AS "get_guide_trip_ids")));



CREATE POLICY "Guides view trip responses" ON "public"."activity_responses" FOR SELECT USING (((EXISTS ( SELECT 1
   FROM (("public"."activiteiten" "a"
     JOIN "public"."trips" "t" ON (("t"."id" = "a"."reis_id")))
     JOIN "public"."guides" "g" ON (("g"."id" = "t"."begeleider_id")))
  WHERE (("a"."id" = "activity_responses"."activity_id") AND ("g"."auth_user_id" = "auth"."uid"())))) OR (EXISTS ( SELECT 1
   FROM (("public"."activiteiten" "a"
     JOIN "public"."groups" "gr" ON (("gr"."trip_id" = "a"."reis_id")))
     JOIN "public"."guides" "g" ON (("g"."id" = "gr"."guide_id")))
  WHERE (("a"."id" = "activity_responses"."activity_id") AND ("g"."auth_user_id" = "auth"."uid"()))))));



CREATE POLICY "Iedereen mag duas lezen" ON "public"."duas" FOR SELECT USING (true);



CREATE POLICY "Iedereen mag umrah stappen lezen" ON "public"."umrah_steps" FOR SELECT USING (true);



CREATE POLICY "Organisatoren kunnen leden toevoegen" ON "public"."users" FOR INSERT TO "authenticated" WITH CHECK (("public"."is_organisator"() AND ("organisatie_id" = ANY ("public"."get_user_organisatie_ids"("auth"."uid"())))));



CREATE POLICY "Organisatoren kunnen users updaten" ON "public"."users" FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."users" "requestor"
  WHERE (("requestor"."auth_user_id" = "auth"."uid"()) AND ("requestor"."status" = 'actief'::"text") AND ('organisator'::"text" = ANY ("requestor"."role")) AND ("requestor"."organisatie_id" = "users"."organisatie_id")))));



CREATE POLICY "Organisatoren zien alleen answers van hun eigen reizen" ON "public"."survey_answers" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM ("public"."survey_submissions"
     JOIN "public"."trips" ON (("trips"."id" = "survey_submissions"."trip_id")))
  WHERE (("survey_submissions"."id" = "survey_answers"."submission_id") AND ("trips"."organisatie_id" = ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE ("users"."auth_user_id" = "auth"."uid"())
         LIMIT 1))))));



CREATE POLICY "Organisatoren zien alleen submissions van hun eigen reizen" ON "public"."survey_submissions" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."trips"
  WHERE (("trips"."id" = "survey_submissions"."trip_id") AND ("trips"."organisatie_id" = ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE ("users"."auth_user_id" = "auth"."uid"())
         LIMIT 1))))));



CREATE POLICY "Organisators can create accommodations for their organisation's" ON "public"."trip_accommodations" FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM ("public"."trips"
     JOIN "public"."users" ON (("users"."organisatie_id" = "trips"."organisatie_id")))
  WHERE (("trips"."id" = "trip_accommodations"."trip_id") AND ("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"])))));



CREATE POLICY "Organisators can create flights for their organisation's trips" ON "public"."trip_flights" FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM ("public"."trips"
     JOIN "public"."users" ON (("users"."organisatie_id" = "trips"."organisatie_id")))
  WHERE (("trips"."id" = "trip_flights"."trip_id") AND ("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"])))));



CREATE POLICY "Organisators can create group pilgrim assignments" ON "public"."group_pilgrims" FOR INSERT WITH CHECK (("group_id" IN ( SELECT "g"."id"
   FROM ("public"."groups" "g"
     JOIN "public"."trips" "t" ON (("g"."trip_id" = "t"."id")))
  WHERE ("t"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"])))))));



CREATE POLICY "Organisators can create groups for their trips" ON "public"."groups" FOR INSERT WITH CHECK (("trip_id" IN ( SELECT "t"."id"
   FROM "public"."trips" "t"
  WHERE ("t"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"])))))));



CREATE POLICY "Organisators can create guides in their organisation" ON "public"."guides" FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"]) AND ("users"."status" = 'actief'::"text") AND ("users"."organisatie_id" = "guides"."organisatie_id")))));



CREATE POLICY "Organisators can create pilgrims for their organisation" ON "public"."pilgrims" FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"]) AND ("users"."organisatie_id" = "pilgrims"."organisatie_id")))));



CREATE POLICY "Organisators can create transport for their organisation's trip" ON "public"."trip_transport" FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM ("public"."trips"
     JOIN "public"."users" ON (("users"."organisatie_id" = "trips"."organisatie_id")))
  WHERE (("trips"."id" = "trip_transport"."trip_id") AND ("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"])))));



CREATE POLICY "Organisators can create trip settings for their organization" ON "public"."trip_settings" FOR INSERT WITH CHECK (("organisatie_id" IN ( SELECT "users"."organisatie_id"
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"])))));



CREATE POLICY "Organisators can delete accommodations for their organisation's" ON "public"."trip_accommodations" FOR DELETE USING ((EXISTS ( SELECT 1
   FROM ("public"."trips"
     JOIN "public"."users" ON (("users"."organisatie_id" = "trips"."organisatie_id")))
  WHERE (("trips"."id" = "trip_accommodations"."trip_id") AND ("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"])))));



CREATE POLICY "Organisators can delete activities for their trips" ON "public"."activiteiten" FOR DELETE USING (("reis_id" IN ( SELECT "trips"."id"
   FROM "public"."trips"
  WHERE ("trips"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"])))))));



CREATE POLICY "Organisators can delete flights for their organisation's trips" ON "public"."trip_flights" FOR DELETE USING ((EXISTS ( SELECT 1
   FROM ("public"."trips"
     JOIN "public"."users" ON (("users"."organisatie_id" = "trips"."organisatie_id")))
  WHERE (("trips"."id" = "trip_flights"."trip_id") AND ("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"])))));



CREATE POLICY "Organisators can delete group pilgrim assignments" ON "public"."group_pilgrims" FOR DELETE USING (("group_id" IN ( SELECT "g"."id"
   FROM ("public"."groups" "g"
     JOIN "public"."trips" "t" ON (("g"."trip_id" = "t"."id")))
  WHERE ("t"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"])))))));



CREATE POLICY "Organisators can delete groups for their trips" ON "public"."groups" FOR DELETE USING (("trip_id" IN ( SELECT "t"."id"
   FROM "public"."trips" "t"
  WHERE ("t"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"])))))));



CREATE POLICY "Organisators can delete guide documents table" ON "public"."guide_documents" FOR DELETE USING ((EXISTS ( SELECT 1
   FROM (("public"."guides" "g"
     JOIN "public"."organisaties" "o" ON (("g"."organisatie_id" = "o"."id")))
     JOIN "public"."users" "u" ON (("u"."organisatie_id" = "o"."id")))
  WHERE (("u"."id" = "auth"."uid"()) AND ("u"."role" && ARRAY['organisator'::"text"]) AND ("g"."id" = "guide_documents"."guide_id")))));



CREATE POLICY "Organisators can delete guides in their organisation" ON "public"."guides" FOR DELETE USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"]) AND ("users"."status" = 'actief'::"text") AND ("users"."organisatie_id" = "guides"."organisatie_id")))));



CREATE POLICY "Organisators can delete notes for their pilgrims" ON "public"."pilgrim_notes" FOR DELETE USING (("pilgrim_id" IN ( SELECT "pilgrims"."id"
   FROM "public"."pilgrims"
  WHERE ("pilgrims"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"])))))));



CREATE POLICY "Organisators can delete relationships for their pilgrims" ON "public"."pilgrim_relationships" FOR DELETE USING (("pilgrim_id" IN ( SELECT "pilgrims"."id"
   FROM "public"."pilgrims"
  WHERE ("pilgrims"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"])))))));



CREATE POLICY "Organisators can delete room assignments for their trips" ON "public"."room_assignments" FOR DELETE USING (("room_availability_id" IN ( SELECT "ra"."id"
   FROM ((("public"."room_availability" "ra"
     JOIN "public"."trip_accommodations" "ta" ON (("ra"."accommodation_id" = "ta"."id")))
     JOIN "public"."trips" "t" ON (("ta"."trip_id" = "t"."id")))
     JOIN "public"."users" "u" ON (("t"."organisatie_id" = "u"."organisatie_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" && ARRAY['organisator'::"text"])))));



CREATE POLICY "Organisators can delete room availability for their trips" ON "public"."room_availability" FOR DELETE USING (("accommodation_id" IN ( SELECT "ta"."id"
   FROM (("public"."trip_accommodations" "ta"
     JOIN "public"."trips" "t" ON (("ta"."trip_id" = "t"."id")))
     JOIN "public"."users" "u" ON (("t"."organisatie_id" = "u"."organisatie_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" && ARRAY['organisator'::"text"])))));



CREATE POLICY "Organisators can delete room type counts for their trips" ON "public"."room_type_counts" FOR DELETE USING (("accommodation_id" IN ( SELECT "ta"."id"
   FROM (("public"."trip_accommodations" "ta"
     JOIN "public"."trips" "t" ON (("ta"."trip_id" = "t"."id")))
     JOIN "public"."users" "u" ON (("t"."organisatie_id" = "u"."organisatie_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" && ARRAY['organisator'::"text"])))));



CREATE POLICY "Organisators can delete their guides" ON "public"."guides" FOR DELETE USING (("organisatie_id" IN ( SELECT "users"."organisatie_id"
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"]) AND ("users"."status" = 'actief'::"text")))));



CREATE POLICY "Organisators can delete their organisation's pilgrims" ON "public"."pilgrims" FOR DELETE USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"]) AND ("users"."organisatie_id" = "pilgrims"."organisatie_id")))));



CREATE POLICY "Organisators can delete their organisation's trips" ON "public"."trips" FOR DELETE USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."organisatie_id" = "trips"."organisatie_id") AND ("users"."role" && ARRAY['organisator'::"text"])))));



CREATE POLICY "Organisators can delete transport for their organisation's trip" ON "public"."trip_transport" FOR DELETE USING ((EXISTS ( SELECT 1
   FROM ("public"."trips"
     JOIN "public"."users" ON (("users"."organisatie_id" = "trips"."organisatie_id")))
  WHERE (("trips"."id" = "trip_transport"."trip_id") AND ("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"])))));



CREATE POLICY "Organisators can insert activities for their trips" ON "public"."activiteiten" FOR INSERT WITH CHECK (("reis_id" IN ( SELECT "trips"."id"
   FROM "public"."trips"
  WHERE ("trips"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"])))))));



CREATE POLICY "Organisators can insert guide documents table" ON "public"."guide_documents" FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM (("public"."guides" "g"
     JOIN "public"."organisaties" "o" ON (("g"."organisatie_id" = "o"."id")))
     JOIN "public"."users" "u" ON (("u"."organisatie_id" = "o"."id")))
  WHERE (("u"."id" = "auth"."uid"()) AND ("u"."role" && ARRAY['organisator'::"text"]) AND ("g"."id" = "guide_documents"."guide_id")))));



CREATE POLICY "Organisators can insert notes for their pilgrims" ON "public"."pilgrim_notes" FOR INSERT WITH CHECK (("pilgrim_id" IN ( SELECT "pilgrims"."id"
   FROM "public"."pilgrims"
  WHERE ("pilgrims"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"])))))));



CREATE POLICY "Organisators can insert relationships for their pilgrims" ON "public"."pilgrim_relationships" FOR INSERT WITH CHECK (("pilgrim_id" IN ( SELECT "pilgrims"."id"
   FROM "public"."pilgrims"
  WHERE ("pilgrims"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"])))))));



CREATE POLICY "Organisators can insert room assignments for their trips" ON "public"."room_assignments" FOR INSERT WITH CHECK (("room_availability_id" IN ( SELECT "ra"."id"
   FROM ((("public"."room_availability" "ra"
     JOIN "public"."trip_accommodations" "ta" ON (("ra"."accommodation_id" = "ta"."id")))
     JOIN "public"."trips" "t" ON (("ta"."trip_id" = "t"."id")))
     JOIN "public"."users" "u" ON (("t"."organisatie_id" = "u"."organisatie_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" && ARRAY['organisator'::"text"])))));



CREATE POLICY "Organisators can insert room availability for their trips" ON "public"."room_availability" FOR INSERT WITH CHECK (("accommodation_id" IN ( SELECT "ta"."id"
   FROM (("public"."trip_accommodations" "ta"
     JOIN "public"."trips" "t" ON (("ta"."trip_id" = "t"."id")))
     JOIN "public"."users" "u" ON (("t"."organisatie_id" = "u"."organisatie_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" && ARRAY['organisator'::"text"])))));



CREATE POLICY "Organisators can insert room type counts for their trips" ON "public"."room_type_counts" FOR INSERT WITH CHECK (("accommodation_id" IN ( SELECT "ta"."id"
   FROM (("public"."trip_accommodations" "ta"
     JOIN "public"."trips" "t" ON (("ta"."trip_id" = "t"."id")))
     JOIN "public"."users" "u" ON (("t"."organisatie_id" = "u"."organisatie_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" && ARRAY['organisator'::"text"])))));



CREATE POLICY "Organisators can insert their guides" ON "public"."guides" FOR INSERT WITH CHECK (("organisatie_id" IN ( SELECT "users"."organisatie_id"
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"]) AND ("users"."status" = 'actief'::"text")))));



CREATE POLICY "Organisators can manage activities for their trips" ON "public"."activiteiten" USING ((EXISTS ( SELECT 1
   FROM ("public"."trips" "t"
     JOIN "public"."users" "u" ON (("u"."organisatie_id" = "t"."organisatie_id")))
  WHERE (("t"."id" = "activiteiten"."reis_id") AND ("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" && ARRAY['organisator'::"text"]) AND ("u"."status" = 'active'::"text")))));



CREATE POLICY "Organisators can manage guide documents" ON "public"."guide_documents" USING ((EXISTS ( SELECT 1
   FROM ("public"."guides" "g"
     JOIN "public"."users" "u" ON (("u"."organisatie_id" = "g"."organisatie_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" && ARRAY['organisator'::"text"]) AND ("u"."status" = 'actief'::"text") AND ("g"."id" = "guide_documents"."guide_id")))));



CREATE POLICY "Organisators can manage guide travels" ON "public"."guide_travels" USING ((EXISTS ( SELECT 1
   FROM ("public"."guides" "g"
     JOIN "public"."users" "u" ON (("u"."organisatie_id" = "g"."organisatie_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" && ARRAY['organisator'::"text"]) AND ("u"."status" = 'actief'::"text") AND ("g"."id" = "guide_travels"."guide_id")))));



CREATE POLICY "Organisators can manage org pilgrim documents" ON "public"."pilgrim_documents" TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM ("public"."pilgrims" "p"
     JOIN "public"."users" "u" ON (("p"."organisatie_id" = "u"."organisatie_id")))
  WHERE (("p"."id" = "pilgrim_documents"."pilgrim_id") AND ("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" && ARRAY['organisator'::"text"])))));



CREATE POLICY "Organisators can manage pilgrims in their organization" ON "public"."pilgrims" USING ((EXISTS ( SELECT 1
   FROM "public"."users" "u"
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" && ARRAY['organisator'::"text"]) AND ("u"."status" = 'active'::"text") AND ("u"."organisatie_id" = "pilgrims"."organisatie_id")))));



CREATE POLICY "Organisators can manage their organization trips" ON "public"."trips" USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"]) AND ("users"."status" = 'active'::"text") AND ("users"."organisatie_id" = "trips"."organisatie_id")))));



CREATE POLICY "Organisators can manage trip pilgrims for their trips" ON "public"."trip_pilgrims" TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM ("public"."trips" "t"
     JOIN "public"."users" "u" ON (("u"."organisatie_id" = "t"."organisatie_id")))
  WHERE (("t"."id" = "trip_pilgrims"."trip_id") AND ("u"."auth_user_id" = "auth"."uid"()))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM ("public"."trips" "t"
     JOIN "public"."users" "u" ON (("u"."organisatie_id" = "t"."organisatie_id")))
  WHERE (("t"."id" = "trip_pilgrims"."trip_id") AND ("u"."auth_user_id" = "auth"."uid"())))));



CREATE POLICY "Organisators can update accommodations for their organisation's" ON "public"."trip_accommodations" FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM ("public"."trips"
     JOIN "public"."users" ON (("users"."organisatie_id" = "trips"."organisatie_id")))
  WHERE (("trips"."id" = "trip_accommodations"."trip_id") AND ("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"])))));



CREATE POLICY "Organisators can update activities for their trips" ON "public"."activiteiten" FOR UPDATE USING (("reis_id" IN ( SELECT "trips"."id"
   FROM "public"."trips"
  WHERE ("trips"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"])))))));



CREATE POLICY "Organisators can update flights for their organisation's trips" ON "public"."trip_flights" FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM ("public"."trips"
     JOIN "public"."users" ON (("users"."organisatie_id" = "trips"."organisatie_id")))
  WHERE (("trips"."id" = "trip_flights"."trip_id") AND ("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"])))));



CREATE POLICY "Organisators can update group pilgrim assignments" ON "public"."group_pilgrims" FOR UPDATE USING (("group_id" IN ( SELECT "g"."id"
   FROM ("public"."groups" "g"
     JOIN "public"."trips" "t" ON (("g"."trip_id" = "t"."id")))
  WHERE ("t"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"])))))));



CREATE POLICY "Organisators can update groups for their trips" ON "public"."groups" FOR UPDATE USING (("trip_id" IN ( SELECT "t"."id"
   FROM "public"."trips" "t"
  WHERE ("t"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"])))))));



CREATE POLICY "Organisators can update guide documents table" ON "public"."guide_documents" FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM (("public"."guides" "g"
     JOIN "public"."organisaties" "o" ON (("g"."organisatie_id" = "o"."id")))
     JOIN "public"."users" "u" ON (("u"."organisatie_id" = "o"."id")))
  WHERE (("u"."id" = "auth"."uid"()) AND ("u"."role" && ARRAY['organisator'::"text"]) AND ("g"."id" = "guide_documents"."guide_id")))));



CREATE POLICY "Organisators can update guides in their organisation" ON "public"."guides" FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"]) AND ("users"."status" = 'actief'::"text") AND ("users"."organisatie_id" = "guides"."organisatie_id")))));



CREATE POLICY "Organisators can update notes for their pilgrims" ON "public"."pilgrim_notes" FOR UPDATE USING (("pilgrim_id" IN ( SELECT "pilgrims"."id"
   FROM "public"."pilgrims"
  WHERE ("pilgrims"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"])))))));



CREATE POLICY "Organisators can update relationships for their pilgrims" ON "public"."pilgrim_relationships" FOR UPDATE USING (("pilgrim_id" IN ( SELECT "pilgrims"."id"
   FROM "public"."pilgrims"
  WHERE ("pilgrims"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"])))))));



CREATE POLICY "Organisators can update room assignments for their trips" ON "public"."room_assignments" FOR UPDATE USING (("room_availability_id" IN ( SELECT "ra"."id"
   FROM ((("public"."room_availability" "ra"
     JOIN "public"."trip_accommodations" "ta" ON (("ra"."accommodation_id" = "ta"."id")))
     JOIN "public"."trips" "t" ON (("ta"."trip_id" = "t"."id")))
     JOIN "public"."users" "u" ON (("t"."organisatie_id" = "u"."organisatie_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" && ARRAY['organisator'::"text"])))));



CREATE POLICY "Organisators can update room availability for their trips" ON "public"."room_availability" FOR UPDATE USING (("accommodation_id" IN ( SELECT "ta"."id"
   FROM (("public"."trip_accommodations" "ta"
     JOIN "public"."trips" "t" ON (("ta"."trip_id" = "t"."id")))
     JOIN "public"."users" "u" ON (("t"."organisatie_id" = "u"."organisatie_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" && ARRAY['organisator'::"text"])))));



CREATE POLICY "Organisators can update room type counts for their trips" ON "public"."room_type_counts" FOR UPDATE USING (("accommodation_id" IN ( SELECT "ta"."id"
   FROM (("public"."trip_accommodations" "ta"
     JOIN "public"."trips" "t" ON (("ta"."trip_id" = "t"."id")))
     JOIN "public"."users" "u" ON (("t"."organisatie_id" = "u"."organisatie_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" && ARRAY['organisator'::"text"])))));



CREATE POLICY "Organisators can update their guides" ON "public"."guides" FOR UPDATE USING (("organisatie_id" IN ( SELECT "users"."organisatie_id"
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"]) AND ("users"."status" = 'actief'::"text")))));



CREATE POLICY "Organisators can update their organisation's pilgrims" ON "public"."pilgrims" FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"]) AND ("users"."organisatie_id" = "pilgrims"."organisatie_id")))));



CREATE POLICY "Organisators can update their organisation's trips" ON "public"."trips" FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."organisatie_id" = "trips"."organisatie_id") AND ("users"."role" && ARRAY['organisator'::"text"])))));



CREATE POLICY "Organisators can update their own organisation" ON "public"."organisaties" FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"]) AND ("users"."organisatie_id" = "organisaties"."id")))));



CREATE POLICY "Organisators can update their trip settings" ON "public"."trip_settings" FOR UPDATE USING (("organisatie_id" IN ( SELECT "users"."organisatie_id"
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"])))));



CREATE POLICY "Organisators can update transport for their organisation's trip" ON "public"."trip_transport" FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM ("public"."trips"
     JOIN "public"."users" ON (("users"."organisatie_id" = "trips"."organisatie_id")))
  WHERE (("trips"."id" = "trip_transport"."trip_id") AND ("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"])))));



CREATE POLICY "Organisators can view activities for their trips" ON "public"."activiteiten" FOR SELECT USING (("reis_id" IN ( SELECT "trips"."id"
   FROM "public"."trips"
  WHERE ("trips"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"])))))));



CREATE POLICY "Organisators can view group pilgrim assignments" ON "public"."group_pilgrims" FOR SELECT USING (("group_id" IN ( SELECT "g"."id"
   FROM ("public"."groups" "g"
     JOIN "public"."trips" "t" ON (("g"."trip_id" = "t"."id")))
  WHERE ("t"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"])))))));



CREATE POLICY "Organisators can view group pilgrims for their trips" ON "public"."group_pilgrims" FOR SELECT USING (("group_id" IN ( SELECT "groups"."id"
   FROM "public"."groups"
  WHERE ("groups"."trip_id" IN ( SELECT "trips"."id"
           FROM "public"."trips"
          WHERE ("trips"."organisatie_id" IN ( SELECT "users"."organisatie_id"
                   FROM "public"."users"
                  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"])))))))));



CREATE POLICY "Organisators can view groups for their trips" ON "public"."groups" FOR SELECT USING (("trip_id" IN ( SELECT "t"."id"
   FROM "public"."trips" "t"
  WHERE ("t"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"])))))));



CREATE POLICY "Organisators can view guide documents" ON "public"."guide_documents" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM ("public"."guides" "g"
     JOIN "public"."users" "u" ON (("u"."organisatie_id" = "g"."organisatie_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" && ARRAY['organisator'::"text"]) AND ("u"."status" = 'actief'::"text") AND ("g"."id" = "guide_documents"."guide_id")))));



CREATE POLICY "Organisators can view guide documents table" ON "public"."guide_documents" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM (("public"."guides" "g"
     JOIN "public"."organisaties" "o" ON (("g"."organisatie_id" = "o"."id")))
     JOIN "public"."users" "u" ON (("u"."organisatie_id" = "o"."id")))
  WHERE (("u"."id" = "auth"."uid"()) AND ("u"."role" && ARRAY['organisator'::"text"]) AND ("g"."id" = "guide_documents"."guide_id")))));



CREATE POLICY "Organisators can view guide travels" ON "public"."guide_travels" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM ("public"."guides" "g"
     JOIN "public"."users" "u" ON (("u"."organisatie_id" = "g"."organisatie_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" && ARRAY['organisator'::"text"]) AND ("u"."status" = 'actief'::"text") AND ("g"."id" = "guide_travels"."guide_id")))));



CREATE POLICY "Organisators can view notes for their pilgrims" ON "public"."pilgrim_notes" FOR SELECT USING (("pilgrim_id" IN ( SELECT "pilgrims"."id"
   FROM "public"."pilgrims"
  WHERE ("pilgrims"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"])))))));



CREATE POLICY "Organisators can view relationships for their pilgrims" ON "public"."pilgrim_relationships" FOR SELECT USING (("pilgrim_id" IN ( SELECT "pilgrims"."id"
   FROM "public"."pilgrims"
  WHERE ("pilgrims"."organisatie_id" IN ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"])))))));



CREATE POLICY "Organisators can view room assignments for their trips" ON "public"."room_assignments" FOR SELECT USING (("room_availability_id" IN ( SELECT "ra"."id"
   FROM ((("public"."room_availability" "ra"
     JOIN "public"."trip_accommodations" "ta" ON (("ra"."accommodation_id" = "ta"."id")))
     JOIN "public"."trips" "t" ON (("ta"."trip_id" = "t"."id")))
     JOIN "public"."users" "u" ON (("t"."organisatie_id" = "u"."organisatie_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" && ARRAY['organisator'::"text"])))));



CREATE POLICY "Organisators can view room availability for their trips" ON "public"."room_availability" FOR SELECT USING (("accommodation_id" IN ( SELECT "ta"."id"
   FROM (("public"."trip_accommodations" "ta"
     JOIN "public"."trips" "t" ON (("ta"."trip_id" = "t"."id")))
     JOIN "public"."users" "u" ON (("t"."organisatie_id" = "u"."organisatie_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" && ARRAY['organisator'::"text"])))));



CREATE POLICY "Organisators can view room type counts for their trips" ON "public"."room_type_counts" FOR SELECT USING (("accommodation_id" IN ( SELECT "ta"."id"
   FROM (("public"."trip_accommodations" "ta"
     JOIN "public"."trips" "t" ON (("ta"."trip_id" = "t"."id")))
     JOIN "public"."users" "u" ON (("t"."organisatie_id" = "u"."organisatie_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."role" && ARRAY['organisator'::"text"])))));



CREATE POLICY "Organisators can view their guides" ON "public"."guides" FOR SELECT USING (("organisatie_id" IN ( SELECT "users"."organisatie_id"
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"]) AND ("users"."status" = 'actief'::"text")))));



CREATE POLICY "Organisators can view their organisation's pilgrims" ON "public"."pilgrims" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"]) AND ("users"."organisatie_id" = "pilgrims"."organisatie_id")))));



CREATE POLICY "Organisators can view their organisation's trip accommodations" ON "public"."trip_accommodations" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM ("public"."trips"
     JOIN "public"."users" ON (("users"."organisatie_id" = "trips"."organisatie_id")))
  WHERE (("trips"."id" = "trip_accommodations"."trip_id") AND ("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"])))));



CREATE POLICY "Organisators can view their organisation's trip flights" ON "public"."trip_flights" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM ("public"."trips"
     JOIN "public"."users" ON (("users"."organisatie_id" = "trips"."organisatie_id")))
  WHERE (("trips"."id" = "trip_flights"."trip_id") AND ("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"])))));



CREATE POLICY "Organisators can view their organisation's trip transport" ON "public"."trip_transport" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM ("public"."trips"
     JOIN "public"."users" ON (("users"."organisatie_id" = "trips"."organisatie_id")))
  WHERE (("trips"."id" = "trip_transport"."trip_id") AND ("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"])))));



CREATE POLICY "Organisators can view their organisation's trips" ON "public"."trips" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."organisatie_id" = "trips"."organisatie_id") AND ("users"."role" && ARRAY['organisator'::"text"])))));



CREATE POLICY "Organisators can view their own guides" ON "public"."guides" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"]) AND ("users"."status" = 'actief'::"text") AND ("users"."organisatie_id" = "guides"."organisatie_id")))));



CREATE POLICY "Organisators can view their own organisation" ON "public"."organisaties" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"]) AND ("users"."organisatie_id" = "organisaties"."id")))));



CREATE POLICY "Organisators can view their trip settings" ON "public"."trip_settings" FOR SELECT USING (("organisatie_id" IN ( SELECT "users"."organisatie_id"
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['organisator'::"text"])))));



CREATE POLICY "Organisators simple select trip_pilgrims" ON "public"."trip_pilgrims" FOR SELECT TO "authenticated" USING (("trip_id" IN ( SELECT "trips"."id"
   FROM "public"."trips"
  WHERE ("trips"."organisatie_id" = ( SELECT "users"."organisatie_id"
           FROM "public"."users"
          WHERE ("users"."auth_user_id" = "auth"."uid"())
         LIMIT 1)))));



CREATE POLICY "Organizers can manage unassigned pilgrim reasons for their acco" ON "public"."unassigned_pilgrim_reasons" USING (("accommodation_id" IN ( SELECT "ta"."id"
   FROM (("public"."trip_accommodations" "ta"
     JOIN "public"."trips" "t" ON (("ta"."trip_id" = "t"."id")))
     JOIN "public"."users" "u" ON (("t"."organisatie_id" = "u"."organisatie_id")))
  WHERE (("u"."id" = "auth"."uid"()) AND ("u"."role" && ARRAY['organisator'::"text"])))));



CREATE POLICY "Pilgrims can delete own documents" ON "public"."pilgrim_documents" FOR DELETE TO "authenticated" USING (("pilgrim_id" IN ( SELECT "pilgrims"."id"
   FROM "public"."pilgrims"
  WHERE ("pilgrims"."auth_user_id" = "auth"."uid"()))));



CREATE POLICY "Pilgrims can insert own documents" ON "public"."pilgrim_documents" FOR INSERT TO "authenticated" WITH CHECK (("pilgrim_id" IN ( SELECT "pilgrims"."id"
   FROM "public"."pilgrims"
  WHERE ("pilgrims"."auth_user_id" = "auth"."uid"()))));



CREATE POLICY "Pilgrims can update their own data" ON "public"."pilgrims" FOR UPDATE USING (("auth_user_id" = "auth"."uid"()));



CREATE POLICY "Pilgrims can view activities for their trip" ON "public"."activiteiten" FOR SELECT TO "authenticated" USING (("reis_id" IN ( SELECT "public"."get_my_trip_ids"() AS "get_my_trip_ids")));



CREATE POLICY "Pilgrims can view own documents" ON "public"."pilgrim_documents" FOR SELECT TO "authenticated" USING (("pilgrim_id" IN ( SELECT "pilgrims"."id"
   FROM "public"."pilgrims"
  WHERE ("pilgrims"."auth_user_id" = "auth"."uid"()))));



CREATE POLICY "Pilgrims can view own group assignments" ON "public"."group_pilgrims" FOR SELECT TO "authenticated" USING (("pilgrim_id" IN ( SELECT "pilgrims"."id"
   FROM "public"."pilgrims"
  WHERE ("pilgrims"."auth_user_id" = "auth"."uid"()))));



CREATE POLICY "Pilgrims can view own room" ON "public"."room_availability" FOR SELECT TO "authenticated" USING (("id" IN ( SELECT "public"."get_my_room_ids"() AS "get_my_room_ids")));



CREATE POLICY "Pilgrims can view own room assignments" ON "public"."room_assignments" FOR SELECT TO "authenticated" USING (("room_availability_id" IN ( SELECT "public"."get_my_room_ids"() AS "get_my_room_ids")));



CREATE POLICY "Pilgrims can view their assigned trips" ON "public"."trips" FOR SELECT TO "authenticated" USING (("id" IN ( SELECT "public"."get_my_trip_ids"() AS "get_my_trip_ids")));



CREATE POLICY "Pilgrims can view their own data" ON "public"."pilgrims" FOR SELECT USING (("auth_user_id" = "auth"."uid"()));



CREATE POLICY "Pilgrims can view their own trip assignments" ON "public"."trip_pilgrims" FOR SELECT TO "authenticated" USING (("pilgrim_id" = "public"."get_my_pilgrim_id"()));



CREATE POLICY "Pilgrims can view trip accommodations" ON "public"."trip_accommodations" FOR SELECT TO "authenticated" USING (("trip_id" IN ( SELECT "tp"."trip_id"
   FROM ("public"."trip_pilgrims" "tp"
     JOIN "public"."pilgrims" "p" ON (("tp"."pilgrim_id" = "p"."id")))
  WHERE ("p"."auth_user_id" = "auth"."uid"()))));



CREATE POLICY "Pilgrims can view trip flights" ON "public"."trip_flights" FOR SELECT TO "authenticated" USING (("trip_id" IN ( SELECT "tp"."trip_id"
   FROM ("public"."trip_pilgrims" "tp"
     JOIN "public"."pilgrims" "p" ON (("tp"."pilgrim_id" = "p"."id")))
  WHERE ("p"."auth_user_id" = "auth"."uid"()))));



CREATE POLICY "Pilgrims can view trip transport" ON "public"."trip_transport" FOR SELECT TO "authenticated" USING (("trip_id" IN ( SELECT "tp"."trip_id"
   FROM ("public"."trip_pilgrims" "tp"
     JOIN "public"."pilgrims" "p" ON (("tp"."pilgrim_id" = "p"."id")))
  WHERE ("p"."auth_user_id" = "auth"."uid"()))));



CREATE POLICY "Pilgrims manage own responses" ON "public"."activity_responses" USING (("pilgrim_id" = "public"."get_my_pilgrim_id"())) WITH CHECK (("pilgrim_id" = "public"."get_my_pilgrim_id"()));



CREATE POLICY "Public questions read" ON "public"."survey_questions" FOR SELECT USING (true);



CREATE POLICY "Service role can manage all sequences" ON "public"."organisation_sequences" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "User insert answers" ON "public"."survey_answers" FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."survey_submissions"
  WHERE (("survey_submissions"."id" = "survey_answers"."submission_id") AND ("survey_submissions"."user_id" = "auth"."uid"())))));



CREATE POLICY "User insert submission" ON "public"."survey_submissions" FOR INSERT WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "User select submission" ON "public"."survey_submissions" FOR SELECT USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users beheren codes van eigen organisatie" ON "public"."discount_codes" USING (("organisatie_id" IN ( SELECT "u"."organisatie_id"
   FROM "public"."users" "u"
  WHERE ("u"."auth_user_id" = "auth"."uid"())))) WITH CHECK (("organisatie_id" IN ( SELECT "u"."organisatie_id"
   FROM "public"."users" "u"
  WHERE ("u"."auth_user_id" = "auth"."uid"()))));



CREATE POLICY "Users can manage own tokens" ON "public"."user_fcm_tokens" USING (("auth"."uid"() = "user_id")) WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can read own profile" ON "public"."users" FOR SELECT USING (("auth"."uid"() = "auth_user_id"));



CREATE POLICY "Users can update own org alerts" ON "public"."org_alerts" FOR UPDATE USING (("organisatie_id" IN ( SELECT "users"."organisatie_id"
   FROM "public"."users"
  WHERE ("users"."auth_user_id" = "auth"."uid"()))));



CREATE POLICY "Users can view notifications" ON "public"."app_notifications" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Users can view organization subscriptions" ON "public"."organization_subscriptions" FOR SELECT USING (((EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."role" && ARRAY['admin'::"text"]) AND ("users"."status" = 'actief'::"text")))) OR (EXISTS ( SELECT 1
   FROM "public"."users"
  WHERE (("users"."auth_user_id" = "auth"."uid"()) AND ("users"."organisatie_id" = "organization_subscriptions"."organisatie_id") AND ("users"."status" = 'actief'::"text"))))));



CREATE POLICY "Users can view own org alerts" ON "public"."org_alerts" FOR SELECT USING (("organisatie_id" IN ( SELECT "users"."organisatie_id"
   FROM "public"."users"
  WHERE ("users"."auth_user_id" = "auth"."uid"()))));



CREATE POLICY "Users zien codes van eigen organisatie" ON "public"."discount_codes" FOR SELECT USING (("organisatie_id" IN ( SELECT "u"."organisatie_id"
   FROM "public"."users" "u"
  WHERE ("u"."auth_user_id" = "auth"."uid"()))));



ALTER TABLE "public"."activiteiten" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."activity_responses" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."app_notifications" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."booking_analytics_events" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."booking_notes" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "booking_notes_delete_authenticated" ON "public"."booking_notes" FOR DELETE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM ("public"."users" "u"
     JOIN "public"."bookings" "b" ON (("b"."id" = "booking_notes"."booking_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."organisatie_id" = "b"."organisation_id")))));



CREATE POLICY "booking_notes_delete_service_role" ON "public"."booking_notes" FOR DELETE TO "service_role" USING (true);



CREATE POLICY "booking_notes_insert_authenticated" ON "public"."booking_notes" FOR INSERT TO "authenticated" WITH CHECK (((EXISTS ( SELECT 1
   FROM ("public"."users" "u"
     JOIN "public"."bookings" "b" ON (("b"."id" = "booking_notes"."booking_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."organisatie_id" = "b"."organisation_id")))) AND ("user_id" = ( SELECT "u"."id"
   FROM "public"."users" "u"
  WHERE ("u"."auth_user_id" = "auth"."uid"())))));



CREATE POLICY "booking_notes_insert_service_role" ON "public"."booking_notes" FOR INSERT TO "service_role" WITH CHECK (true);



CREATE POLICY "booking_notes_select_authenticated" ON "public"."booking_notes" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM ("public"."users" "u"
     JOIN "public"."bookings" "b" ON (("b"."id" = "booking_notes"."booking_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."organisatie_id" = "b"."organisation_id")))));



CREATE POLICY "booking_notes_select_service_role" ON "public"."booking_notes" FOR SELECT TO "service_role" USING (true);



CREATE POLICY "booking_notes_update_authenticated" ON "public"."booking_notes" FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM ("public"."users" "u"
     JOIN "public"."bookings" "b" ON (("b"."id" = "booking_notes"."booking_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."organisatie_id" = "b"."organisation_id"))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM ("public"."users" "u"
     JOIN "public"."bookings" "b" ON (("b"."id" = "booking_notes"."booking_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."organisatie_id" = "b"."organisation_id")))));



CREATE POLICY "booking_notes_update_service_role" ON "public"."booking_notes" FOR UPDATE TO "service_role" USING (true) WITH CHECK (true);



ALTER TABLE "public"."booking_payments" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "booking_payments_delete_service_role" ON "public"."booking_payments" FOR DELETE TO "service_role" USING (true);



CREATE POLICY "booking_payments_insert_service_role" ON "public"."booking_payments" FOR INSERT TO "service_role" WITH CHECK (true);



CREATE POLICY "booking_payments_select_authenticated" ON "public"."booking_payments" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM ("public"."users" "u"
     JOIN "public"."bookings" "b" ON (("b"."id" = "booking_payments"."booking_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."organisatie_id" = "b"."organisation_id")))));



CREATE POLICY "booking_payments_select_service_role" ON "public"."booking_payments" FOR SELECT TO "service_role" USING (true);



CREATE POLICY "booking_payments_update_service_role" ON "public"."booking_payments" FOR UPDATE TO "service_role" USING (true) WITH CHECK (true);



ALTER TABLE "public"."booking_pilgrims" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "booking_pilgrims_delete_authenticated" ON "public"."booking_pilgrims" FOR DELETE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM ("public"."users" "u"
     JOIN "public"."bookings" "b" ON (("b"."id" = "booking_pilgrims"."booking_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."organisatie_id" = "b"."organisation_id")))));



CREATE POLICY "booking_pilgrims_delete_service_role" ON "public"."booking_pilgrims" FOR DELETE TO "service_role" USING (true);



CREATE POLICY "booking_pilgrims_insert_service_role" ON "public"."booking_pilgrims" FOR INSERT TO "service_role" WITH CHECK (true);



CREATE POLICY "booking_pilgrims_select_authenticated" ON "public"."booking_pilgrims" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM ("public"."users" "u"
     JOIN "public"."bookings" "b" ON (("b"."id" = "booking_pilgrims"."booking_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."organisatie_id" = "b"."organisation_id")))));



CREATE POLICY "booking_pilgrims_select_service_role" ON "public"."booking_pilgrims" FOR SELECT TO "service_role" USING (true);



CREATE POLICY "booking_pilgrims_update_authenticated" ON "public"."booking_pilgrims" FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM ("public"."users" "u"
     JOIN "public"."bookings" "b" ON (("b"."id" = "booking_pilgrims"."booking_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."organisatie_id" = "b"."organisation_id"))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM ("public"."users" "u"
     JOIN "public"."bookings" "b" ON (("b"."id" = "booking_pilgrims"."booking_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."organisatie_id" = "b"."organisation_id")))));



CREATE POLICY "booking_pilgrims_update_service_role" ON "public"."booking_pilgrims" FOR UPDATE TO "service_role" USING (true) WITH CHECK (true);



ALTER TABLE "public"."bookings" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "bookings_delete_authenticated" ON "public"."bookings" FOR DELETE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."users" "u"
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."organisatie_id" = "bookings"."organisation_id")))));



CREATE POLICY "bookings_delete_service_role" ON "public"."bookings" FOR DELETE TO "service_role" USING (true);



CREATE POLICY "bookings_insert_service_role" ON "public"."bookings" FOR INSERT TO "service_role" WITH CHECK (true);



CREATE POLICY "bookings_select_authenticated" ON "public"."bookings" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."users" "u"
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."organisatie_id" = "bookings"."organisation_id")))));



CREATE POLICY "bookings_select_service_role" ON "public"."bookings" FOR SELECT TO "service_role" USING (true);



CREATE POLICY "bookings_update_authenticated" ON "public"."bookings" FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."users" "u"
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."organisatie_id" = "bookings"."organisation_id"))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."users" "u"
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."organisatie_id" = "bookings"."organisation_id")))));



CREATE POLICY "bookings_update_service_role" ON "public"."bookings" FOR UPDATE TO "service_role" USING (true) WITH CHECK (true);



ALTER TABLE "public"."discount_code_trips" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."discount_codes" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."duas" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."group_pilgrims" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."groups" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."guide_documents" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."guide_travels" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."guides" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "invoices_insert_authenticated" ON "public"."invoices" FOR INSERT TO "authenticated" WITH CHECK ((EXISTS ( SELECT 1
   FROM ("public"."bookings" "b"
     JOIN "public"."users" "u" ON (("u"."organisatie_id" = "b"."organisation_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("b"."id" = "invoices"."booking_id")))));



CREATE POLICY "invoices_insert_service_role" ON "public"."invoices" FOR INSERT TO "service_role" WITH CHECK (true);



CREATE POLICY "invoices_select_authenticated" ON "public"."invoices" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM ("public"."bookings" "b"
     JOIN "public"."users" "u" ON (("u"."organisatie_id" = "b"."organisation_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("b"."id" = "invoices"."booking_id")))));



CREATE POLICY "invoices_select_service_role" ON "public"."invoices" FOR SELECT TO "service_role" USING (true);



CREATE POLICY "invoices_update_authenticated" ON "public"."invoices" FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM ("public"."bookings" "b"
     JOIN "public"."users" "u" ON (("u"."organisatie_id" = "b"."organisation_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("b"."id" = "invoices"."booking_id"))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM ("public"."bookings" "b"
     JOIN "public"."users" "u" ON (("u"."organisatie_id" = "b"."organisation_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("b"."id" = "invoices"."booking_id")))));



CREATE POLICY "invoices_update_service_role" ON "public"."invoices" FOR UPDATE TO "service_role" USING (true) WITH CHECK (true);



ALTER TABLE "public"."mail_logs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."org_alerts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."organisaties" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."organisation_sequences" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."organization_booking_settings" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "organization_booking_settings_delete_authenticated" ON "public"."organization_booking_settings" FOR DELETE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."users" "u"
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."organisatie_id" = "organization_booking_settings"."organisatie_id")))));



CREATE POLICY "organization_booking_settings_delete_service_role" ON "public"."organization_booking_settings" FOR DELETE TO "service_role" USING (true);



CREATE POLICY "organization_booking_settings_insert_authenticated" ON "public"."organization_booking_settings" FOR INSERT TO "authenticated" WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."users" "u"
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."organisatie_id" = "organization_booking_settings"."organisatie_id")))));



CREATE POLICY "organization_booking_settings_insert_service_role" ON "public"."organization_booking_settings" FOR INSERT TO "service_role" WITH CHECK (true);



CREATE POLICY "organization_booking_settings_select_anon" ON "public"."organization_booking_settings" FOR SELECT TO "anon" USING (true);



CREATE POLICY "organization_booking_settings_select_authenticated" ON "public"."organization_booking_settings" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."users" "u"
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."organisatie_id" = "organization_booking_settings"."organisatie_id")))));



CREATE POLICY "organization_booking_settings_select_service_role" ON "public"."organization_booking_settings" FOR SELECT TO "service_role" USING (true);



CREATE POLICY "organization_booking_settings_update_authenticated" ON "public"."organization_booking_settings" FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."users" "u"
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."organisatie_id" = "organization_booking_settings"."organisatie_id"))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."users" "u"
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."organisatie_id" = "organization_booking_settings"."organisatie_id")))));



CREATE POLICY "organization_booking_settings_update_service_role" ON "public"."organization_booking_settings" FOR UPDATE TO "service_role" USING (true) WITH CHECK (true);



ALTER TABLE "public"."organization_invoice_payments" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."organization_invoice_sequences" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "organization_invoice_sequences_authenticated" ON "public"."organization_invoice_sequences" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."users" "u"
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."organisatie_id" = "organization_invoice_sequences"."organization_id")))));



CREATE POLICY "organization_invoice_sequences_service_role" ON "public"."organization_invoice_sequences" TO "service_role" USING (true) WITH CHECK (true);



ALTER TABLE "public"."organization_subscriptions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."pilgrim_documents" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."pilgrim_notes" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."pilgrim_relationships" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."pilgrims" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."room_assignments" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."room_availability" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."room_type_counts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."subscription_plans" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."survey_answers" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."survey_questions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."survey_submissions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."trip_accommodations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."trip_booking_settings" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "trip_booking_settings_delete_authenticated" ON "public"."trip_booking_settings" FOR DELETE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM ("public"."users" "u"
     JOIN "public"."trips" "t" ON (("t"."id" = "trip_booking_settings"."trip_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."organisatie_id" = "t"."organisatie_id")))));



CREATE POLICY "trip_booking_settings_delete_service_role" ON "public"."trip_booking_settings" FOR DELETE TO "service_role" USING (true);



CREATE POLICY "trip_booking_settings_insert_authenticated" ON "public"."trip_booking_settings" FOR INSERT TO "authenticated" WITH CHECK ((EXISTS ( SELECT 1
   FROM ("public"."users" "u"
     JOIN "public"."trips" "t" ON (("t"."id" = "trip_booking_settings"."trip_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."organisatie_id" = "t"."organisatie_id")))));



CREATE POLICY "trip_booking_settings_insert_service_role" ON "public"."trip_booking_settings" FOR INSERT TO "service_role" WITH CHECK (true);



CREATE POLICY "trip_booking_settings_select_anon" ON "public"."trip_booking_settings" FOR SELECT TO "anon" USING (true);



CREATE POLICY "trip_booking_settings_select_authenticated" ON "public"."trip_booking_settings" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM ("public"."users" "u"
     JOIN "public"."trips" "t" ON (("t"."id" = "trip_booking_settings"."trip_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."organisatie_id" = "t"."organisatie_id")))));



CREATE POLICY "trip_booking_settings_select_service_role" ON "public"."trip_booking_settings" FOR SELECT TO "service_role" USING (true);



CREATE POLICY "trip_booking_settings_update_authenticated" ON "public"."trip_booking_settings" FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM ("public"."users" "u"
     JOIN "public"."trips" "t" ON (("t"."id" = "trip_booking_settings"."trip_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."organisatie_id" = "t"."organisatie_id"))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM ("public"."users" "u"
     JOIN "public"."trips" "t" ON (("t"."id" = "trip_booking_settings"."trip_id")))
  WHERE (("u"."auth_user_id" = "auth"."uid"()) AND ("u"."organisatie_id" = "t"."organisatie_id")))));



CREATE POLICY "trip_booking_settings_update_service_role" ON "public"."trip_booking_settings" FOR UPDATE TO "service_role" USING (true) WITH CHECK (true);



ALTER TABLE "public"."trip_flights" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."trip_pilgrims" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."trip_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."trip_transport" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."trips" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."umrah_steps" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."user_dua_favorites" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."user_dua_topics" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."user_fcm_tokens" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."users" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "users_read_admin" ON "public"."users" FOR SELECT TO "authenticated" USING ("public"."is_admin"());



CREATE POLICY "users_read_org_members" ON "public"."users" FOR SELECT TO "authenticated" USING (("public"."is_organisator"() AND ("organisatie_id" = ANY ("public"."get_user_organisatie_ids"("auth"."uid"())))));



CREATE POLICY "users_read_self" ON "public"."users" FOR SELECT TO "authenticated" USING (("auth_user_id" = "auth"."uid"()));



CREATE POLICY "users_update_self" ON "public"."users" FOR UPDATE TO "authenticated" USING (("auth_user_id" = "auth"."uid"()));



CREATE POLICY "users_write_admin" ON "public"."users" TO "authenticated" USING ("public"."is_admin"());





ALTER PUBLICATION "supabase_realtime" OWNER TO "postgres";






ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "public"."activiteiten";



ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "public"."activity_responses";



ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "public"."app_notifications";






GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";



GRANT ALL ON FUNCTION "public"."gtrgm_in"("cstring") TO "postgres";
GRANT ALL ON FUNCTION "public"."gtrgm_in"("cstring") TO "anon";
GRANT ALL ON FUNCTION "public"."gtrgm_in"("cstring") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gtrgm_in"("cstring") TO "service_role";



GRANT ALL ON FUNCTION "public"."gtrgm_out"("public"."gtrgm") TO "postgres";
GRANT ALL ON FUNCTION "public"."gtrgm_out"("public"."gtrgm") TO "anon";
GRANT ALL ON FUNCTION "public"."gtrgm_out"("public"."gtrgm") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gtrgm_out"("public"."gtrgm") TO "service_role";

























































































































































GRANT ALL ON FUNCTION "public"."auto_add_admin_to_whitelist"() TO "anon";
GRANT ALL ON FUNCTION "public"."auto_add_admin_to_whitelist"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."auto_add_admin_to_whitelist"() TO "service_role";



GRANT ALL ON FUNCTION "public"."bulk_upsert_room_type_counts"("_param_accommodation_id" "uuid", "_param_counts" "jsonb") TO "anon";
GRANT ALL ON FUNCTION "public"."bulk_upsert_room_type_counts"("_param_accommodation_id" "uuid", "_param_counts" "jsonb") TO "authenticated";
GRANT ALL ON FUNCTION "public"."bulk_upsert_room_type_counts"("_param_accommodation_id" "uuid", "_param_counts" "jsonb") TO "service_role";



GRANT ALL ON FUNCTION "public"."calculate_trip_status"("start_date" "date", "end_date" "date") TO "anon";
GRANT ALL ON FUNCTION "public"."calculate_trip_status"("start_date" "date", "end_date" "date") TO "authenticated";
GRANT ALL ON FUNCTION "public"."calculate_trip_status"("start_date" "date", "end_date" "date") TO "service_role";



GRANT ALL ON FUNCTION "public"."check_discount_org_match"() TO "anon";
GRANT ALL ON FUNCTION "public"."check_discount_org_match"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."check_discount_org_match"() TO "service_role";



GRANT ALL ON FUNCTION "public"."check_unique_active_discount_code"() TO "anon";
GRANT ALL ON FUNCTION "public"."check_unique_active_discount_code"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."check_unique_active_discount_code"() TO "service_role";



GRANT ALL ON FUNCTION "public"."cleanup_specific_orphan_auth_user"("p_auth_user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."cleanup_specific_orphan_auth_user"("p_auth_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cleanup_specific_orphan_auth_user"("p_auth_user_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."copy_room_data"("_source_acc_id" "uuid", "_target_acc_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."copy_room_data"("_source_acc_id" "uuid", "_target_acc_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."copy_room_data"("_source_acc_id" "uuid", "_target_acc_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."create_organisation_sequence"() TO "anon";
GRANT ALL ON FUNCTION "public"."create_organisation_sequence"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."create_organisation_sequence"() TO "service_role";



GRANT ALL ON FUNCTION "public"."generate_slug"("input_text" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."generate_slug"("input_text" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."generate_slug"("input_text" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."get_activity_stats"("activity_ids" "uuid"[]) TO "anon";
GRANT ALL ON FUNCTION "public"."get_activity_stats"("activity_ids" "uuid"[]) TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_activity_stats"("activity_ids" "uuid"[]) TO "service_role";



GRANT ALL ON FUNCTION "public"."get_analytics_devices"("p_trip_ids" "uuid"[], "p_start_date" timestamp with time zone, "p_end_date" timestamp with time zone) TO "anon";
GRANT ALL ON FUNCTION "public"."get_analytics_devices"("p_trip_ids" "uuid"[], "p_start_date" timestamp with time zone, "p_end_date" timestamp with time zone) TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_analytics_devices"("p_trip_ids" "uuid"[], "p_start_date" timestamp with time zone, "p_end_date" timestamp with time zone) TO "service_role";



GRANT ALL ON FUNCTION "public"."get_analytics_funnel"("p_trip_ids" "uuid"[], "p_start_date" timestamp with time zone, "p_end_date" timestamp with time zone) TO "anon";
GRANT ALL ON FUNCTION "public"."get_analytics_funnel"("p_trip_ids" "uuid"[], "p_start_date" timestamp with time zone, "p_end_date" timestamp with time zone) TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_analytics_funnel"("p_trip_ids" "uuid"[], "p_start_date" timestamp with time zone, "p_end_date" timestamp with time zone) TO "service_role";



GRANT ALL ON FUNCTION "public"."get_auth_guide_id"() TO "anon";
GRANT ALL ON FUNCTION "public"."get_auth_guide_id"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_auth_guide_id"() TO "service_role";



GRANT ALL ON FUNCTION "public"."get_guide_trip_ids"() TO "anon";
GRANT ALL ON FUNCTION "public"."get_guide_trip_ids"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_guide_trip_ids"() TO "service_role";



GRANT ALL ON FUNCTION "public"."get_my_assigned_room_ids"() TO "anon";
GRANT ALL ON FUNCTION "public"."get_my_assigned_room_ids"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_my_assigned_room_ids"() TO "service_role";



GRANT ALL ON FUNCTION "public"."get_my_pilgrim_id"() TO "anon";
GRANT ALL ON FUNCTION "public"."get_my_pilgrim_id"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_my_pilgrim_id"() TO "service_role";



GRANT ALL ON FUNCTION "public"."get_my_room_ids"() TO "anon";
GRANT ALL ON FUNCTION "public"."get_my_room_ids"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_my_room_ids"() TO "service_role";



GRANT ALL ON FUNCTION "public"."get_my_trip_ids"() TO "anon";
GRANT ALL ON FUNCTION "public"."get_my_trip_ids"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_my_trip_ids"() TO "service_role";



GRANT ALL ON FUNCTION "public"."get_pilgrim_mail_logs"("target_email" "text", "target_organisation_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."get_pilgrim_mail_logs"("target_email" "text", "target_organisation_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_pilgrim_mail_logs"("target_email" "text", "target_organisation_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."get_pilgrim_room_details"() TO "anon";
GRANT ALL ON FUNCTION "public"."get_pilgrim_room_details"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_pilgrim_room_details"() TO "service_role";



GRANT ALL ON FUNCTION "public"."get_pilgrims_with_trip_windows"("p_organisatie_id" "uuid", "p_current_date" "date") TO "anon";
GRANT ALL ON FUNCTION "public"."get_pilgrims_with_trip_windows"("p_organisatie_id" "uuid", "p_current_date" "date") TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_pilgrims_with_trip_windows"("p_organisatie_id" "uuid", "p_current_date" "date") TO "service_role";



GRANT ALL ON FUNCTION "public"."get_room_interest_stats"("p_trip_ids" "uuid"[], "p_start_date" timestamp with time zone, "p_end_date" timestamp with time zone) TO "anon";
GRANT ALL ON FUNCTION "public"."get_room_interest_stats"("p_trip_ids" "uuid"[], "p_start_date" timestamp with time zone, "p_end_date" timestamp with time zone) TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_room_interest_stats"("p_trip_ids" "uuid"[], "p_start_date" timestamp with time zone, "p_end_date" timestamp with time zone) TO "service_role";



GRANT ALL ON FUNCTION "public"."get_room_type_mappings"("p_trip_ids" "uuid"[]) TO "anon";
GRANT ALL ON FUNCTION "public"."get_room_type_mappings"("p_trip_ids" "uuid"[]) TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_room_type_mappings"("p_trip_ids" "uuid"[]) TO "service_role";



GRANT ALL ON FUNCTION "public"."get_time_to_convert"("p_trip_ids" "uuid"[], "p_start_date" timestamp with time zone, "p_end_date" timestamp with time zone) TO "anon";
GRANT ALL ON FUNCTION "public"."get_time_to_convert"("p_trip_ids" "uuid"[], "p_start_date" timestamp with time zone, "p_end_date" timestamp with time zone) TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_time_to_convert"("p_trip_ids" "uuid"[], "p_start_date" timestamp with time zone, "p_end_date" timestamp with time zone) TO "service_role";



GRANT ALL ON FUNCTION "public"."get_user_for_login"("user_auth_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."get_user_for_login"("user_auth_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_user_for_login"("user_auth_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."get_user_organisatie_ids"("auth_uid" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."get_user_organisatie_ids"("auth_uid" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_user_organisatie_ids"("auth_uid" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_btree_consistent"("internal", smallint, "anyelement", integer, "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_btree_consistent"("internal", smallint, "anyelement", integer, "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_btree_consistent"("internal", smallint, "anyelement", integer, "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_btree_consistent"("internal", smallint, "anyelement", integer, "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_compare_prefix_anyenum"("anyenum", "anyenum", smallint, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_anyenum"("anyenum", "anyenum", smallint, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_anyenum"("anyenum", "anyenum", smallint, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_anyenum"("anyenum", "anyenum", smallint, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_compare_prefix_bit"(bit, bit, smallint, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_bit"(bit, bit, smallint, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_bit"(bit, bit, smallint, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_bit"(bit, bit, smallint, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_compare_prefix_bool"(boolean, boolean, smallint, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_bool"(boolean, boolean, smallint, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_bool"(boolean, boolean, smallint, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_bool"(boolean, boolean, smallint, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_compare_prefix_bpchar"(character, character, smallint, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_bpchar"(character, character, smallint, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_bpchar"(character, character, smallint, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_bpchar"(character, character, smallint, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_compare_prefix_bytea"("bytea", "bytea", smallint, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_bytea"("bytea", "bytea", smallint, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_bytea"("bytea", "bytea", smallint, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_bytea"("bytea", "bytea", smallint, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_compare_prefix_char"("char", "char", smallint, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_char"("char", "char", smallint, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_char"("char", "char", smallint, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_char"("char", "char", smallint, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_compare_prefix_cidr"("cidr", "cidr", smallint, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_cidr"("cidr", "cidr", smallint, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_cidr"("cidr", "cidr", smallint, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_cidr"("cidr", "cidr", smallint, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_compare_prefix_date"("date", "date", smallint, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_date"("date", "date", smallint, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_date"("date", "date", smallint, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_date"("date", "date", smallint, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_compare_prefix_float4"(real, real, smallint, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_float4"(real, real, smallint, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_float4"(real, real, smallint, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_float4"(real, real, smallint, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_compare_prefix_float8"(double precision, double precision, smallint, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_float8"(double precision, double precision, smallint, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_float8"(double precision, double precision, smallint, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_float8"(double precision, double precision, smallint, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_compare_prefix_inet"("inet", "inet", smallint, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_inet"("inet", "inet", smallint, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_inet"("inet", "inet", smallint, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_inet"("inet", "inet", smallint, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_compare_prefix_int2"(smallint, smallint, smallint, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_int2"(smallint, smallint, smallint, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_int2"(smallint, smallint, smallint, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_int2"(smallint, smallint, smallint, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_compare_prefix_int4"(integer, integer, smallint, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_int4"(integer, integer, smallint, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_int4"(integer, integer, smallint, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_int4"(integer, integer, smallint, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_compare_prefix_int8"(bigint, bigint, smallint, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_int8"(bigint, bigint, smallint, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_int8"(bigint, bigint, smallint, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_int8"(bigint, bigint, smallint, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_compare_prefix_interval"(interval, interval, smallint, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_interval"(interval, interval, smallint, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_interval"(interval, interval, smallint, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_interval"(interval, interval, smallint, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_compare_prefix_macaddr"("macaddr", "macaddr", smallint, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_macaddr"("macaddr", "macaddr", smallint, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_macaddr"("macaddr", "macaddr", smallint, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_macaddr"("macaddr", "macaddr", smallint, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_compare_prefix_macaddr8"("macaddr8", "macaddr8", smallint, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_macaddr8"("macaddr8", "macaddr8", smallint, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_macaddr8"("macaddr8", "macaddr8", smallint, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_macaddr8"("macaddr8", "macaddr8", smallint, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_compare_prefix_money"("money", "money", smallint, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_money"("money", "money", smallint, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_money"("money", "money", smallint, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_money"("money", "money", smallint, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_compare_prefix_name"("name", "name", smallint, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_name"("name", "name", smallint, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_name"("name", "name", smallint, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_name"("name", "name", smallint, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_compare_prefix_numeric"(numeric, numeric, smallint, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_numeric"(numeric, numeric, smallint, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_numeric"(numeric, numeric, smallint, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_numeric"(numeric, numeric, smallint, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_compare_prefix_oid"("oid", "oid", smallint, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_oid"("oid", "oid", smallint, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_oid"("oid", "oid", smallint, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_oid"("oid", "oid", smallint, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_compare_prefix_text"("text", "text", smallint, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_text"("text", "text", smallint, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_text"("text", "text", smallint, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_text"("text", "text", smallint, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_compare_prefix_time"(time without time zone, time without time zone, smallint, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_time"(time without time zone, time without time zone, smallint, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_time"(time without time zone, time without time zone, smallint, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_time"(time without time zone, time without time zone, smallint, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_compare_prefix_timestamp"(timestamp without time zone, timestamp without time zone, smallint, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_timestamp"(timestamp without time zone, timestamp without time zone, smallint, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_timestamp"(timestamp without time zone, timestamp without time zone, smallint, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_timestamp"(timestamp without time zone, timestamp without time zone, smallint, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_compare_prefix_timestamptz"(timestamp with time zone, timestamp with time zone, smallint, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_timestamptz"(timestamp with time zone, timestamp with time zone, smallint, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_timestamptz"(timestamp with time zone, timestamp with time zone, smallint, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_timestamptz"(timestamp with time zone, timestamp with time zone, smallint, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_compare_prefix_timetz"(time with time zone, time with time zone, smallint, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_timetz"(time with time zone, time with time zone, smallint, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_timetz"(time with time zone, time with time zone, smallint, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_timetz"(time with time zone, time with time zone, smallint, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_compare_prefix_uuid"("uuid", "uuid", smallint, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_uuid"("uuid", "uuid", smallint, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_uuid"("uuid", "uuid", smallint, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_uuid"("uuid", "uuid", smallint, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_compare_prefix_varbit"(bit varying, bit varying, smallint, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_varbit"(bit varying, bit varying, smallint, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_varbit"(bit varying, bit varying, smallint, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_compare_prefix_varbit"(bit varying, bit varying, smallint, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_enum_cmp"("anyenum", "anyenum") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_enum_cmp"("anyenum", "anyenum") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_enum_cmp"("anyenum", "anyenum") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_enum_cmp"("anyenum", "anyenum") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_query_anyenum"("anyenum", "internal", smallint, "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_query_anyenum"("anyenum", "internal", smallint, "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_query_anyenum"("anyenum", "internal", smallint, "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_query_anyenum"("anyenum", "internal", smallint, "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_query_bit"(bit, "internal", smallint, "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_query_bit"(bit, "internal", smallint, "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_query_bit"(bit, "internal", smallint, "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_query_bit"(bit, "internal", smallint, "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_query_bool"(boolean, "internal", smallint, "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_query_bool"(boolean, "internal", smallint, "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_query_bool"(boolean, "internal", smallint, "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_query_bool"(boolean, "internal", smallint, "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_query_bpchar"(character, "internal", smallint, "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_query_bpchar"(character, "internal", smallint, "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_query_bpchar"(character, "internal", smallint, "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_query_bpchar"(character, "internal", smallint, "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_query_bytea"("bytea", "internal", smallint, "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_query_bytea"("bytea", "internal", smallint, "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_query_bytea"("bytea", "internal", smallint, "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_query_bytea"("bytea", "internal", smallint, "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_query_char"("char", "internal", smallint, "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_query_char"("char", "internal", smallint, "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_query_char"("char", "internal", smallint, "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_query_char"("char", "internal", smallint, "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_query_cidr"("cidr", "internal", smallint, "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_query_cidr"("cidr", "internal", smallint, "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_query_cidr"("cidr", "internal", smallint, "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_query_cidr"("cidr", "internal", smallint, "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_query_date"("date", "internal", smallint, "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_query_date"("date", "internal", smallint, "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_query_date"("date", "internal", smallint, "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_query_date"("date", "internal", smallint, "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_query_float4"(real, "internal", smallint, "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_query_float4"(real, "internal", smallint, "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_query_float4"(real, "internal", smallint, "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_query_float4"(real, "internal", smallint, "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_query_float8"(double precision, "internal", smallint, "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_query_float8"(double precision, "internal", smallint, "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_query_float8"(double precision, "internal", smallint, "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_query_float8"(double precision, "internal", smallint, "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_query_inet"("inet", "internal", smallint, "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_query_inet"("inet", "internal", smallint, "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_query_inet"("inet", "internal", smallint, "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_query_inet"("inet", "internal", smallint, "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_query_int2"(smallint, "internal", smallint, "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_query_int2"(smallint, "internal", smallint, "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_query_int2"(smallint, "internal", smallint, "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_query_int2"(smallint, "internal", smallint, "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_query_int4"(integer, "internal", smallint, "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_query_int4"(integer, "internal", smallint, "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_query_int4"(integer, "internal", smallint, "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_query_int4"(integer, "internal", smallint, "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_query_int8"(bigint, "internal", smallint, "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_query_int8"(bigint, "internal", smallint, "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_query_int8"(bigint, "internal", smallint, "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_query_int8"(bigint, "internal", smallint, "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_query_interval"(interval, "internal", smallint, "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_query_interval"(interval, "internal", smallint, "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_query_interval"(interval, "internal", smallint, "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_query_interval"(interval, "internal", smallint, "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_query_macaddr"("macaddr", "internal", smallint, "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_query_macaddr"("macaddr", "internal", smallint, "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_query_macaddr"("macaddr", "internal", smallint, "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_query_macaddr"("macaddr", "internal", smallint, "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_query_macaddr8"("macaddr8", "internal", smallint, "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_query_macaddr8"("macaddr8", "internal", smallint, "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_query_macaddr8"("macaddr8", "internal", smallint, "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_query_macaddr8"("macaddr8", "internal", smallint, "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_query_money"("money", "internal", smallint, "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_query_money"("money", "internal", smallint, "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_query_money"("money", "internal", smallint, "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_query_money"("money", "internal", smallint, "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_query_name"("name", "internal", smallint, "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_query_name"("name", "internal", smallint, "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_query_name"("name", "internal", smallint, "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_query_name"("name", "internal", smallint, "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_query_numeric"(numeric, "internal", smallint, "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_query_numeric"(numeric, "internal", smallint, "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_query_numeric"(numeric, "internal", smallint, "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_query_numeric"(numeric, "internal", smallint, "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_query_oid"("oid", "internal", smallint, "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_query_oid"("oid", "internal", smallint, "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_query_oid"("oid", "internal", smallint, "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_query_oid"("oid", "internal", smallint, "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_query_text"("text", "internal", smallint, "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_query_text"("text", "internal", smallint, "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_query_text"("text", "internal", smallint, "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_query_text"("text", "internal", smallint, "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_query_time"(time without time zone, "internal", smallint, "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_query_time"(time without time zone, "internal", smallint, "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_query_time"(time without time zone, "internal", smallint, "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_query_time"(time without time zone, "internal", smallint, "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_query_timestamp"(timestamp without time zone, "internal", smallint, "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_query_timestamp"(timestamp without time zone, "internal", smallint, "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_query_timestamp"(timestamp without time zone, "internal", smallint, "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_query_timestamp"(timestamp without time zone, "internal", smallint, "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_query_timestamptz"(timestamp with time zone, "internal", smallint, "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_query_timestamptz"(timestamp with time zone, "internal", smallint, "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_query_timestamptz"(timestamp with time zone, "internal", smallint, "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_query_timestamptz"(timestamp with time zone, "internal", smallint, "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_query_timetz"(time with time zone, "internal", smallint, "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_query_timetz"(time with time zone, "internal", smallint, "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_query_timetz"(time with time zone, "internal", smallint, "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_query_timetz"(time with time zone, "internal", smallint, "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_query_trgm"("text", "internal", smallint, "internal", "internal", "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_query_trgm"("text", "internal", smallint, "internal", "internal", "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_query_trgm"("text", "internal", smallint, "internal", "internal", "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_query_trgm"("text", "internal", smallint, "internal", "internal", "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_query_uuid"("uuid", "internal", smallint, "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_query_uuid"("uuid", "internal", smallint, "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_query_uuid"("uuid", "internal", smallint, "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_query_uuid"("uuid", "internal", smallint, "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_query_varbit"(bit varying, "internal", smallint, "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_query_varbit"(bit varying, "internal", smallint, "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_query_varbit"(bit varying, "internal", smallint, "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_query_varbit"(bit varying, "internal", smallint, "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_value_anyenum"("anyenum", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_value_anyenum"("anyenum", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_value_anyenum"("anyenum", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_value_anyenum"("anyenum", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_value_bit"(bit, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_value_bit"(bit, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_value_bit"(bit, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_value_bit"(bit, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_value_bool"(boolean, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_value_bool"(boolean, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_value_bool"(boolean, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_value_bool"(boolean, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_value_bpchar"(character, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_value_bpchar"(character, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_value_bpchar"(character, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_value_bpchar"(character, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_value_bytea"("bytea", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_value_bytea"("bytea", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_value_bytea"("bytea", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_value_bytea"("bytea", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_value_char"("char", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_value_char"("char", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_value_char"("char", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_value_char"("char", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_value_cidr"("cidr", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_value_cidr"("cidr", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_value_cidr"("cidr", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_value_cidr"("cidr", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_value_date"("date", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_value_date"("date", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_value_date"("date", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_value_date"("date", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_value_float4"(real, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_value_float4"(real, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_value_float4"(real, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_value_float4"(real, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_value_float8"(double precision, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_value_float8"(double precision, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_value_float8"(double precision, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_value_float8"(double precision, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_value_inet"("inet", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_value_inet"("inet", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_value_inet"("inet", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_value_inet"("inet", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_value_int2"(smallint, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_value_int2"(smallint, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_value_int2"(smallint, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_value_int2"(smallint, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_value_int4"(integer, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_value_int4"(integer, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_value_int4"(integer, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_value_int4"(integer, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_value_int8"(bigint, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_value_int8"(bigint, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_value_int8"(bigint, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_value_int8"(bigint, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_value_interval"(interval, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_value_interval"(interval, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_value_interval"(interval, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_value_interval"(interval, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_value_macaddr"("macaddr", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_value_macaddr"("macaddr", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_value_macaddr"("macaddr", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_value_macaddr"("macaddr", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_value_macaddr8"("macaddr8", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_value_macaddr8"("macaddr8", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_value_macaddr8"("macaddr8", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_value_macaddr8"("macaddr8", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_value_money"("money", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_value_money"("money", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_value_money"("money", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_value_money"("money", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_value_name"("name", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_value_name"("name", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_value_name"("name", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_value_name"("name", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_value_numeric"(numeric, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_value_numeric"(numeric, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_value_numeric"(numeric, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_value_numeric"(numeric, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_value_oid"("oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_value_oid"("oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_value_oid"("oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_value_oid"("oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_value_text"("text", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_value_text"("text", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_value_text"("text", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_value_text"("text", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_value_time"(time without time zone, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_value_time"(time without time zone, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_value_time"(time without time zone, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_value_time"(time without time zone, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_value_timestamp"(timestamp without time zone, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_value_timestamp"(timestamp without time zone, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_value_timestamp"(timestamp without time zone, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_value_timestamp"(timestamp without time zone, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_value_timestamptz"(timestamp with time zone, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_value_timestamptz"(timestamp with time zone, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_value_timestamptz"(timestamp with time zone, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_value_timestamptz"(timestamp with time zone, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_value_timetz"(time with time zone, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_value_timetz"(time with time zone, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_value_timetz"(time with time zone, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_value_timetz"(time with time zone, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_value_trgm"("text", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_value_trgm"("text", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_value_trgm"("text", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_value_trgm"("text", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_value_uuid"("uuid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_value_uuid"("uuid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_value_uuid"("uuid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_value_uuid"("uuid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_value_varbit"(bit varying, "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_value_varbit"(bit varying, "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_value_varbit"(bit varying, "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_value_varbit"(bit varying, "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_numeric_cmp"(numeric, numeric) TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_numeric_cmp"(numeric, numeric) TO "anon";
GRANT ALL ON FUNCTION "public"."gin_numeric_cmp"(numeric, numeric) TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_numeric_cmp"(numeric, numeric) TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_trgm_consistent"("internal", smallint, "text", integer, "internal", "internal", "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_trgm_consistent"("internal", smallint, "text", integer, "internal", "internal", "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_trgm_consistent"("internal", smallint, "text", integer, "internal", "internal", "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_trgm_consistent"("internal", smallint, "text", integer, "internal", "internal", "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_trgm_triconsistent"("internal", smallint, "text", integer, "internal", "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_trgm_triconsistent"("internal", smallint, "text", integer, "internal", "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_trgm_triconsistent"("internal", smallint, "text", integer, "internal", "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_trgm_triconsistent"("internal", smallint, "text", integer, "internal", "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gtrgm_compress"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gtrgm_compress"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gtrgm_compress"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gtrgm_compress"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gtrgm_consistent"("internal", "text", smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gtrgm_consistent"("internal", "text", smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gtrgm_consistent"("internal", "text", smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gtrgm_consistent"("internal", "text", smallint, "oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gtrgm_decompress"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gtrgm_decompress"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gtrgm_decompress"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gtrgm_decompress"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gtrgm_distance"("internal", "text", smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gtrgm_distance"("internal", "text", smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gtrgm_distance"("internal", "text", smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gtrgm_distance"("internal", "text", smallint, "oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gtrgm_options"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gtrgm_options"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gtrgm_options"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gtrgm_options"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gtrgm_penalty"("internal", "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gtrgm_penalty"("internal", "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gtrgm_penalty"("internal", "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gtrgm_penalty"("internal", "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gtrgm_picksplit"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gtrgm_picksplit"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gtrgm_picksplit"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gtrgm_picksplit"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gtrgm_same"("public"."gtrgm", "public"."gtrgm", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gtrgm_same"("public"."gtrgm", "public"."gtrgm", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gtrgm_same"("public"."gtrgm", "public"."gtrgm", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gtrgm_same"("public"."gtrgm", "public"."gtrgm", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gtrgm_union"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gtrgm_union"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gtrgm_union"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gtrgm_union"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."handle_updated_at"() TO "anon";
GRANT ALL ON FUNCTION "public"."handle_updated_at"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."handle_updated_at"() TO "service_role";



GRANT ALL ON FUNCTION "public"."handle_user_login_sync"() TO "anon";
GRANT ALL ON FUNCTION "public"."handle_user_login_sync"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."handle_user_login_sync"() TO "service_role";



GRANT ALL ON FUNCTION "public"."increment_booking_number"("p_organisatie_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."increment_booking_number"("p_organisatie_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."increment_booking_number"("p_organisatie_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."is_admin"() TO "anon";
GRANT ALL ON FUNCTION "public"."is_admin"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_admin"() TO "service_role";



GRANT ALL ON FUNCTION "public"."is_organisator"() TO "anon";
GRANT ALL ON FUNCTION "public"."is_organisator"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_organisator"() TO "service_role";



GRANT ALL ON FUNCTION "public"."is_user_active"("p_user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."is_user_active"("p_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_user_active"("p_user_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."rpc_check_and_update_booking_payment_status"("p_booking_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."rpc_check_and_update_booking_payment_status"("p_booking_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."rpc_check_and_update_booking_payment_status"("p_booking_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."rpc_complete_booking_with_pilgrims"("p_token" "text", "p_pilgrims_data" "jsonb", "p_expected_version" integer) TO "anon";
GRANT ALL ON FUNCTION "public"."rpc_complete_booking_with_pilgrims"("p_token" "text", "p_pilgrims_data" "jsonb", "p_expected_version" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."rpc_complete_booking_with_pilgrims"("p_token" "text", "p_pilgrims_data" "jsonb", "p_expected_version" integer) TO "service_role";



GRANT ALL ON FUNCTION "public"."rpc_consume_booking_completion_token"("p_token" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."rpc_consume_booking_completion_token"("p_token" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."rpc_consume_booking_completion_token"("p_token" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."rpc_create_booking_with_pilgrims"("p_organisation_id" "uuid", "p_trip_id" "uuid", "p_trip_reiscode" "text", "p_main_booker" "jsonb", "p_room_selection" "jsonb", "p_pilgrims_count" integer, "p_travelers" "jsonb", "p_payment_method" "text", "p_payment_provider" "text", "p_calculated_amounts" "jsonb", "p_extras_selection" "jsonb") TO "anon";
GRANT ALL ON FUNCTION "public"."rpc_create_booking_with_pilgrims"("p_organisation_id" "uuid", "p_trip_id" "uuid", "p_trip_reiscode" "text", "p_main_booker" "jsonb", "p_room_selection" "jsonb", "p_pilgrims_count" integer, "p_travelers" "jsonb", "p_payment_method" "text", "p_payment_provider" "text", "p_calculated_amounts" "jsonb", "p_extras_selection" "jsonb") TO "authenticated";
GRANT ALL ON FUNCTION "public"."rpc_create_booking_with_pilgrims"("p_organisation_id" "uuid", "p_trip_id" "uuid", "p_trip_reiscode" "text", "p_main_booker" "jsonb", "p_room_selection" "jsonb", "p_pilgrims_count" integer, "p_travelers" "jsonb", "p_payment_method" "text", "p_payment_provider" "text", "p_calculated_amounts" "jsonb", "p_extras_selection" "jsonb") TO "service_role";



GRANT ALL ON FUNCTION "public"."rpc_create_booking_with_pilgrims"("p_organisation_id" "uuid", "p_trip_id" "uuid", "p_trip_reiscode" "text", "p_main_booker" "jsonb", "p_room_selection" "jsonb", "p_pilgrims_count" integer, "p_travelers" "jsonb", "p_payment_method" "text", "p_payment_provider" "text", "p_calculated_amounts" "jsonb", "p_extras_selection" "jsonb", "p_discount_code_id" "uuid", "p_discount_amount" numeric) TO "anon";
GRANT ALL ON FUNCTION "public"."rpc_create_booking_with_pilgrims"("p_organisation_id" "uuid", "p_trip_id" "uuid", "p_trip_reiscode" "text", "p_main_booker" "jsonb", "p_room_selection" "jsonb", "p_pilgrims_count" integer, "p_travelers" "jsonb", "p_payment_method" "text", "p_payment_provider" "text", "p_calculated_amounts" "jsonb", "p_extras_selection" "jsonb", "p_discount_code_id" "uuid", "p_discount_amount" numeric) TO "authenticated";
GRANT ALL ON FUNCTION "public"."rpc_create_booking_with_pilgrims"("p_organisation_id" "uuid", "p_trip_id" "uuid", "p_trip_reiscode" "text", "p_main_booker" "jsonb", "p_room_selection" "jsonb", "p_pilgrims_count" integer, "p_travelers" "jsonb", "p_payment_method" "text", "p_payment_provider" "text", "p_calculated_amounts" "jsonb", "p_extras_selection" "jsonb", "p_discount_code_id" "uuid", "p_discount_amount" numeric) TO "service_role";



GRANT ALL ON FUNCTION "public"."rpc_create_invoice"("p_booking_id" "uuid", "p_type" "text", "p_total_amount" numeric, "p_correction_amount" numeric, "p_invoice_date" timestamp with time zone) TO "anon";
GRANT ALL ON FUNCTION "public"."rpc_create_invoice"("p_booking_id" "uuid", "p_type" "text", "p_total_amount" numeric, "p_correction_amount" numeric, "p_invoice_date" timestamp with time zone) TO "authenticated";
GRANT ALL ON FUNCTION "public"."rpc_create_invoice"("p_booking_id" "uuid", "p_type" "text", "p_total_amount" numeric, "p_correction_amount" numeric, "p_invoice_date" timestamp with time zone) TO "service_role";



GRANT ALL ON FUNCTION "public"."rpc_create_organizer_payment"("p_booking_id" "uuid", "p_amount" numeric, "p_payment_type" "text", "p_payment_provider" "text", "p_stripe_status" "text", "p_description" "text", "p_payment_link" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."rpc_create_organizer_payment"("p_booking_id" "uuid", "p_amount" numeric, "p_payment_type" "text", "p_payment_provider" "text", "p_stripe_status" "text", "p_description" "text", "p_payment_link" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."rpc_create_organizer_payment"("p_booking_id" "uuid", "p_amount" numeric, "p_payment_type" "text", "p_payment_provider" "text", "p_stripe_status" "text", "p_description" "text", "p_payment_link" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."rpc_generate_booking_completion_token"("p_booking_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."rpc_generate_booking_completion_token"("p_booking_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."rpc_generate_booking_completion_token"("p_booking_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."rpc_generate_invoice_number"("p_organisation_id" "uuid", "p_invoice_date" timestamp with time zone) TO "anon";
GRANT ALL ON FUNCTION "public"."rpc_generate_invoice_number"("p_organisation_id" "uuid", "p_invoice_date" timestamp with time zone) TO "authenticated";
GRANT ALL ON FUNCTION "public"."rpc_generate_invoice_number"("p_organisation_id" "uuid", "p_invoice_date" timestamp with time zone) TO "service_role";



GRANT ALL ON FUNCTION "public"."rpc_get_admin_stats"("p_start_date" timestamp with time zone, "p_end_date" timestamp with time zone) TO "anon";
GRANT ALL ON FUNCTION "public"."rpc_get_admin_stats"("p_start_date" timestamp with time zone, "p_end_date" timestamp with time zone) TO "authenticated";
GRANT ALL ON FUNCTION "public"."rpc_get_admin_stats"("p_start_date" timestamp with time zone, "p_end_date" timestamp with time zone) TO "service_role";



GRANT ALL ON FUNCTION "public"."rpc_get_organizer_stats"("p_org_id" "uuid", "p_start_date" timestamp with time zone, "p_end_date" timestamp with time zone) TO "anon";
GRANT ALL ON FUNCTION "public"."rpc_get_organizer_stats"("p_org_id" "uuid", "p_start_date" timestamp with time zone, "p_end_date" timestamp with time zone) TO "authenticated";
GRANT ALL ON FUNCTION "public"."rpc_get_organizer_stats"("p_org_id" "uuid", "p_start_date" timestamp with time zone, "p_end_date" timestamp with time zone) TO "service_role";



GRANT ALL ON FUNCTION "public"."rpc_initiate_booking_checkout"("p_booking_id" "uuid", "p_expected_version" integer, "p_payment_data" "jsonb", "p_token_data" "jsonb") TO "anon";
GRANT ALL ON FUNCTION "public"."rpc_initiate_booking_checkout"("p_booking_id" "uuid", "p_expected_version" integer, "p_payment_data" "jsonb", "p_token_data" "jsonb") TO "authenticated";
GRANT ALL ON FUNCTION "public"."rpc_initiate_booking_checkout"("p_booking_id" "uuid", "p_expected_version" integer, "p_payment_data" "jsonb", "p_token_data" "jsonb") TO "service_role";



GRANT ALL ON FUNCTION "public"."rpc_process_checkout_session_completed"("p_stripe_checkout_session_id" "text", "p_stripe_payment_intent_id" "text", "p_amount_total_cents" bigint, "p_currency" "text", "p_payment_type" "text", "p_booking_id" "uuid", "p_expected_version" integer) TO "anon";
GRANT ALL ON FUNCTION "public"."rpc_process_checkout_session_completed"("p_stripe_checkout_session_id" "text", "p_stripe_payment_intent_id" "text", "p_amount_total_cents" bigint, "p_currency" "text", "p_payment_type" "text", "p_booking_id" "uuid", "p_expected_version" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."rpc_process_checkout_session_completed"("p_stripe_checkout_session_id" "text", "p_stripe_payment_intent_id" "text", "p_amount_total_cents" bigint, "p_currency" "text", "p_payment_type" "text", "p_booking_id" "uuid", "p_expected_version" integer) TO "service_role";



GRANT ALL ON FUNCTION "public"."rpc_process_payment_failed"("p_stripe_payment_intent_id" "text", "p_expected_version" integer) TO "anon";
GRANT ALL ON FUNCTION "public"."rpc_process_payment_failed"("p_stripe_payment_intent_id" "text", "p_expected_version" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."rpc_process_payment_failed"("p_stripe_payment_intent_id" "text", "p_expected_version" integer) TO "service_role";



GRANT ALL ON FUNCTION "public"."rpc_save_booking_draft"("p_token" "text", "p_pilgrims_data" "jsonb") TO "anon";
GRANT ALL ON FUNCTION "public"."rpc_save_booking_draft"("p_token" "text", "p_pilgrims_data" "jsonb") TO "authenticated";
GRANT ALL ON FUNCTION "public"."rpc_save_booking_draft"("p_token" "text", "p_pilgrims_data" "jsonb") TO "service_role";



GRANT ALL ON FUNCTION "public"."set_current_organisatie"() TO "anon";
GRANT ALL ON FUNCTION "public"."set_current_organisatie"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_current_organisatie"() TO "service_role";



GRANT ALL ON FUNCTION "public"."set_current_organisatie"("org_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."set_current_organisatie"("org_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_current_organisatie"("org_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."set_limit"(real) TO "postgres";
GRANT ALL ON FUNCTION "public"."set_limit"(real) TO "anon";
GRANT ALL ON FUNCTION "public"."set_limit"(real) TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_limit"(real) TO "service_role";



GRANT ALL ON FUNCTION "public"."set_organisatie_slug"() TO "anon";
GRANT ALL ON FUNCTION "public"."set_organisatie_slug"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_organisatie_slug"() TO "service_role";



GRANT ALL ON FUNCTION "public"."set_trip_slug"() TO "anon";
GRANT ALL ON FUNCTION "public"."set_trip_slug"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_trip_slug"() TO "service_role";



GRANT ALL ON FUNCTION "public"."set_updated_at_timestamp"() TO "anon";
GRANT ALL ON FUNCTION "public"."set_updated_at_timestamp"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_updated_at_timestamp"() TO "service_role";



GRANT ALL ON FUNCTION "public"."show_limit"() TO "postgres";
GRANT ALL ON FUNCTION "public"."show_limit"() TO "anon";
GRANT ALL ON FUNCTION "public"."show_limit"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."show_limit"() TO "service_role";



GRANT ALL ON FUNCTION "public"."show_trgm"("text") TO "postgres";
GRANT ALL ON FUNCTION "public"."show_trgm"("text") TO "anon";
GRANT ALL ON FUNCTION "public"."show_trgm"("text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."show_trgm"("text") TO "service_role";



GRANT ALL ON FUNCTION "public"."similarity"("text", "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."similarity"("text", "text") TO "anon";
GRANT ALL ON FUNCTION "public"."similarity"("text", "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."similarity"("text", "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."similarity_dist"("text", "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."similarity_dist"("text", "text") TO "anon";
GRANT ALL ON FUNCTION "public"."similarity_dist"("text", "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."similarity_dist"("text", "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."similarity_op"("text", "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."similarity_op"("text", "text") TO "anon";
GRANT ALL ON FUNCTION "public"."similarity_op"("text", "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."similarity_op"("text", "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."strict_word_similarity"("text", "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."strict_word_similarity"("text", "text") TO "anon";
GRANT ALL ON FUNCTION "public"."strict_word_similarity"("text", "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."strict_word_similarity"("text", "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."strict_word_similarity_commutator_op"("text", "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."strict_word_similarity_commutator_op"("text", "text") TO "anon";
GRANT ALL ON FUNCTION "public"."strict_word_similarity_commutator_op"("text", "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."strict_word_similarity_commutator_op"("text", "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."strict_word_similarity_dist_commutator_op"("text", "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."strict_word_similarity_dist_commutator_op"("text", "text") TO "anon";
GRANT ALL ON FUNCTION "public"."strict_word_similarity_dist_commutator_op"("text", "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."strict_word_similarity_dist_commutator_op"("text", "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."strict_word_similarity_dist_op"("text", "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."strict_word_similarity_dist_op"("text", "text") TO "anon";
GRANT ALL ON FUNCTION "public"."strict_word_similarity_dist_op"("text", "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."strict_word_similarity_dist_op"("text", "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."strict_word_similarity_op"("text", "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."strict_word_similarity_op"("text", "text") TO "anon";
GRANT ALL ON FUNCTION "public"."strict_word_similarity_op"("text", "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."strict_word_similarity_op"("text", "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."sync_guide_names_to_users"() TO "anon";
GRANT ALL ON FUNCTION "public"."sync_guide_names_to_users"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."sync_guide_names_to_users"() TO "service_role";



GRANT ALL ON FUNCTION "public"."sync_pilgrim_names_to_users"() TO "anon";
GRANT ALL ON FUNCTION "public"."sync_pilgrim_names_to_users"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."sync_pilgrim_names_to_users"() TO "service_role";



GRANT ALL ON FUNCTION "public"."trg_calculate_total_fee"() TO "anon";
GRANT ALL ON FUNCTION "public"."trg_calculate_total_fee"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."trg_calculate_total_fee"() TO "service_role";



GRANT ALL ON FUNCTION "public"."trg_create_invoice_on_confirm"() TO "anon";
GRANT ALL ON FUNCTION "public"."trg_create_invoice_on_confirm"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."trg_create_invoice_on_confirm"() TO "service_role";



GRANT ALL ON FUNCTION "public"."trigger_cleanup_specific_auth_user"() TO "anon";
GRANT ALL ON FUNCTION "public"."trigger_cleanup_specific_auth_user"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."trigger_cleanup_specific_auth_user"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_discount_usage_on_status_change"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_discount_usage_on_status_change"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_discount_usage_on_status_change"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_guides_updated_at"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_guides_updated_at"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_guides_updated_at"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_invoices_updated_at"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_invoices_updated_at"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_invoices_updated_at"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_organisation_sequences_updated_at"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_organisation_sequences_updated_at"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_organisation_sequences_updated_at"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_organization_invoice_sequences_updated_at"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_organization_invoice_sequences_updated_at"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_organization_invoice_sequences_updated_at"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_pilgrim_status_for_trip"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_pilgrim_status_for_trip"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_pilgrim_status_for_trip"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_pilgrim_status_for_user"("p_user_id" "uuid", "p_organisatie_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."update_pilgrim_status_for_user"("p_user_id" "uuid", "p_organisatie_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_pilgrim_status_for_user"("p_user_id" "uuid", "p_organisatie_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."update_trip_status"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_trip_status"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_trip_status"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_user_last_login"("user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."update_user_last_login"("user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_user_last_login"("user_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."user_has_role_for_org"("auth_uid" "uuid", "org_id" "uuid", "required_roles" "text"[]) TO "anon";
GRANT ALL ON FUNCTION "public"."user_has_role_for_org"("auth_uid" "uuid", "org_id" "uuid", "required_roles" "text"[]) TO "authenticated";
GRANT ALL ON FUNCTION "public"."user_has_role_for_org"("auth_uid" "uuid", "org_id" "uuid", "required_roles" "text"[]) TO "service_role";



GRANT ALL ON FUNCTION "public"."validate_booking_status_transition"("p_old_status" "text", "p_new_status" "text", "p_old_payment" "text", "p_new_payment" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."validate_booking_status_transition"("p_old_status" "text", "p_new_status" "text", "p_old_payment" "text", "p_new_payment" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."validate_booking_status_transition"("p_old_status" "text", "p_new_status" "text", "p_old_payment" "text", "p_new_payment" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."word_similarity"("text", "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."word_similarity"("text", "text") TO "anon";
GRANT ALL ON FUNCTION "public"."word_similarity"("text", "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."word_similarity"("text", "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."word_similarity_commutator_op"("text", "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."word_similarity_commutator_op"("text", "text") TO "anon";
GRANT ALL ON FUNCTION "public"."word_similarity_commutator_op"("text", "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."word_similarity_commutator_op"("text", "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."word_similarity_dist_commutator_op"("text", "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."word_similarity_dist_commutator_op"("text", "text") TO "anon";
GRANT ALL ON FUNCTION "public"."word_similarity_dist_commutator_op"("text", "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."word_similarity_dist_commutator_op"("text", "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."word_similarity_dist_op"("text", "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."word_similarity_dist_op"("text", "text") TO "anon";
GRANT ALL ON FUNCTION "public"."word_similarity_dist_op"("text", "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."word_similarity_dist_op"("text", "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."word_similarity_op"("text", "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."word_similarity_op"("text", "text") TO "anon";
GRANT ALL ON FUNCTION "public"."word_similarity_op"("text", "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."word_similarity_op"("text", "text") TO "service_role";


















GRANT ALL ON TABLE "public"."activiteiten" TO "anon";
GRANT ALL ON TABLE "public"."activiteiten" TO "authenticated";
GRANT ALL ON TABLE "public"."activiteiten" TO "service_role";



GRANT ALL ON TABLE "public"."activity_responses" TO "anon";
GRANT ALL ON TABLE "public"."activity_responses" TO "authenticated";
GRANT ALL ON TABLE "public"."activity_responses" TO "service_role";



GRANT ALL ON TABLE "public"."admin_whitelist" TO "anon";
GRANT ALL ON TABLE "public"."admin_whitelist" TO "authenticated";
GRANT ALL ON TABLE "public"."admin_whitelist" TO "service_role";



GRANT ALL ON TABLE "public"."app_notifications" TO "anon";
GRANT ALL ON TABLE "public"."app_notifications" TO "authenticated";
GRANT ALL ON TABLE "public"."app_notifications" TO "service_role";



GRANT ALL ON TABLE "public"."backup_metadata" TO "anon";
GRANT ALL ON TABLE "public"."backup_metadata" TO "authenticated";
GRANT ALL ON TABLE "public"."backup_metadata" TO "service_role";



GRANT ALL ON SEQUENCE "public"."backup_metadata_backup_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."backup_metadata_backup_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."backup_metadata_backup_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."booking_analytics_events" TO "anon";
GRANT ALL ON TABLE "public"."booking_analytics_events" TO "authenticated";
GRANT ALL ON TABLE "public"."booking_analytics_events" TO "service_role";



GRANT ALL ON TABLE "public"."booking_completion_tokens" TO "anon";
GRANT ALL ON TABLE "public"."booking_completion_tokens" TO "authenticated";
GRANT ALL ON TABLE "public"."booking_completion_tokens" TO "service_role";



GRANT ALL ON TABLE "public"."booking_notes" TO "anon";
GRANT ALL ON TABLE "public"."booking_notes" TO "authenticated";
GRANT ALL ON TABLE "public"."booking_notes" TO "service_role";



GRANT ALL ON TABLE "public"."booking_payments" TO "anon";
GRANT ALL ON TABLE "public"."booking_payments" TO "authenticated";
GRANT ALL ON TABLE "public"."booking_payments" TO "service_role";



GRANT ALL ON TABLE "public"."booking_pilgrims" TO "anon";
GRANT ALL ON TABLE "public"."booking_pilgrims" TO "authenticated";
GRANT ALL ON TABLE "public"."booking_pilgrims" TO "service_role";



GRANT ALL ON TABLE "public"."bookings" TO "anon";
GRANT ALL ON TABLE "public"."bookings" TO "authenticated";
GRANT ALL ON TABLE "public"."bookings" TO "service_role";



GRANT ALL ON TABLE "public"."discount_code_trips" TO "anon";
GRANT ALL ON TABLE "public"."discount_code_trips" TO "authenticated";
GRANT ALL ON TABLE "public"."discount_code_trips" TO "service_role";



GRANT ALL ON TABLE "public"."discount_codes" TO "anon";
GRANT ALL ON TABLE "public"."discount_codes" TO "authenticated";
GRANT ALL ON TABLE "public"."discount_codes" TO "service_role";



GRANT ALL ON TABLE "public"."duas" TO "anon";
GRANT ALL ON TABLE "public"."duas" TO "authenticated";
GRANT ALL ON TABLE "public"."duas" TO "service_role";



GRANT ALL ON SEQUENCE "public"."duas_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."duas_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."duas_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."group_pilgrims" TO "anon";
GRANT ALL ON TABLE "public"."group_pilgrims" TO "authenticated";
GRANT ALL ON TABLE "public"."group_pilgrims" TO "service_role";



GRANT ALL ON TABLE "public"."groups" TO "anon";
GRANT ALL ON TABLE "public"."groups" TO "authenticated";
GRANT ALL ON TABLE "public"."groups" TO "service_role";



GRANT ALL ON TABLE "public"."guide_documents" TO "anon";
GRANT ALL ON TABLE "public"."guide_documents" TO "authenticated";
GRANT ALL ON TABLE "public"."guide_documents" TO "service_role";



GRANT ALL ON TABLE "public"."guide_travels" TO "anon";
GRANT ALL ON TABLE "public"."guide_travels" TO "authenticated";
GRANT ALL ON TABLE "public"."guide_travels" TO "service_role";



GRANT ALL ON TABLE "public"."guides" TO "anon";
GRANT ALL ON TABLE "public"."guides" TO "authenticated";
GRANT ALL ON TABLE "public"."guides" TO "service_role";



GRANT ALL ON TABLE "public"."invoices" TO "anon";
GRANT ALL ON TABLE "public"."invoices" TO "authenticated";
GRANT ALL ON TABLE "public"."invoices" TO "service_role";



GRANT ALL ON TABLE "public"."mail_logs" TO "anon";
GRANT ALL ON TABLE "public"."mail_logs" TO "authenticated";
GRANT ALL ON TABLE "public"."mail_logs" TO "service_role";



GRANT ALL ON TABLE "public"."organisaties" TO "anon";
GRANT ALL ON TABLE "public"."organisaties" TO "authenticated";
GRANT ALL ON TABLE "public"."organisaties" TO "service_role";



GRANT ALL ON TABLE "public"."users" TO "anon";
GRANT ALL ON TABLE "public"."users" TO "authenticated";
GRANT ALL ON TABLE "public"."users" TO "service_role";



GRANT ALL ON TABLE "public"."my_organisations_view" TO "anon";
GRANT ALL ON TABLE "public"."my_organisations_view" TO "authenticated";
GRANT ALL ON TABLE "public"."my_organisations_view" TO "service_role";



GRANT ALL ON TABLE "public"."org_alerts" TO "anon";
GRANT ALL ON TABLE "public"."org_alerts" TO "authenticated";
GRANT ALL ON TABLE "public"."org_alerts" TO "service_role";



GRANT ALL ON TABLE "public"."organisation_sequences" TO "anon";
GRANT ALL ON TABLE "public"."organisation_sequences" TO "authenticated";
GRANT ALL ON TABLE "public"."organisation_sequences" TO "service_role";



GRANT ALL ON TABLE "public"."organization_booking_settings" TO "anon";
GRANT ALL ON TABLE "public"."organization_booking_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."organization_booking_settings" TO "service_role";



GRANT ALL ON TABLE "public"."organization_invoice_payments" TO "anon";
GRANT ALL ON TABLE "public"."organization_invoice_payments" TO "authenticated";
GRANT ALL ON TABLE "public"."organization_invoice_payments" TO "service_role";



GRANT ALL ON TABLE "public"."organization_invoice_sequences" TO "anon";
GRANT ALL ON TABLE "public"."organization_invoice_sequences" TO "authenticated";
GRANT ALL ON TABLE "public"."organization_invoice_sequences" TO "service_role";



GRANT ALL ON TABLE "public"."organization_subscriptions" TO "anon";
GRANT ALL ON TABLE "public"."organization_subscriptions" TO "authenticated";
GRANT ALL ON TABLE "public"."organization_subscriptions" TO "service_role";



GRANT ALL ON TABLE "public"."pilgrim_documents" TO "anon";
GRANT ALL ON TABLE "public"."pilgrim_documents" TO "authenticated";
GRANT ALL ON TABLE "public"."pilgrim_documents" TO "service_role";



GRANT ALL ON TABLE "public"."pilgrim_notes" TO "anon";
GRANT ALL ON TABLE "public"."pilgrim_notes" TO "authenticated";
GRANT ALL ON TABLE "public"."pilgrim_notes" TO "service_role";



GRANT ALL ON TABLE "public"."pilgrim_relationships" TO "anon";
GRANT ALL ON TABLE "public"."pilgrim_relationships" TO "authenticated";
GRANT ALL ON TABLE "public"."pilgrim_relationships" TO "service_role";



GRANT ALL ON TABLE "public"."pilgrim_status_updates_log" TO "anon";
GRANT ALL ON TABLE "public"."pilgrim_status_updates_log" TO "authenticated";
GRANT ALL ON TABLE "public"."pilgrim_status_updates_log" TO "service_role";



GRANT ALL ON TABLE "public"."pilgrims" TO "anon";
GRANT ALL ON TABLE "public"."pilgrims" TO "authenticated";
GRANT ALL ON TABLE "public"."pilgrims" TO "service_role";



GRANT ALL ON TABLE "public"."room_assignments" TO "anon";
GRANT ALL ON TABLE "public"."room_assignments" TO "authenticated";
GRANT ALL ON TABLE "public"."room_assignments" TO "service_role";



GRANT ALL ON TABLE "public"."room_availability" TO "anon";
GRANT ALL ON TABLE "public"."room_availability" TO "authenticated";
GRANT ALL ON TABLE "public"."room_availability" TO "service_role";



GRANT ALL ON TABLE "public"."room_type_counts" TO "anon";
GRANT ALL ON TABLE "public"."room_type_counts" TO "authenticated";
GRANT ALL ON TABLE "public"."room_type_counts" TO "service_role";



GRANT ALL ON TABLE "public"."stripe_event_log" TO "anon";
GRANT ALL ON TABLE "public"."stripe_event_log" TO "authenticated";
GRANT ALL ON TABLE "public"."stripe_event_log" TO "service_role";



GRANT ALL ON TABLE "public"."subscription_plans" TO "anon";
GRANT ALL ON TABLE "public"."subscription_plans" TO "authenticated";
GRANT ALL ON TABLE "public"."subscription_plans" TO "service_role";



GRANT ALL ON TABLE "public"."survey_answers" TO "anon";
GRANT ALL ON TABLE "public"."survey_answers" TO "authenticated";
GRANT ALL ON TABLE "public"."survey_answers" TO "service_role";



GRANT ALL ON SEQUENCE "public"."survey_answers_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."survey_answers_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."survey_answers_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."survey_questions" TO "anon";
GRANT ALL ON TABLE "public"."survey_questions" TO "authenticated";
GRANT ALL ON TABLE "public"."survey_questions" TO "service_role";



GRANT ALL ON SEQUENCE "public"."survey_questions_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."survey_questions_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."survey_questions_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."survey_submissions" TO "anon";
GRANT ALL ON TABLE "public"."survey_submissions" TO "authenticated";
GRANT ALL ON TABLE "public"."survey_submissions" TO "service_role";



GRANT ALL ON TABLE "public"."trip_accommodations" TO "anon";
GRANT ALL ON TABLE "public"."trip_accommodations" TO "authenticated";
GRANT ALL ON TABLE "public"."trip_accommodations" TO "service_role";



GRANT ALL ON TABLE "public"."trip_booking_settings" TO "anon";
GRANT ALL ON TABLE "public"."trip_booking_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."trip_booking_settings" TO "service_role";



GRANT ALL ON TABLE "public"."trip_flights" TO "anon";
GRANT ALL ON TABLE "public"."trip_flights" TO "authenticated";
GRANT ALL ON TABLE "public"."trip_flights" TO "service_role";



GRANT ALL ON TABLE "public"."trip_pilgrims" TO "anon";
GRANT ALL ON TABLE "public"."trip_pilgrims" TO "authenticated";
GRANT ALL ON TABLE "public"."trip_pilgrims" TO "service_role";



GRANT ALL ON TABLE "public"."trip_settings" TO "anon";
GRANT ALL ON TABLE "public"."trip_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."trip_settings" TO "service_role";



GRANT ALL ON TABLE "public"."trip_transport" TO "anon";
GRANT ALL ON TABLE "public"."trip_transport" TO "authenticated";
GRANT ALL ON TABLE "public"."trip_transport" TO "service_role";



GRANT ALL ON TABLE "public"."trips" TO "anon";
GRANT ALL ON TABLE "public"."trips" TO "authenticated";
GRANT ALL ON TABLE "public"."trips" TO "service_role";



GRANT ALL ON TABLE "public"."umrah_steps" TO "anon";
GRANT ALL ON TABLE "public"."umrah_steps" TO "authenticated";
GRANT ALL ON TABLE "public"."umrah_steps" TO "service_role";



GRANT ALL ON SEQUENCE "public"."umrah_steps_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."umrah_steps_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."umrah_steps_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."unassigned_pilgrim_reasons" TO "anon";
GRANT ALL ON TABLE "public"."unassigned_pilgrim_reasons" TO "authenticated";
GRANT ALL ON TABLE "public"."unassigned_pilgrim_reasons" TO "service_role";



GRANT ALL ON TABLE "public"."user_dua_favorites" TO "anon";
GRANT ALL ON TABLE "public"."user_dua_favorites" TO "authenticated";
GRANT ALL ON TABLE "public"."user_dua_favorites" TO "service_role";



GRANT ALL ON SEQUENCE "public"."user_dua_favorites_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."user_dua_favorites_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."user_dua_favorites_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."user_dua_topics" TO "anon";
GRANT ALL ON TABLE "public"."user_dua_topics" TO "authenticated";
GRANT ALL ON TABLE "public"."user_dua_topics" TO "service_role";



GRANT ALL ON SEQUENCE "public"."user_dua_topics_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."user_dua_topics_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."user_dua_topics_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."user_fcm_tokens" TO "anon";
GRANT ALL ON TABLE "public"."user_fcm_tokens" TO "authenticated";
GRANT ALL ON TABLE "public"."user_fcm_tokens" TO "service_role";









ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";































