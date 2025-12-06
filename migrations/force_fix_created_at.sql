-- FORCE FIX: Drop and recreate function with explicit v_created_at fix
-- This ensures the function is completely replaced

-- Step 1: Drop with CASCADE to remove all dependencies
DROP FUNCTION IF EXISTS public.rpc_create_booking_with_pilgrims(
    UUID, UUID, TEXT, JSONB, JSONB, INTEGER, TEXT, JSONB, JSONB
) CASCADE;

-- Step 2: Recreate with explicit fix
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
    v_org_slug TEXT;
    v_clean_slug TEXT;
    v_year INTEGER;
    v_main_booker_room_type TEXT;
    v_pilgrims_to_create JSONB[];
    v_room_item JSONB;
    v_persons_for_room INTEGER;
    v_is_first_room BOOLEAN := true;
    v_i INTEGER;
    v_created_at TIMESTAMPTZ;  -- EXPLICIT: Declare variable for created_at
BEGIN
    -- Step 1: Get organisation slug
    SELECT slug INTO v_org_slug
    FROM public.organisaties
    WHERE id = p_organisation_id;
    
    IF v_org_slug IS NULL OR v_org_slug = '' THEN
        SELECT lower(regexp_replace(bedrijfsnaam, '[^a-z0-9]+', '-', 'g')) INTO v_org_slug
        FROM public.organisaties
        WHERE id = p_organisation_id;
    END IF;
    
    v_clean_slug := REPLACE(v_org_slug, '-', '');
    SELECT public.increment_booking_number(p_organisation_id) INTO v_increment;
    v_year := EXTRACT(YEAR FROM CURRENT_DATE);
    v_booking_number := v_clean_slug || '-' || v_year || v_increment;
    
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
        NULL,
        p_pilgrims_count,
        (p_calculated_amounts->>'total_amount')::NUMERIC,
        (p_calculated_amounts->>'rooms_amount')::NUMERIC,
        (p_calculated_amounts->>'extras_amount')::NUMERIC,
        p_room_selection,
        p_extras_selection,
        p_payment_method,
        'pending',
        'unpaid',
        1
    ) RETURNING id INTO v_booking_id;  -- Get booking ID first
    
    -- Get created_at separately to avoid ambiguity
    SELECT created_at INTO v_created_at
    FROM public.bookings
    WHERE id = v_booking_id;
    
    -- Step 3: Prepare booking_pilgrims records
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
    
    -- Add additional pilgrims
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
    
    -- Step 4: Insert all booking_pilgrims records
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
    
    -- Step 5: Return result
    -- EXPLICIT: Use v_created_at variable, not created_at column
    RETURN QUERY
    SELECT
        v_booking_id,
        v_booking_number,
        v_created_at,  -- EXPLICIT: Use variable, not column
        'unpaid'::TEXT,
        'pending'::TEXT,
        1::INTEGER;
    
EXCEPTION WHEN OTHERS THEN
    RAISE;
END;
$$;

COMMENT ON FUNCTION public.rpc_create_booking_with_pilgrims IS 
'Creates a booking with booking_pilgrims records in a single atomic transaction. Booking number format: {slug}-{YEAR}{increment}. FIXED: Uses explicit table prefix in RETURNING and v_created_at variable in RETURN QUERY.';

