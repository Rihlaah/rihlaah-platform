-- =====================================================
-- RPC Function: rpc_complete_booking_with_pilgrims
-- =====================================================
-- Completes booking by processing all pilgrims, creating/updating records,
-- and linking them to trip_pilgrims in a single transaction.
-- Uses optimistic locking and token validation.
--
-- Parameters:
--   p_token: Booking completion token
--   p_pilgrims_data: JSONB array with pilgrim data (includes auth_user_id, medical_conditions, wheelchair_usage)
--   p_expected_version: Expected version number for optimistic locking (optional)
--
-- Returns:
--   booking_id, booking_number, version, pilgrims_processed

CREATE OR REPLACE FUNCTION public.rpc_complete_booking_with_pilgrims(
    p_token TEXT,
    p_pilgrims_data JSONB,
    p_expected_version INTEGER DEFAULT NULL
)
RETURNS TABLE (
    booking_id UUID,
    booking_number TEXT,
    version INTEGER,
    pilgrims_processed INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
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
    v_email TEXT;
    v_auth_user_id UUID;
    v_medisch TEXT;
    v_rolstoel BOOLEAN;
    v_birthdate DATE;
    v_medical_conditions_json JSONB;
BEGIN
    -- Start transaction (implicit in function)
    
    -- Step 1: Validate token and lock token row
    SELECT 
        bct.booking_id,
        bct.used_at,
        bct.expires_at,
        b.booking_number,
        b.trip_id,
        b.organisation_id,
        b.version
    INTO 
        v_booking_id,
        v_token_used_at,
        v_token_expires_at,
        v_booking_number,
        v_trip_id,
        v_organisation_id,
        v_current_version
    FROM public.booking_completion_tokens bct
    INNER JOIN public.bookings b ON b.id = bct.booking_id
    WHERE bct.token = p_token
    FOR UPDATE OF bct, b; -- Lock both token and booking rows
    
    -- Check if token exists
    IF v_booking_id IS NULL THEN
        RAISE EXCEPTION 'Token not found or invalid';
    END IF;
    
    -- Check if token already used
    IF v_token_used_at IS NOT NULL THEN
        RAISE EXCEPTION 'Token has already been used';
    END IF;
    
    -- Check if token expired
    IF v_token_expires_at < now() THEN
        RAISE EXCEPTION 'Token has expired';
    END IF;
    
    -- Step 2: Validate version if provided (optimistic locking)
    IF p_expected_version IS NOT NULL AND v_current_version != p_expected_version THEN
        RAISE EXCEPTION 'Version mismatch: expected %, got %', p_expected_version, v_current_version;
    END IF;
    
    -- Step 2.5: Cross-field validation - Check number of pilgrims matches booking_pilgrims
    DECLARE
        v_expected_pilgrims_count INTEGER;
        v_provided_pilgrims_count INTEGER;
        v_open_booking_pilgrims_count INTEGER;
    BEGIN
        -- Get expected count from booking
        SELECT pilgrims_count INTO v_expected_pilgrims_count
        FROM public.bookings
        WHERE id = v_booking_id;
        
        -- Count provided pilgrims
        v_provided_pilgrims_count := jsonb_array_length(p_pilgrims_data);
        
        -- Count open booking_pilgrims (those without pilgrim_id yet)
        SELECT COUNT(*) INTO v_open_booking_pilgrims_count
        FROM public.booking_pilgrims
        WHERE booking_id = v_booking_id AND pilgrim_id IS NULL;
        
        -- Validate counts match
        IF v_provided_pilgrims_count != v_open_booking_pilgrims_count THEN
            RAISE EXCEPTION 'BOOKING_PILGRIM_COUNT_MISMATCH: Provided % pilgrims, but % booking_pilgrims records are open (expected: %)', 
                v_provided_pilgrims_count, v_open_booking_pilgrims_count, v_expected_pilgrims_count;
        END IF;
        
        IF v_provided_pilgrims_count != v_expected_pilgrims_count THEN
            RAISE EXCEPTION 'BOOKING_PILGRIM_COUNT_MISMATCH: Provided % pilgrims, but booking expects % pilgrims', 
                v_provided_pilgrims_count, v_expected_pilgrims_count;
        END IF;
    END;
    
    -- Get booking_number for trip_pilgrims (from bookings table)
    v_booking_number_for_trip := v_booking_number;
    
    -- Step 3: Process each pilgrim
    FOR v_pilgrim IN SELECT * FROM jsonb_array_elements(p_pilgrims_data) LOOP
        -- Get booking_pilgrim info
        v_booking_pilgrim_id := (v_pilgrim->>'booking_pilgrim_id')::UUID;
        
        SELECT type, preferred_roomtype, pilgrim_id
        INTO v_booking_pilgrim_type, v_booking_pilgrim_preferred_roomtype, v_booking_pilgrim_existing_pilgrim_id
        FROM public.booking_pilgrims
        WHERE id = v_booking_pilgrim_id AND booking_id = v_booking_id;
        
        IF v_booking_pilgrim_type IS NULL THEN
            RAISE EXCEPTION 'Booking pilgrim not found: %', v_booking_pilgrim_id;
        END IF;
        
        -- Data Extractie
        -- Email: Haal uit JSON, als leeg/null -> NULL (geen dummy emails meer)
        v_email := NULLIF(TRIM(v_pilgrim->>'email'), '');
        
        -- Auth User ID: Haal uit JSON (nullable)
        v_auth_user_id := NULLIF((v_pilgrim->>'auth_user_id')::TEXT, '')::UUID;
        
        -- Medical Conditions: Haal array uit JSON en converteer naar tekst (JSON string representation)
        v_medical_conditions_json := v_pilgrim->'medical_conditions';
        IF v_medical_conditions_json IS NULL OR jsonb_array_length(v_medical_conditions_json) = 0 THEN
            v_medisch := NULL;
        ELSE
            -- Converteer JSON array naar tekst (bijv. '["ADHD", "Diabetes"]' of simpelweg comma-separated)
            v_medisch := v_medical_conditions_json::TEXT;
        END IF;
        
        -- Wheelchair Usage: Haal boolean uit JSON
        v_rolstoel := COALESCE((v_pilgrim->>'wheelchair_usage')::BOOLEAN, false);
        
        -- Birthdate: Cast correct naar DATE of NULL
        v_birthdate := NULLIF(v_pilgrim->>'birthdate', '')::DATE;
        IF v_birthdate IS NULL AND v_pilgrim->>'birthdate' IS NOT NULL AND v_pilgrim->>'birthdate' != 'null' THEN
            -- Try to parse if not empty string
            BEGIN
                v_birthdate := (v_pilgrim->>'birthdate')::DATE;
            EXCEPTION WHEN OTHERS THEN
                v_birthdate := NULL;
            END;
        END IF;
        
        -- Identificatie Strategie (Volgorde is cruciaal)
        -- 1. Check ID: Heeft de booking_pilgrims regel al een pilgrim_id?
        IF v_booking_pilgrim_existing_pilgrim_id IS NOT NULL THEN
            v_pilgrim_id := v_booking_pilgrim_existing_pilgrim_id;
        -- 2. Check E-mail (Idempotency): Als ID null is EN e-mail is gevuld -> Zoek in pilgrims tabel
        ELSIF v_email IS NOT NULL THEN
            SELECT id INTO v_pilgrim_id
            FROM public.pilgrims
            WHERE organisatie_id = v_organisation_id 
              AND lower(email) = lower(v_email)
            LIMIT 1;
        ELSE
            -- 3. Nieuw: Anders -> Insert nieuwe pelgrim (v_pilgrim_id blijft NULL)
            v_pilgrim_id := NULL;
        END IF;
        
        -- De Update/Insert Logica
        IF v_pilgrim_id IS NOT NULL THEN
            -- UPDATE existing pilgrim
            UPDATE public.pilgrims SET
                organisatie_id = v_organisation_id,
                voornaam = NULLIF(TRIM(v_pilgrim->>'first_name'), ''),
                achternaam = NULLIF(TRIM(v_pilgrim->>'last_name'), ''),
                geslacht = NULLIF(TRIM(v_pilgrim->>'gender'), ''),
                geboortedatum = v_birthdate,
                nationaliteit = NULLIF(TRIM(v_pilgrim->>'nationaliteit'), ''),
                email = v_email, -- Kan NULL zijn
                mobiel = NULLIF(TRIM(v_pilgrim->>'phone'), ''),
                adres = NULLIF(TRIM(v_pilgrim->>'address'), ''),
                postcode = NULLIF(TRIM(v_pilgrim->>'postal_code'), ''),
                woonplaats = NULLIF(TRIM(v_pilgrim->>'city'), ''),
                paspoortnummer = NULLIF(TRIM(v_pilgrim->>'paspoortnummer'), ''),
                paspoort_vervaldatum = NULLIF(v_pilgrim->>'paspoort_vervaldatum', '')::DATE,
                medische_aandoeningen = v_medisch, -- NIEUW
                rolstoel = v_rolstoel, -- NIEUW
                auth_user_id = v_auth_user_id, -- NIEUW
                noodcontact_naam = NULLIF(TRIM(v_pilgrim->>'noodcontact_naam'), ''),
                noodcontact_mobiel = NULLIF(TRIM(v_pilgrim->>'noodcontact_mobiel'), ''),
                noodcontact_relatie = NULLIF(TRIM(v_pilgrim->>'noodcontact_relatie'), ''),
                voorkeursmethode_contact = NULLIF(TRIM(v_pilgrim->>'voorkeursmethode_contact'), ''),
                updated_at = now()
            WHERE id = v_pilgrim_id;
        ELSE
            -- INSERT new pilgrim
            INSERT INTO public.pilgrims (
                organisatie_id,
                voornaam,
                achternaam,
                geslacht,
                geboortedatum,
                nationaliteit,
                email,
                mobiel,
                adres,
                postcode,
                woonplaats,
                voorkeurstaal,
                paspoortnummer,
                paspoort_vervaldatum,
                visum_status,
                medische_aandoeningen,
                rolstoel,
                auth_user_id,
                noodcontact_naam,
                noodcontact_mobiel,
                noodcontact_relatie,
                voorkeursmethode_contact
            ) VALUES (
                v_organisation_id,
                NULLIF(TRIM(v_pilgrim->>'first_name'), ''),
                NULLIF(TRIM(v_pilgrim->>'last_name'), ''),
                NULLIF(TRIM(v_pilgrim->>'gender'), ''),
                v_birthdate,
                NULLIF(TRIM(v_pilgrim->>'nationaliteit'), ''),
                v_email, -- Kan NULL zijn
                NULLIF(TRIM(v_pilgrim->>'phone'), ''),
                NULLIF(TRIM(v_pilgrim->>'address'), ''),
                NULLIF(TRIM(v_pilgrim->>'postal_code'), ''),
                NULLIF(TRIM(v_pilgrim->>'city'), ''),
                'Nederlands', -- Default voorkeurstaal
                NULLIF(TRIM(v_pilgrim->>'paspoortnummer'), ''),
                NULLIF(v_pilgrim->>'paspoort_vervaldatum', '')::DATE,
                NULLIF(TRIM(v_pilgrim->>'visum_status'), ''),
                v_medisch, -- NIEUW
                v_rolstoel, -- NIEUW
                v_auth_user_id, -- NIEUW
                NULLIF(TRIM(v_pilgrim->>'noodcontact_naam'), ''),
                NULLIF(TRIM(v_pilgrim->>'noodcontact_mobiel'), ''),
                NULLIF(TRIM(v_pilgrim->>'noodcontact_relatie'), ''),
                NULLIF(TRIM(v_pilgrim->>'voorkeursmethode_contact'), '')
            )
            ON CONFLICT (organisatie_id, lower(email)) 
            DO UPDATE SET
                voornaam = EXCLUDED.voornaam,
                achternaam = EXCLUDED.achternaam,
                geslacht = EXCLUDED.geslacht,
                geboortedatum = EXCLUDED.geboortedatum,
                nationaliteit = EXCLUDED.nationaliteit,
                mobiel = EXCLUDED.mobiel,
                adres = EXCLUDED.adres,
                postcode = EXCLUDED.postcode,
                woonplaats = EXCLUDED.woonplaats,
                paspoortnummer = EXCLUDED.paspoortnummer,
                paspoort_vervaldatum = EXCLUDED.paspoort_vervaldatum,
                visum_status = EXCLUDED.visum_status,
                medische_aandoeningen = EXCLUDED.medische_aandoeningen,
                rolstoel = EXCLUDED.rolstoel,
                auth_user_id = COALESCE(EXCLUDED.auth_user_id, pilgrims.auth_user_id), -- Preserve existing if new is NULL
                noodcontact_naam = EXCLUDED.noodcontact_naam,
                noodcontact_mobiel = EXCLUDED.noodcontact_mobiel,
                noodcontact_relatie = EXCLUDED.noodcontact_relatie,
                voorkeursmethode_contact = EXCLUDED.voorkeursmethode_contact,
                updated_at = now()
            RETURNING id INTO v_pilgrim_id;
            
            -- If RETURNING didn't work (shouldn't happen), get ID manually
            IF v_pilgrim_id IS NULL THEN
                IF v_email IS NOT NULL THEN
                    SELECT id INTO v_pilgrim_id
                    FROM public.pilgrims
                    WHERE lower(email) = lower(v_email) AND organisatie_id = v_organisation_id;
                ELSE
                    -- If no email, we need to find by other means (shouldn't happen, but safety check)
                    RAISE EXCEPTION 'Failed to get pilgrim_id after insert (no email provided)';
                END IF;
            END IF;
        END IF;
        
        -- Store main_pilgrim_id
        IF v_booking_pilgrim_type = 'main' THEN
            v_main_pilgrim_id := v_pilgrim_id;
        END IF;
        
        -- Koppeling: Update booking_pilgrim with pilgrim_id and snapshot data
        UPDATE public.booking_pilgrims
        SET 
            pilgrim_id = v_pilgrim_id,
            first_name = NULLIF(TRIM(v_pilgrim->>'first_name'), ''),
            last_name = NULLIF(TRIM(v_pilgrim->>'last_name'), ''),
            birthdate = v_birthdate,
            gender = NULLIF(TRIM(v_pilgrim->>'gender'), '')
        WHERE id = v_booking_pilgrim_id;
        
        -- Validate room_type_booked exists in booking.room_selection (cross-field validation)
        DECLARE
            v_room_type_exists BOOLEAN;
        BEGIN
            SELECT EXISTS(
                SELECT 1
                FROM jsonb_array_elements(
                    (SELECT room_selection FROM public.bookings WHERE id = v_booking_id)
                ) AS room
                WHERE room->>'room_type_label' = v_booking_pilgrim_preferred_roomtype
            ) INTO v_room_type_exists;
            
            IF NOT v_room_type_exists THEN
                RAISE EXCEPTION 'ROOM_TYPE_BOOKED_MISMATCH: Room type "%" not found in booking room_selection', 
                    v_booking_pilgrim_preferred_roomtype;
            END IF;
        END;
        
        -- Insert/Update trip_pilgrim
        -- Normalize room_type_booked (must be one of: '1-persoons', '2-persoons', '3-persoons', '4-persoons')
        INSERT INTO public.trip_pilgrims (
            trip_id,
            pilgrim_id,
            booking_number,
            co_bookers_together,
            room_type_booked,
            geslacht,
            is_main_booker,
            group_id
        ) VALUES (
            v_trip_id,
            v_pilgrim_id,
            v_booking_number_for_trip,
            true, -- ALWAYS true for online bookings
            v_booking_pilgrim_preferred_roomtype,
            NULLIF(TRIM(v_pilgrim->>'gender'), ''), -- Normalized gender
            (v_booking_pilgrim_type = 'main'),
            NULL
        ) ON CONFLICT (trip_id, pilgrim_id) DO UPDATE SET
            booking_number = EXCLUDED.booking_number,
            co_bookers_together = EXCLUDED.co_bookers_together,
            room_type_booked = EXCLUDED.room_type_booked,
            geslacht = EXCLUDED.geslacht,
            is_main_booker = EXCLUDED.is_main_booker;
        
        v_pilgrims_processed := v_pilgrims_processed + 1;
    END LOOP;
    
    -- Step 4: Update booking main_pilgrim_id
    IF v_main_pilgrim_id IS NOT NULL THEN
        UPDATE public.bookings
        SET 
            main_pilgrim_id = v_main_pilgrim_id,
            version = version + 1,
            updated_at = now()
        WHERE id = v_booking_id;
    ELSE
        -- Still increment version even if no main_pilgrim_id
        UPDATE public.bookings
        SET 
            version = version + 1,
            updated_at = now()
        WHERE id = v_booking_id;
    END IF;
    
    -- Step 5: Mark token as used (if not already used)
    -- Note: Token should already be consumed via rpc_consume_booking_completion_token before calling this RPC
    -- This is a safety check to ensure token is marked as used even if called directly
    UPDATE public.booking_completion_tokens
    SET used_at = now(), updated_at = now()
    WHERE token = p_token AND used_at IS NULL;
    
    -- Return result
    RETURN QUERY
    SELECT
        v_booking_id,
        v_booking_number,
        v_current_version + 1,
        v_pilgrims_processed;
    
    -- Transaction commits automatically on success
    -- On error, transaction rolls back automatically
    
EXCEPTION WHEN OTHERS THEN
    -- Re-raise exception (transaction will rollback automatically)
    RAISE;
END;
$$;

-- Add comment
COMMENT ON FUNCTION public.rpc_complete_booking_with_pilgrims IS 
'Completes booking by processing all pilgrims in a single atomic transaction. Creates/updates pilgrims, links to booking_pilgrims and trip_pilgrims, updates booking, and marks token as used. Includes token validation and optimistic locking. Supports NULL emails (no dummy addresses), medical conditions, wheelchair usage, and auth_user_id mapping.';
