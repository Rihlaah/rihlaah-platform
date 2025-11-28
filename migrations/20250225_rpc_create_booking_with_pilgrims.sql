-- =====================================================
-- RPC Function: rpc_create_booking_with_pilgrims
-- =====================================================
-- Creates a booking with booking_pilgrims records in a single transaction.
-- This ensures atomicity: if any step fails, the entire operation is rolled back.
--
-- Parameters:
--   p_organisation_id: Organisation UUID
--   p_trip_id: Trip UUID
--   p_trip_reiscode: Trip reiscode for booking number generation
--   p_main_booker: JSONB with main booker data
--   p_room_selection: JSONB array with room selections
--   p_extras_selection: JSONB array with extras selections (optional)
--   p_pilgrims_count: Total number of pilgrims
--   p_payment_method: Payment method ('full' or 'deposit')
--   p_calculated_amounts: JSONB with {total_amount, rooms_amount, extras_amount}
--
-- Returns:
--   booking_id, booking_number, created_at, payment_status, booking_status, version

CREATE OR REPLACE FUNCTION public.rpc_create_booking_with_pilgrims(
    p_organisation_id UUID,
    p_trip_id UUID,
    p_trip_reiscode TEXT,
    p_main_booker JSONB,
    p_room_selection JSONB,
    p_pilgrims_count INTEGER,
    p_payment_method TEXT,
    p_calculated_amounts JSONB,
    p_extras_selection JSONB DEFAULT NULL
)
RETURNS TABLE (
    booking_id UUID,
    booking_number TEXT,
    created_at TIMESTAMPTZ,
    payment_status TEXT,
    booking_status TEXT,
    version INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_booking_id UUID;
    v_booking_number TEXT;
    v_increment INTEGER;
    v_main_booker_room_type TEXT;
    v_pilgrims_to_create JSONB[];
    v_room_item JSONB;
    v_persons_for_room INTEGER;
    v_is_first_room BOOLEAN := true;
    v_i INTEGER;
BEGIN
    -- Start transaction (implicit in function)
    
    -- Step 1: Generate booking number using existing atomic increment function
    -- This ensures consistency with the existing booking number generation logic
    SELECT public.increment_booking_number(p_organisation_id) INTO v_increment;
    
    -- Format booking number: BOOKING-{tripCode}-{increment}
    -- Sanitize trip code (remove invalid characters, uppercase)
    v_booking_number := 'BOOKING-' || 
        upper(regexp_replace(p_trip_reiscode, '[^A-Z0-9]', '', 'g')) || 
        '-' || 
        lpad(v_increment::TEXT, 3, '0');
    
    -- Step 2: Insert booking
    INSERT INTO public.bookings (
        booking_number,
        organisation_id,
        trip_id,
        main_pilgrim_id,
        pilgrims_count,
        total_amount,
        rooms_amount,
        extras_amount,
        room_selection,
        extras_selection,
        payment_method,
        booking_status,
        payment_status,
        version
    ) VALUES (
        v_booking_number,
        p_organisation_id,
        p_trip_id,
        NULL, -- Will be set in booking-complete flow
        p_pilgrims_count,
        (p_calculated_amounts->>'total_amount')::NUMERIC,
        (p_calculated_amounts->>'rooms_amount')::NUMERIC,
        (p_calculated_amounts->>'extras_amount')::NUMERIC,
        p_room_selection,
        p_extras_selection,
        p_payment_method,
        'pending',
        'unpaid',
        1 -- Initial version
    ) RETURNING id, created_at INTO v_booking_id, created_at;
    
    -- Step 3: Prepare booking_pilgrims records
    -- Main booker gets first room_type_label
    v_main_booker_room_type := NULL;
    IF jsonb_array_length(p_room_selection) > 0 THEN
        v_main_booker_room_type := p_room_selection->0->>'room_type_label';
    END IF;
    
    -- Build array of booking_pilgrims records
    v_pilgrims_to_create := ARRAY[]::JSONB[];
    
    -- Add main booker
    v_pilgrims_to_create := array_append(v_pilgrims_to_create, jsonb_build_object(
        'booking_id', v_booking_id,
        'type', 'main',
        'first_name', p_main_booker->>'first_name',
        'last_name', p_main_booker->>'last_name',
        'birthdate', NULLIF(p_main_booker->>'birthdate', 'null'),
        'gender', p_main_booker->>'gender',
        'email', p_main_booker->>'email',
        'phone', NULLIF(p_main_booker->>'phone', 'null'),
        'preferred_roomtype', v_main_booker_room_type
    ));
    
    -- Add additional pilgrims based on room_selection quantities
    -- IMPORTANT: quantity = aantal pelgrims, NIET occupancy * quantity
    v_is_first_room := true;
    FOR v_room_item IN SELECT * FROM jsonb_array_elements(p_room_selection) LOOP
        -- First room: quantity - 1 (main booker already counts as 1)
        -- Subsequent rooms: all quantities
        IF v_is_first_room THEN
            v_persons_for_room := (v_room_item->>'quantity')::INTEGER - 1;
            v_is_first_room := false;
        ELSE
            v_persons_for_room := (v_room_item->>'quantity')::INTEGER;
        END IF;
        
        -- Create N additional pilgrim records for this room
        FOR v_i IN 1..v_persons_for_room LOOP
            v_pilgrims_to_create := array_append(v_pilgrims_to_create, jsonb_build_object(
                'booking_id', v_booking_id,
                'type', 'additional',
                'first_name', '',
                'last_name', '',
                'birthdate', NULL,
                'gender', NULL,
                'email', NULL,
                'phone', NULL,
                'preferred_roomtype', v_room_item->>'room_type_label'
            ));
        END LOOP;
    END LOOP;
    
    -- Step 4: Insert all booking_pilgrims records (bulk insert)
    INSERT INTO public.booking_pilgrims (
        booking_id,
        type,
        first_name,
        last_name,
        birthdate,
        gender,
        email,
        phone,
        preferred_roomtype
    )
    SELECT
        (bp->>'booking_id')::UUID,
        (bp->>'type')::TEXT,
        bp->>'first_name',
        bp->>'last_name',
        NULLIF(bp->>'birthdate', 'null')::DATE,
        NULLIF(bp->>'gender', 'null')::TEXT,
        NULLIF(bp->>'email', 'null')::TEXT,
        NULLIF(bp->>'phone', 'null')::TEXT,
        NULLIF(bp->>'preferred_roomtype', 'null')::TEXT
    FROM unnest(v_pilgrims_to_create) AS bp;
    
    -- Return result
    RETURN QUERY
    SELECT
        v_booking_id,
        v_booking_number,
        created_at,
        'unpaid'::TEXT,
        'pending'::TEXT,
        1::INTEGER;
    
    -- Transaction commits automatically on success
    -- On error, transaction rolls back automatically
    
EXCEPTION WHEN OTHERS THEN
    -- Re-raise exception (transaction will rollback automatically)
    RAISE;
END;
$$;

-- Add comment
COMMENT ON FUNCTION public.rpc_create_booking_with_pilgrims IS 
'Creates a booking with booking_pilgrims records in a single atomic transaction. Ensures no partial state if any step fails.';

