-- =====================================================
-- Migration: Update Booking Number Format (Room Locking Version)
-- =====================================================
-- Updates the room locking version of rpc_create_booking_with_pilgrims
-- to use the new booking number format: {slug}-{YEAR}{increment}

-- This migration updates the booking number generation in the room locking version
-- of the function. The room locking version includes additional validation for
-- room availability and prevents overbooking.

-- Note: This assumes the room locking version exists as a separate function
-- or that the main function has been updated to include room locking logic.
-- If the room locking logic is in the same function as the main one,
-- this migration may not be needed (the main migration should cover it).

-- If you have a separate room locking function, update it here:

-- Drop existing function first (in case return type changed)
DROP FUNCTION IF EXISTS public.rpc_create_booking_with_pilgrims(
    UUID, UUID, TEXT, JSONB, JSONB, INTEGER, TEXT, JSONB, JSONB
);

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
    version INTEGER,
    rooms_amount NUMERIC,
    extras_amount NUMERIC,
    total_amount NUMERIC,
    deposit_amount NUMERIC
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_booking_id UUID;
    v_booking_number TEXT;
    v_increment INTEGER;
    v_org_slug TEXT;
    v_clean_slug TEXT;
    v_year INTEGER;
    v_main_booker_room_type TEXT;
    v_pilgrims_to_create JSONB[];
    v_room_item JSONB;
    v_persons_for_room INTEGER;
    v_is_first_room BOOLEAN := true;
    v_i INTEGER;
    v_room_type_count RECORD;
    v_requested_quantity INTEGER;
    v_calculated_pilgrims_count INTEGER;
    v_total_amount NUMERIC;
    v_rooms_amount NUMERIC;
    v_extras_amount NUMERIC;
    v_deposit_amount NUMERIC;
BEGIN
    -- Start transaction (implicit in function)
    
    -- Step 1: Get organisation slug
    SELECT slug INTO v_org_slug
    FROM public.organisaties
    WHERE id = p_organisation_id;
    
    -- Fallback: if slug is null, generate from bedrijfsnaam
    IF v_org_slug IS NULL OR v_org_slug = '' THEN
        SELECT lower(regexp_replace(bedrijfsnaam, '[^a-z0-9]+', '-', 'g')) INTO v_org_slug
        FROM public.organisaties
        WHERE id = p_organisation_id;
    END IF;
    
    -- Clean slug: remove dashes
    v_clean_slug := REPLACE(v_org_slug, '-', '');
    
    -- Step 2: Generate booking number using existing atomic increment function
    SELECT public.increment_booking_number(p_organisation_id) INTO v_increment;
    
    -- Step 3: Get current year
    v_year := EXTRACT(YEAR FROM CURRENT_DATE);
    
    -- Step 4: Format booking number: {slug}-{YEAR}{increment}
    -- No leading zeros, no limit (411, 412, ..., 999, 1000, 1001, ...)
    v_booking_number := v_clean_slug || '-' || v_year || v_increment;
    
    -- Step 5: Calculate pilgrims_count from room_selection (cross-field validation)
    SELECT COALESCE(SUM((value->>'quantity')::INTEGER), 0)
    INTO v_calculated_pilgrims_count
    FROM jsonb_array_elements(p_room_selection);
    
    -- Validate pilgrims_count matches room_selection sum
    IF v_calculated_pilgrims_count != p_pilgrims_count THEN
        RAISE EXCEPTION 'PILGRIMS_COUNT_MISMATCH: Calculated from room_selection: %, provided: %', 
            v_calculated_pilgrims_count, p_pilgrims_count;
    END IF;
    
    IF v_calculated_pilgrims_count < 1 THEN
        RAISE EXCEPTION 'PILGRIMS_COUNT_INVALID: At least one pilgrim is required';
    END IF;
    
    -- Step 6: Lock and validate room availability (PREVENTS OVERBOOKING)
    FOR v_room_item IN SELECT * FROM jsonb_array_elements(p_room_selection) LOOP
        v_requested_quantity := (v_room_item->>'quantity')::INTEGER;
        
        -- Lock room_type_counts row to prevent concurrent modifications
        SELECT id, count, is_bookable, price_per_person
        INTO v_room_type_count
        FROM public.room_type_counts
        WHERE id = (v_room_item->>'room_type_count_id')::UUID
        FOR UPDATE; -- Lock row to prevent race conditions
        
        -- Check if room type exists
        IF NOT FOUND THEN
            RAISE EXCEPTION 'ROOM_TYPE_NOT_FOUND: Room type % not found', v_room_item->>'room_type_count_id';
        END IF;
        
        -- Check if room is bookable
        IF NOT v_room_type_count.is_bookable THEN
            RAISE EXCEPTION 'ROOM_TYPE_NOT_BOOKABLE: Room type % is not bookable', v_room_type_count.id;
        END IF;
        
        -- Check availability (CRITICAL: prevents overbooking)
        IF v_requested_quantity > v_room_type_count.count THEN
            RAISE EXCEPTION 'ROOM_CAPACITY_EXCEEDED: Room type % is not available (requested: %, available: %)', 
                v_room_type_count.id, v_requested_quantity, v_room_type_count.count;
        END IF;
        
        -- Decrement count atomically (within same transaction)
        UPDATE public.room_type_counts
        SET 
            count = count - v_requested_quantity,
            updated_at = now()
        WHERE id = v_room_type_count.id;
    END LOOP;
    
    -- Step 7: Extract calculated amounts
    v_total_amount := (p_calculated_amounts->>'total_amount')::NUMERIC;
    v_rooms_amount := (p_calculated_amounts->>'rooms_amount')::NUMERIC;
    v_extras_amount := COALESCE((p_calculated_amounts->>'extras_amount')::NUMERIC, 0);
    v_deposit_amount := NULLIF(p_calculated_amounts->>'deposit_amount', 'null')::NUMERIC;
    
    -- Step 8: Insert booking
    INSERT INTO public.bookings (
        booking_number,
        organisation_id,
        trip_id,
        main_pilgrim_id,
        pilgrims_count,
        total_amount,
        rooms_amount,
        extras_amount,
        deposit_amount,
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
        v_calculated_pilgrims_count, -- Use calculated value, not parameter
        v_total_amount,
        v_rooms_amount,
        v_extras_amount,
        v_deposit_amount,
        p_room_selection,
        p_extras_selection,
        p_payment_method,
        'pending',
        'unpaid',
        1 -- Initial version
    ) RETURNING id, created_at INTO v_booking_id, created_at;
    
    -- Validate status transition (initial state: NULL → pending/unpaid)
    PERFORM public.validate_booking_status_transition(
        NULL::TEXT, -- old_booking_status
        'pending',  -- new_booking_status
        NULL::TEXT, -- old_payment_status
        'unpaid'    -- new_payment_status
    );
    
    -- Step 9: Prepare booking_pilgrims records
    v_main_booker_room_type := NULL;
    IF jsonb_array_length(p_room_selection) > 0 THEN
        v_main_booker_room_type := p_room_selection->0->>'room_type_label';
    END IF;
    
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
    v_is_first_room := true;
    FOR v_room_item IN SELECT * FROM jsonb_array_elements(p_room_selection) LOOP
        IF v_is_first_room THEN
            v_persons_for_room := (v_room_item->>'quantity')::INTEGER - 1;
            v_is_first_room := false;
        ELSE
            v_persons_for_room := (v_room_item->>'quantity')::INTEGER;
        END IF;
        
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
    
    -- Step 10: Insert all booking_pilgrims records (bulk insert)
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
    
    -- Validate that number of booking_pilgrims matches pilgrims_count
    IF (SELECT COUNT(*) FROM public.booking_pilgrims WHERE booking_id = v_booking_id) != v_calculated_pilgrims_count THEN
        RAISE EXCEPTION 'BOOKING_PILGRIM_COUNT_MISMATCH: Expected %, but created % booking_pilgrims records', 
            v_calculated_pilgrims_count, (SELECT COUNT(*) FROM public.booking_pilgrims WHERE booking_id = v_booking_id);
    END IF;
    
    -- Step 11: Validate status transition (initial state: NULL → pending/unpaid)
    PERFORM public.validate_booking_status_transition(
        NULL::TEXT, -- old_booking_status
        'pending',  -- new_booking_status
        NULL::TEXT, -- old_payment_status
        'unpaid'    -- new_payment_status
    );
    
    -- Return result
    RETURN QUERY
    SELECT
        v_booking_id,
        v_booking_number,
        created_at,
        'unpaid'::TEXT,
        'pending'::TEXT,
        1::INTEGER,
        v_rooms_amount,
        v_extras_amount,
        v_total_amount,
        v_deposit_amount;
    
    -- Transaction commits automatically on success
    -- On error, transaction rolls back automatically (including count decrements)
    
EXCEPTION WHEN OTHERS THEN
    -- Re-raise exception (transaction will rollback automatically)
    RAISE;
END;
$$;

-- Update comment
COMMENT ON FUNCTION public.rpc_create_booking_with_pilgrims IS 
'Creates a booking with booking_pilgrims records in a single atomic transaction. Includes room availability locking and count decrement to prevent overbooking. Booking number format: {slug}-{YEAR}{increment} (e.g., umrahtravel-2025411). Ensures no partial state if any step fails.';

