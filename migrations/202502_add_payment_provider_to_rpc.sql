-- =====================================================
-- Add payment_provider parameter to rpc_create_booking_with_pilgrims
-- =====================================================
-- Adds payment_provider parameter to the RPC function and stores it in the bookings table
-- 
-- Changes:
-- - Add p_payment_provider TEXT parameter (optional, nullable)
-- - Store payment_provider in bookings table INSERT
-- 
-- Also includes all previous fixes:
-- 1. v_created_at fix (ambiguous column reference)
-- 2. booking_number format fix (slug-jaar-increment)
-- 3. Placeholder fix for additional pilgrims
-- 4. Deposit amount logic fix (only store if payment_method is 'deposit')
-- =====================================================

-- Drop existing function first (with old signature - 9 parameters)
DROP FUNCTION IF EXISTS public.rpc_create_booking_with_pilgrims(
    UUID, UUID, TEXT, JSONB, JSONB, INTEGER, TEXT, JSONB, JSONB
) CASCADE;

-- Also drop if it exists with new signature (10 parameters - with payment_provider)
DROP FUNCTION IF EXISTS public.rpc_create_booking_with_pilgrims(
    UUID, UUID, TEXT, JSONB, JSONB, INTEGER, TEXT, JSONB, JSONB, TEXT
) CASCADE;

-- Recreate function with payment_provider parameter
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
    p_payment_provider TEXT DEFAULT NULL  -- NIEUW: Payment provider (ideal, bancontact, creditcard, cash, etc.)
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
    v_org_slug TEXT;
    v_clean_slug TEXT;
    v_year INTEGER;
    v_main_booker_room_type TEXT;
    v_pilgrims_to_create JSONB[];
    v_room_item JSONB;
    v_persons_for_room INTEGER;
    v_is_first_room BOOLEAN := true;
    v_i INTEGER;
    v_created_at TIMESTAMPTZ;  -- EXPLICIT: Declare variable for created_at to avoid ambiguity
    v_deposit_amount NUMERIC;   -- Variable for deposit_amount
BEGIN
    -- Step 1: Get organisation slug
    SELECT slug INTO v_org_slug
    FROM public.organisaties
    WHERE id = p_organisation_id;
    
    -- Fallback: if slug is null or empty, generate from bedrijfsnaam
    IF v_org_slug IS NULL OR v_org_slug = '' THEN
        SELECT lower(regexp_replace(bedrijfsnaam, '[^a-z0-9]+', '-', 'g')) INTO v_org_slug
        FROM public.organisaties
        WHERE id = p_organisation_id;
    END IF;
    
    -- Step 2: Clean slug - remove all dashes
    v_clean_slug := REPLACE(v_org_slug, '-', '');
    
    -- Step 3: Get increment (atomic operation)
    SELECT public.increment_booking_number(p_organisation_id) INTO v_increment;
    
    -- Step 4: Get current year
    v_year := EXTRACT(YEAR FROM CURRENT_DATE);
    
    -- Step 5: Generate booking number in NEW format: {slug}-{YEAR}{increment}
    -- Example: umrahtravel-2025415
    -- NO 'BOOKING-' prefix, NO leading zeros, NO limit (411, 412, ..., 999, 1000, 1001, ...)
    v_booking_number := v_clean_slug || '-' || v_year || v_increment;
    
    -- Step 6: Determine deposit_amount based on payment_method
    -- Only set deposit_amount if payment_method is 'deposit', otherwise NULL
    IF p_payment_method = 'deposit' THEN
        v_deposit_amount := NULLIF(p_calculated_amounts->>'deposit_amount', 'null')::NUMERIC;
    ELSE
        v_deposit_amount := NULL;
    END IF;
    
    -- Step 7: Insert booking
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
        payment_provider,  -- NIEUW: Store payment provider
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
        v_deposit_amount,  -- FIXED: Only set if payment_method is 'deposit', otherwise NULL
        p_room_selection,
        p_extras_selection,
        p_payment_method,
        p_payment_provider,  -- NIEUW: Store payment provider
        'pending',
        'unpaid',
        1 -- Initial version
    ) RETURNING id INTO v_booking_id;  -- Get booking ID first
    
    -- Get created_at separately to avoid ambiguity
    -- CRITICAL: Use table alias (b.) to avoid ambiguous column reference
    SELECT b.created_at INTO v_created_at
    FROM public.bookings b
    WHERE b.id = v_booking_id;
    
    -- Step 8: Prepare booking_pilgrims records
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
        -- FIXED: Use placeholders instead of empty strings to satisfy check constraints
        FOR v_i IN 1..v_persons_for_room LOOP
            v_pilgrims_to_create := array_append(v_pilgrims_to_create, jsonb_build_object(
                'booking_id', v_booking_id,
                'type', 'additional',
                'first_name', 'Mede-reiziger',  -- FIXED: Placeholder instead of empty string
                'last_name', '(Nog invullen)',    -- FIXED: Placeholder instead of empty string
                'birthdate', NULL,
                'gender', NULL,
                'email', NULL,
                'phone', NULL,
                'preferred_roomtype', v_room_item->>'room_type_label'
            ));
        END LOOP;
    END LOOP;
    
    -- Step 9: Insert all booking_pilgrims records (bulk insert)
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
    
    -- Step 10: Return result
    -- EXPLICIT: Use v_created_at variable, not created_at column
    RETURN QUERY
    SELECT
        v_booking_id,
        v_booking_number,
        v_created_at,  -- EXPLICIT: Use variable, not column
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

-- Update comment
COMMENT ON FUNCTION public.rpc_create_booking_with_pilgrims IS 
'Creates a booking with booking_pilgrims records in a single atomic transaction. Booking number format: {organisatie_slug}-{jaar}{increment} (e.g., umrahtravel-2025415). FIXED: Uses explicit v_created_at variable to avoid ambiguous column reference. FIXED: Uses placeholders for additional pilgrims (Mede-reiziger / (Nog invullen)) to satisfy check constraints. FIXED: Only stores deposit_amount when payment_method is ''deposit'', otherwise sets it to NULL. NEW: Accepts and stores payment_provider parameter (ideal, bancontact, creditcard, cash, etc.).';

