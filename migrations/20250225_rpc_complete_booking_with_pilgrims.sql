-- =====================================================
-- RPC Function: rpc_complete_booking_with_pilgrims
-- =====================================================
-- Completes booking by processing all pilgrims, creating/updating records,
-- and linking them to trip_pilgrims in a single transaction.
-- Uses optimistic locking and token validation.
--
-- Parameters:
--   p_token: Booking completion token
--   p_pilgrims_data: JSONB array with pilgrim data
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
    v_email TEXT;
    v_main_booker_email TEXT;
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
    
    -- Get main booker email for pilgrim creation
    SELECT email INTO v_main_booker_email
    FROM public.booking_pilgrims
    WHERE booking_id = v_booking_id AND type = 'main'
    LIMIT 1;
    
    -- Step 3: Process each pilgrim
    FOR v_pilgrim IN SELECT * FROM jsonb_array_elements(p_pilgrims_data) LOOP
        -- Get booking_pilgrim info
        v_booking_pilgrim_id := (v_pilgrim->>'booking_pilgrim_id')::UUID;
        
        SELECT type, preferred_roomtype
        INTO v_booking_pilgrim_type, v_booking_pilgrim_preferred_roomtype
        FROM public.booking_pilgrims
        WHERE id = v_booking_pilgrim_id AND booking_id = v_booking_id;
        
        IF v_booking_pilgrim_type IS NULL THEN
            RAISE EXCEPTION 'Booking pilgrim not found: %', v_booking_pilgrim_id;
        END IF;
        
        -- Determine email for pilgrim
        IF v_booking_pilgrim_type = 'main' THEN
            v_email := COALESCE(v_main_booker_email, 
                format('booking-%s-%s@temp.rihlaah.com', v_booking_number, v_pilgrims_processed));
        ELSE
            v_email := format('booking-%s-%s@temp.rihlaah.com', v_booking_number, v_pilgrims_processed);
        END IF;
        
        -- Create or update pilgrim
        -- Use unique index on (organisatie_id, lower(email)) for conflict resolution
        INSERT INTO public.pilgrims (
            organisatie_id,
            voornaam,
            achternaam,
            geboortedatum,
            geslacht,
            email,
            mobiel,
            adres,
            postcode,
            woonplaats,
            voorkeurstaal,
            nationaliteit,
            paspoortnummer,
            paspoort_vervaldatum,
            visum_status,
            noodcontact_naam,
            noodcontact_mobiel,
            noodcontact_relatie,
            voorkeursmethode_contact
        ) VALUES (
            v_organisation_id,
            v_pilgrim->>'first_name',
            v_pilgrim->>'last_name',
            NULLIF(v_pilgrim->>'birthdate', 'null')::DATE,
            v_pilgrim->>'gender', -- Should already be normalized to 'man' or 'vrouw'
            v_email,
            COALESCE(NULLIF(v_pilgrim->>'phone', 'null'), ''),
            '',
            '',
            '',
            'Nederlands',
            NULLIF(v_pilgrim->>'nationaliteit', 'null')::TEXT,
            NULLIF(v_pilgrim->>'paspoortnummer', 'null')::TEXT,
            NULLIF(v_pilgrim->>'paspoort_vervaldatum', 'null')::DATE,
            NULLIF(v_pilgrim->>'visum_status', 'null')::TEXT,
            NULLIF(v_pilgrim->>'noodcontact_naam', 'null')::TEXT,
            NULLIF(v_pilgrim->>'noodcontact_mobiel', 'null')::TEXT,
            NULLIF(v_pilgrim->>'noodcontact_relatie', 'null')::TEXT,
            NULLIF(v_pilgrim->>'voorkeursmethode_contact', 'null')::TEXT
        )
        ON CONFLICT (organisatie_id, lower(email)) DO UPDATE SET
            voornaam = EXCLUDED.voornaam,
            achternaam = EXCLUDED.achternaam,
            geboortedatum = EXCLUDED.geboortedatum,
            geslacht = EXCLUDED.geslacht,
            nationaliteit = EXCLUDED.nationaliteit,
            paspoortnummer = EXCLUDED.paspoortnummer,
            paspoort_vervaldatum = EXCLUDED.paspoort_vervaldatum,
            visum_status = EXCLUDED.visum_status,
            noodcontact_naam = EXCLUDED.noodcontact_naam,
            noodcontact_mobiel = EXCLUDED.noodcontact_mobiel,
            noodcontact_relatie = EXCLUDED.noodcontact_relatie,
            voorkeursmethode_contact = EXCLUDED.voorkeursmethode_contact
        RETURNING id INTO v_pilgrim_id;
        
        -- If RETURNING didn't work (shouldn't happen), get ID manually
        IF v_pilgrim_id IS NULL THEN
            SELECT id INTO v_pilgrim_id
            FROM public.pilgrims
            WHERE lower(email) = lower(v_email) AND organisatie_id = v_organisation_id;
        END IF;
        
        -- Store main_pilgrim_id
        IF v_booking_pilgrim_type = 'main' THEN
            v_main_pilgrim_id := v_pilgrim_id;
        END IF;
        
        -- Update booking_pilgrim with pilgrim_id and snapshot data
        UPDATE public.booking_pilgrims
        SET 
            pilgrim_id = v_pilgrim_id,
            first_name = v_pilgrim->>'first_name',
            last_name = v_pilgrim->>'last_name',
            birthdate = NULLIF(v_pilgrim->>'birthdate', 'null')::DATE,
            gender = v_pilgrim->>'gender'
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
        
        -- Insert trip_pilgrim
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
            v_pilgrim->>'gender', -- Normalized gender
            (v_booking_pilgrim_type = 'main'),
            NULL
        ) ON CONFLICT (trip_id, pilgrim_id) DO NOTHING; -- Prevent duplicate trip_pilgrims if already exists
        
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
'Completes booking by processing all pilgrims in a single atomic transaction. Creates/updates pilgrims, links to booking_pilgrims and trip_pilgrims, updates booking, and marks token as used. Includes token validation and optimistic locking.';

