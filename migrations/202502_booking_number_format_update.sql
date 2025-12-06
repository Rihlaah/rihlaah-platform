-- =====================================================
-- Migration: Update Booking Number Format
-- =====================================================
-- Changes booking number format from BOOKING-{tripCode}-{increment}
-- to {slug}-{YEAR}{increment} (e.g., umrahtravel-2025411)
--
-- Key changes:
-- 1. Add last_reset_year column to organisation_sequences
-- 2. Update increment_booking_number function to reset to 411 each year
-- 3. Update rpc_create_booking_with_pilgrims to use new format

-- =====================================================
-- Step 1: Add last_reset_year column to organisation_sequences
-- =====================================================

ALTER TABLE public.organisation_sequences
ADD COLUMN IF NOT EXISTS last_reset_year INTEGER;

-- Set existing records to 2024 (so they reset on first booking in 2025)
UPDATE public.organisation_sequences
SET last_reset_year = 2024
WHERE last_reset_year IS NULL;

-- Add comment
COMMENT ON COLUMN public.organisation_sequences.last_reset_year IS 
'Year when the booking number counter was last reset. Resets to 411 each year on January 1st.';

-- =====================================================
-- Step 2: Update increment_booking_number function
-- =====================================================

CREATE OR REPLACE FUNCTION public.increment_booking_number(p_organisatie_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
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

-- Update comment
COMMENT ON FUNCTION public.increment_booking_number(UUID) IS 
'Atomically increments booking number counter for an organisation and returns the new value. Resets to 411 each year on January 1st. Uses SELECT FOR UPDATE to ensure thread-safety.';

-- =====================================================
-- Step 3: Update rpc_create_booking_with_pilgrims function
-- =====================================================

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
    
    -- Step 5: Insert booking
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
    
    -- Step 6: Prepare booking_pilgrims records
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
    
    -- Step 7: Insert all booking_pilgrims records (bulk insert)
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

-- Update comment
COMMENT ON FUNCTION public.rpc_create_booking_with_pilgrims IS 
'Creates a booking with booking_pilgrims records in a single atomic transaction. Booking number format: {slug}-{YEAR}{increment} (e.g., umrahtravel-2025411). Ensures no partial state if any step fails.';

-- =====================================================
-- Step 4: Update rpc_create_booking_with_pilgrims (room locking version)
-- =====================================================
-- IMPORTANT: Check which version is active in your database!
--
-- There are two versions of this function:
-- 1. Basic version: Returns 6 columns (no room locking)
-- 2. Room locking version: Returns 10 columns (includes room locking + deposit_amount)
--
-- To check which version is active, run this query:
--   SELECT pg_get_function_result(oid) 
--   FROM pg_proc 
--   WHERE proname = 'rpc_create_booking_with_pilgrims';
--
-- If the return type shows 10 columns (includes rooms_amount, extras_amount, total_amount, deposit_amount),
-- then you need to run the separate migration file:
--   migrations/202502_booking_number_format_update_room_locking.sql
--
-- If the return type shows only 6 columns, then Step 3 above is sufficient.
--
-- The room locking version includes:
-- - Room availability validation and locking
-- - Automatic count decrement to prevent overbooking
-- - Additional return columns for amounts

