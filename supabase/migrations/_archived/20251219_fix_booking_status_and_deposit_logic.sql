-- =====================================================
-- Fix: Booking Status & Deposit Amount Logic
-- =====================================================
-- Fixes two regressions in rpc_create_booking_with_pilgrims:
-- 
-- 1. Booking Status Fix:
--    - Status should be 'confirmed' if payment_provider = 'cash'
--    - Status should be 'pending' for all other payment providers
--    - Currently hardcoded to 'pending' for all bookings
--
-- 2. Deposit Amount Fix:
--    - deposit_amount should be NULL if payment_method = 'full'
--    - Currently sometimes incorrectly set from JSON even for full payments
--
-- Changes:
-- - Add v_booking_status variable
-- - Determine status based on p_payment_provider
-- - Force deposit_amount to NULL when payment_method = 'full'
-- - Use v_booking_status in INSERT and RETURN QUERY
-- - Update validate_booking_status_transition call to use v_booking_status
-- =====================================================

-- Drop existing function (handle both old and new signatures)
DROP FUNCTION IF EXISTS public.rpc_create_booking_with_pilgrims(
    UUID, UUID, TEXT, JSONB, JSONB, INTEGER, TEXT, JSONB, JSONB
) CASCADE;

DROP FUNCTION IF EXISTS public.rpc_create_booking_with_pilgrims(
    UUID, UUID, TEXT, JSONB, JSONB, INTEGER, TEXT, JSONB, JSONB, TEXT
) CASCADE;

-- Recreate function with fixes
CREATE OR REPLACE FUNCTION public.rpc_create_booking_with_pilgrims(
    p_organisation_id UUID,
    p_trip_id UUID,
    p_trip_reiscode TEXT,
    p_main_booker JSONB,
    p_room_selection JSONB,
    p_pilgrims_count INTEGER,
    p_payment_method TEXT,
    p_calculated_amounts JSONB,
    p_extras_selection JSONB DEFAULT NULL,
    p_payment_provider TEXT DEFAULT NULL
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
    v_booking_status TEXT;  -- FIX: Variable for dynamic booking status
    v_created_at TIMESTAMPTZ;
BEGIN
    -- Start transaction (implicit in function)
    
    -- Step 1: Generate booking number using existing atomic increment function
    SELECT public.increment_booking_number(p_organisation_id) INTO v_increment;
    
    -- Format booking number: BOOKING-{tripCode}-{increment}
    v_booking_number := 'BOOKING-' || 
        upper(regexp_replace(p_trip_reiscode, '[^A-Z0-9]', '', 'g')) || 
        '-' || 
        lpad(v_increment::TEXT, 3, '0');
    
    -- Step 1.5: Calculate pilgrims_count from room_selection (cross-field validation)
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
    
    -- Step 2: Lock and validate room availability (PREVENTS OVERBOOKING)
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
    
    -- Step 3: Extract calculated amounts
    v_total_amount := (p_calculated_amounts->>'total_amount')::NUMERIC;
    v_rooms_amount := (p_calculated_amounts->>'rooms_amount')::NUMERIC;
    v_extras_amount := COALESCE((p_calculated_amounts->>'extras_amount')::NUMERIC, 0);
    
    -- FIX 2: Deposit amount logic - force NULL if payment_method is 'full'
    IF p_payment_method = 'full' THEN
        v_deposit_amount := NULL;
    ELSE
        -- Only extract deposit_amount if payment_method is 'deposit'
        v_deposit_amount := NULLIF(p_calculated_amounts->>'deposit_amount', 'null')::NUMERIC;
    END IF;
    
    -- FIX 1: Determine booking status based on payment_provider
    IF p_payment_provider = 'cash' OR p_payment_provider = 'contant' THEN
        v_booking_status := 'confirmed';
    ELSE
        v_booking_status := 'pending';
    END IF;
    
    -- Step 4: Insert booking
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
        payment_provider,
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
        v_deposit_amount,  -- FIX: NULL if payment_method = 'full'
        p_room_selection,
        p_extras_selection,
        p_payment_method,
        p_payment_provider,
        v_booking_status,  -- FIX: Use dynamic status instead of hardcoded 'pending'
        'unpaid',
        1 -- Initial version
    ) RETURNING id, created_at INTO v_booking_id, v_created_at;
    
    -- Validate status transition (initial state: NULL → v_booking_status/unpaid)
    PERFORM public.validate_booking_status_transition(
        NULL::TEXT,        -- old_booking_status
        v_booking_status, -- FIX: Use dynamic status instead of hardcoded 'pending'
        NULL::TEXT,       -- old_payment_status
        'unpaid'          -- new_payment_status
    );
    
    -- Step 5: Prepare booking_pilgrims records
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
                'first_name', 'Mede-reiziger',
                'last_name', '(Nog invullen)',
                'birthdate', NULL,
                'gender', NULL,
                'email', NULL,
                'phone', NULL,
                'preferred_roomtype', v_room_item->>'room_type_label'
            ));
        END LOOP;
    END LOOP;
    
    -- Step 6: Insert all booking_pilgrims records (bulk insert)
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
    
    -- Return result
    RETURN QUERY
    SELECT
        v_booking_id,
        v_booking_number,
        v_created_at,
        'unpaid'::TEXT,
        v_booking_status,  -- FIX: Use dynamic status instead of hardcoded 'pending'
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

-- Add comment
COMMENT ON FUNCTION public.rpc_create_booking_with_pilgrims IS 
'Creates a booking with booking_pilgrims records in a single atomic transaction. Includes room availability locking and count decrement to prevent overbooking. FIXED: Booking status is ''confirmed'' for cash payments, ''pending'' for others. FIXED: deposit_amount is NULL when payment_method is ''full''.';

