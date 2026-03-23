-- =====================================================
-- EXPORT: Database Functions & Triggers voor Booking Module
-- =====================================================
-- Datum: 2025-02-25
-- Beschrijving: Complete export van alle database functions en triggers
--               die zijn gemaakt voor de booking functionaliteit
-- =====================================================
-- 
-- INHOUD:
-- 1. Slug Generation Functions & Triggers
-- 2. Booking Number Generation Functions & Triggers
-- 3. Booking Status State Machine Function
-- 4. Booking Completion Token Functions
-- 5. Booking RPC Functions (Core Business Logic)
-- 6. Updated_at Triggers
-- =====================================================

-- =====================================================
-- 1. SLUG GENERATION FUNCTIONS & TRIGGERS
-- =====================================================
-- Automatische generatie van URL-vriendelijke slugs voor organisaties en trips

-- Function: generate_slug
-- Generates URL-friendly slug from input text
CREATE OR REPLACE FUNCTION public.generate_slug(input_text TEXT)
RETURNS TEXT AS $$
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
$$ LANGUAGE plpgsql IMMUTABLE;

COMMENT ON FUNCTION public.generate_slug(TEXT) IS 'Generates URL-friendly slug from input text';

-- Trigger Function: set_organisatie_slug
-- Auto-generates slug for organisaties from bedrijfsnaam
CREATE OR REPLACE FUNCTION public.set_organisatie_slug()
RETURNS TRIGGER AS $$
BEGIN
  -- Generate slug if it's NULL or empty
  IF NEW.slug IS NULL OR NEW.slug = '' THEN
    NEW.slug := public.generate_slug(NEW.bedrijfsnaam);
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION public.set_organisatie_slug() IS 'Trigger function to auto-generate slug for organisaties from bedrijfsnaam';

-- Trigger: trigger_set_organisatie_slug
DROP TRIGGER IF EXISTS trigger_set_organisatie_slug ON public.organisaties;
CREATE TRIGGER trigger_set_organisatie_slug
  BEFORE INSERT OR UPDATE OF bedrijfsnaam ON public.organisaties
  FOR EACH ROW
  EXECUTE FUNCTION public.set_organisatie_slug();

-- Trigger Function: set_trip_slug
-- Auto-generates slug for trips from reisnaam
CREATE OR REPLACE FUNCTION public.set_trip_slug()
RETURNS TRIGGER AS $$
BEGIN
  -- Generate slug if it's NULL or empty
  IF NEW.slug IS NULL OR NEW.slug = '' THEN
    NEW.slug := public.generate_slug(NEW.reisnaam);
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION public.set_trip_slug() IS 'Trigger function to auto-generate slug for trips from reisnaam';

-- Trigger: trigger_set_trip_slug
DROP TRIGGER IF EXISTS trigger_set_trip_slug ON public.trips;
CREATE TRIGGER trigger_set_trip_slug
  BEFORE INSERT OR UPDATE OF reisnaam ON public.trips
  FOR EACH ROW
  EXECUTE FUNCTION public.set_trip_slug();

-- =====================================================
-- 2. BOOKING NUMBER GENERATION FUNCTIONS & TRIGGERS
-- =====================================================
-- Atomische generatie van unieke boekingsnummers per organisatie

-- Function: increment_booking_number
-- Atomically increments booking number counter for an organisation
CREATE OR REPLACE FUNCTION public.increment_booking_number(
    p_organisatie_id UUID
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_current_value INTEGER;
    v_new_value INTEGER;
BEGIN
    -- Check if sequence exists
    SELECT current_booking_number INTO v_current_value
    FROM public.organisation_sequences
    WHERE organisatie_id = p_organisatie_id
    FOR UPDATE; -- Lock row for update (prevents concurrent access)

    -- If sequence doesn't exist, raise error
    IF v_current_value IS NULL THEN
        RAISE EXCEPTION 'Organisation sequence not found for organisation_id: %', p_organisatie_id;
    END IF;

    -- Increment counter
    v_new_value := v_current_value + 1;

    -- Update sequence
    UPDATE public.organisation_sequences
    SET current_booking_number = v_new_value
    WHERE organisatie_id = p_organisatie_id;

    -- Return new value
    RETURN v_new_value;
END;
$$;

COMMENT ON FUNCTION public.increment_booking_number(UUID) IS 
'Atomically increments booking number counter for an organisation and returns the new value. Uses SELECT FOR UPDATE to ensure thread-safety.';

-- Trigger Function: create_organisation_sequence
-- Auto-creates sequence entry when organisation is created
CREATE OR REPLACE FUNCTION public.create_organisation_sequence()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.organisation_sequences (organisatie_id, current_booking_number)
    VALUES (NEW.id, 0)
    ON CONFLICT (organisatie_id) DO NOTHING;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger: trigger_create_organisation_sequence
DROP TRIGGER IF EXISTS trigger_create_organisation_sequence ON public.organisaties;
CREATE TRIGGER trigger_create_organisation_sequence
    AFTER INSERT ON public.organisaties
    FOR EACH ROW
    EXECUTE FUNCTION public.create_organisation_sequence();

-- Trigger Function: update_organisation_sequences_updated_at
-- Updates updated_at timestamp for organisation_sequences
CREATE OR REPLACE FUNCTION public.update_organisation_sequences_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger: trigger_update_organisation_sequences_updated_at
DROP TRIGGER IF EXISTS trigger_update_organisation_sequences_updated_at ON public.organisation_sequences;
CREATE TRIGGER trigger_update_organisation_sequences_updated_at
    BEFORE UPDATE ON public.organisation_sequences
    FOR EACH ROW
    EXECUTE FUNCTION public.update_organisation_sequences_updated_at();

-- =====================================================
-- 3. BOOKING STATUS STATE MACHINE FUNCTION
-- =====================================================
-- Enforces valid status transitions for booking_status and payment_status

CREATE OR REPLACE FUNCTION public.validate_booking_status_transition(
    old_booking_status TEXT,
    new_booking_status TEXT,
    old_payment_status TEXT,
    new_payment_status TEXT
) RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
    -- Validate booking_status values
    IF new_booking_status NOT IN ('pending', 'confirmed', 'cancelled') THEN
        RAISE EXCEPTION 'INVALID_STATUS_TRANSITION: Invalid booking_status value: %', new_booking_status;
    END IF;
    
    -- Validate payment_status values
    IF new_payment_status NOT IN ('unpaid', 'awaiting_payment', 'paid', 'deposit_paid', 'failed') THEN
        RAISE EXCEPTION 'INVALID_STATUS_TRANSITION: Invalid payment_status value: %', new_payment_status;
    END IF;
    
    -- Rule 1: Initial state (from NULL)
    IF old_booking_status IS NULL THEN
        IF new_booking_status != 'pending' THEN
            RAISE EXCEPTION 'INVALID_STATUS_TRANSITION: Initial booking_status must be "pending", got: %', new_booking_status;
        END IF;
        IF new_payment_status != 'unpaid' THEN
            RAISE EXCEPTION 'INVALID_STATUS_TRANSITION: Initial payment_status must be "unpaid", got: %', new_payment_status;
        END IF;
        RETURN; -- Valid initial state
    END IF;
    
    -- Rule 2: pending → confirmed (requires payment)
    IF old_booking_status = 'pending' AND new_booking_status = 'confirmed' THEN
        IF new_payment_status NOT IN ('paid', 'deposit_paid') THEN
            RAISE EXCEPTION 'INVALID_STATUS_TRANSITION: Cannot confirm booking without payment (payment_status: %)', new_payment_status;
        END IF;
        RETURN; -- Valid transition
    END IF;
    
    -- Rule 3: pending → cancelled (any payment status allowed)
    IF old_booking_status = 'pending' AND new_booking_status = 'cancelled' THEN
        RETURN; -- Valid transition (payment status can be anything)
    END IF;
    
    -- Rule 4: confirmed → cancelled (any payment status allowed, refund handled separately)
    IF old_booking_status = 'confirmed' AND new_booking_status = 'cancelled' THEN
        RETURN; -- Valid transition
    END IF;
    
    -- Rule 5: cancelled → anything (NOT ALLOWED)
    IF old_booking_status = 'cancelled' THEN
        RAISE EXCEPTION 'INVALID_STATUS_TRANSITION: Cannot change status from "cancelled" to "%"', new_booking_status;
    END IF;
    
    -- Rule 6: confirmed → pending (NOT ALLOWED)
    IF old_booking_status = 'confirmed' AND new_booking_status = 'pending' THEN
        RAISE EXCEPTION 'INVALID_STATUS_TRANSITION: Cannot change booking_status from "confirmed" to "pending"';
    END IF;
    
    -- Rule 7: Payment status transitions
    -- unpaid → awaiting_payment (via checkout)
    IF old_payment_status = 'unpaid' AND new_payment_status = 'awaiting_payment' THEN
        IF new_booking_status != 'pending' THEN
            RAISE EXCEPTION 'INVALID_STATUS_TRANSITION: Payment status "awaiting_payment" requires booking_status "pending"';
        END IF;
        RETURN; -- Valid transition
    END IF;
    
    -- awaiting_payment → paid (via webhook)
    IF old_payment_status = 'awaiting_payment' AND new_payment_status = 'paid' THEN
        IF new_booking_status != 'confirmed' THEN
            RAISE EXCEPTION 'INVALID_STATUS_TRANSITION: Payment status "paid" requires booking_status "confirmed"';
        END IF;
        RETURN; -- Valid transition
    END IF;
    
    -- awaiting_payment → deposit_paid (via webhook)
    IF old_payment_status = 'awaiting_payment' AND new_payment_status = 'deposit_paid' THEN
        IF new_booking_status != 'confirmed' THEN
            RAISE EXCEPTION 'INVALID_STATUS_TRANSITION: Payment status "deposit_paid" requires booking_status "confirmed"';
        END IF;
        RETURN; -- Valid transition
    END IF;
    
    -- awaiting_payment → failed (via webhook)
    IF old_payment_status = 'awaiting_payment' AND new_payment_status = 'failed' THEN
        IF new_booking_status != 'pending' THEN
            RAISE EXCEPTION 'INVALID_STATUS_TRANSITION: Payment status "failed" requires booking_status "pending"';
        END IF;
        RETURN; -- Valid transition
    END IF;
    
    -- unpaid → paid (direct payment, skip awaiting_payment)
    IF old_payment_status = 'unpaid' AND new_payment_status IN ('paid', 'deposit_paid') THEN
        IF new_booking_status != 'confirmed' THEN
            RAISE EXCEPTION 'INVALID_STATUS_TRANSITION: Payment status "%" requires booking_status "confirmed"', new_payment_status;
        END IF;
        RETURN; -- Valid transition
    END IF;
    
    -- Rule 8: Status consistency checks
    -- confirmed requires paid or deposit_paid
    IF new_booking_status = 'confirmed' AND new_payment_status NOT IN ('paid', 'deposit_paid') THEN
        RAISE EXCEPTION 'INVALID_STATUS_TRANSITION: booking_status "confirmed" requires payment_status "paid" or "deposit_paid", got: %', new_payment_status;
    END IF;
    
    -- pending allows unpaid, awaiting_payment, or failed
    IF new_booking_status = 'pending' AND new_payment_status NOT IN ('unpaid', 'awaiting_payment', 'failed') THEN
        RAISE EXCEPTION 'INVALID_STATUS_TRANSITION: booking_status "pending" requires payment_status "unpaid", "awaiting_payment", or "failed", got: %', new_payment_status;
    END IF;
    
    -- If we get here, the transition is valid (conservative approach)
    -- Additional transitions can be added as needed
END;
$$;

COMMENT ON FUNCTION public.validate_booking_status_transition IS 
'Validates booking status transitions to prevent invalid state combinations. Enforces state machine rules for booking_status and payment_status.';

-- =====================================================
-- 4. BOOKING COMPLETION TOKEN FUNCTIONS
-- =====================================================
-- Cryptographically secure token generation and consumption

-- Function: rpc_generate_booking_completion_token
-- Generates a cryptographically secure token for booking completion
CREATE OR REPLACE FUNCTION public.rpc_generate_booking_completion_token(
    p_booking_id UUID
)
RETURNS TABLE (
    id UUID,
    booking_id UUID,
    token TEXT,
    expires_at TIMESTAMPTZ,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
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

    -- Check if booking exists
    PERFORM 1 FROM public.bookings WHERE id = p_booking_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'BOOKING_NOT_FOUND: %', p_booking_id;
    END IF;

    -- Retry loop to handle token collisions
    LOOP
        v_try_count := v_try_count + 1;
        
        IF v_try_count > v_max_tries THEN
            RAISE EXCEPTION 'TOKEN_GENERATION_FAILED: Unable to generate unique token after % attempts', v_max_tries;
        END IF;

        -- Generate cryptographically secure token (48 hex characters = 24 bytes)
        v_token := encode(gen_random_bytes(24), 'hex');

        BEGIN
            -- Insert token with 14 days expiry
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

            -- Return the inserted row
            RETURN QUERY
            SELECT 
                v_row.id,
                v_row.booking_id,
                v_row.token,
                v_row.expires_at,
                v_row.used_at,
                v_row.created_at,
                v_row.updated_at;

            -- Success, exit loop
            EXIT;

        EXCEPTION WHEN unique_violation THEN
            -- Token collision, try again
            CONTINUE;
        END;
    END LOOP;
END;
$$;

COMMENT ON FUNCTION public.rpc_generate_booking_completion_token IS 
'Generates a cryptographically secure token for booking completion and stores it atomically. Uses retry logic to handle token collisions.';

-- Function: rpc_consume_booking_completion_token
-- Validates and consumes a booking completion token atomically
CREATE OR REPLACE FUNCTION public.rpc_consume_booking_completion_token(
    p_token TEXT
)
RETURNS TABLE (
    id UUID,
    booking_id UUID,
    token TEXT,
    expires_at TIMESTAMPTZ,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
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

COMMENT ON FUNCTION public.rpc_consume_booking_completion_token IS 
'Validates and consumes a booking completion token atomically with row-level locking. Prevents race conditions and duplicate token usage.';

-- =====================================================
-- 5. BOOKING RPC FUNCTIONS (CORE BUSINESS LOGIC)
-- =====================================================
-- Atomische transacties voor booking operaties

-- Function: rpc_create_booking_with_pilgrims
-- Creates a booking with booking_pilgrims records in a single transaction
-- Includes room availability locking and count decrement to prevent overbooking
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
    v_deposit_amount := NULLIF(p_calculated_amounts->>'deposit_amount', 'null')::NUMERIC;
    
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

COMMENT ON FUNCTION public.rpc_create_booking_with_pilgrims IS 
'Creates a booking with booking_pilgrims records in a single atomic transaction. Includes room availability locking and count decrement to prevent overbooking. Ensures no partial state if any step fails.';

-- Function: rpc_initiate_booking_checkout
-- Initiates booking checkout by creating payment record and updating booking status
DROP FUNCTION IF EXISTS public.rpc_initiate_booking_checkout(uuid,integer,jsonb,jsonb);

CREATE OR REPLACE FUNCTION public.rpc_initiate_booking_checkout(
    p_booking_id UUID,
    p_expected_version INTEGER,
    p_payment_data JSONB
)
RETURNS TABLE (
    booking_id UUID,
    booking_number TEXT,
    payment_id UUID,
    payment_status TEXT,
    version INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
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
    
    -- Validate status transition
    PERFORM public.validate_booking_status_transition(
        v_booking_status,      -- old_booking_status
        v_booking_status,      -- new_booking_status (unchanged)
        v_payment_status,      -- old_payment_status
        'awaiting_payment'     -- new_payment_status
    );
    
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
    
    -- Step 3: Update booking payment status and version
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

COMMENT ON FUNCTION public.rpc_initiate_booking_checkout IS 
'Initiates booking checkout in a single atomic transaction. Creates payment record and updates booking status with optimistic locking.';

-- Function: rpc_process_checkout_session_completed
-- Processes Stripe checkout.session.completed event in a single transaction
DROP FUNCTION IF EXISTS public.rpc_process_checkout_session_completed(text,text,bigint,text,text,uuid,integer);

CREATE OR REPLACE FUNCTION public.rpc_process_checkout_session_completed(
    p_stripe_checkout_session_id TEXT,
    p_stripe_payment_intent_id TEXT,
    p_amount_total_cents BIGINT,
    p_currency TEXT,
    p_payment_type TEXT,
    p_booking_id UUID DEFAULT NULL,
    p_expected_version INTEGER DEFAULT NULL
)
RETURNS TABLE (
    booking_id UUID,
    booking_number TEXT,
    payment_id UUID,
    payment_status TEXT,
    booking_status TEXT,
    version INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_booking_id UUID;
    v_current_version INTEGER;
    v_payment_status TEXT;
    v_current_booking_status TEXT;
    v_payment_id UUID;
    v_booking_number TEXT;
    v_token_exists BOOLEAN;
    v_generated_token_id UUID;
    v_generated_token TEXT;
BEGIN
    -- Start transaction (implicit in function)

    -- Step 1: Find booking via payment record or direct booking_id
    IF p_booking_id IS NOT NULL THEN
        -- Direct booking_id provided (from metadata)
        SELECT
            id,
            version,
            payment_status,
            booking_status,
            booking_number
        INTO
            v_booking_id,
            v_current_version,
            v_payment_status,
            v_current_booking_status,
            v_booking_number
        FROM public.bookings
        WHERE id = p_booking_id
        FOR UPDATE; -- Lock booking row

        -- Try to find existing payment
        SELECT id INTO v_payment_id
        FROM public.booking_payments
        WHERE booking_id = p_booking_id
        AND stripe_checkout_session_id = p_stripe_checkout_session_id
        FOR UPDATE;
    ELSE
        -- Find via payment record (preferred method)
        SELECT
            bp.booking_id,
            bp.id,
            b.version,
            b.payment_status,
            b.booking_status,
            b.booking_number
        INTO
            v_booking_id,
            v_payment_id,
            v_current_version,
            v_payment_status,
            v_current_booking_status,
            v_booking_number
        FROM public.booking_payments bp
        INNER JOIN public.bookings b ON b.id = bp.booking_id
        WHERE bp.stripe_checkout_session_id = p_stripe_checkout_session_id
        FOR UPDATE OF b; -- Lock booking row
    END IF;

    -- If booking still not found, error
    IF v_booking_id IS NULL THEN
        RAISE EXCEPTION 'Booking not found for checkout session: %', p_stripe_checkout_session_id;
    END IF;

    -- Step 2: Idempotency check - if already paid, return existing state
    IF v_payment_status = 'paid' THEN
        RETURN QUERY
        SELECT
            v_booking_id,
            v_booking_number,
            v_payment_id,
            'paid'::TEXT,
            'confirmed'::TEXT,
            v_current_version;
        RETURN; -- Already processed, exit early
    END IF;

    -- Step 3: Validate version if provided (optimistic locking)
    IF p_expected_version IS NOT NULL AND v_current_version != p_expected_version THEN
        RAISE EXCEPTION 'Version mismatch: expected %, got %', p_expected_version, v_current_version;
    END IF;

    -- Validate status transition
    PERFORM public.validate_booking_status_transition(
        v_current_booking_status, -- old_booking_status
        'confirmed',              -- new_booking_status
        v_payment_status,         -- old_payment_status
        CASE 
            WHEN p_payment_type = 'deposit' THEN 'deposit_paid'
            ELSE 'paid'
        END                       -- new_payment_status
    );

    -- Step 4: Update or create payment record
    IF v_payment_id IS NOT NULL THEN
        -- Update existing payment record
        UPDATE public.booking_payments
        SET
            stripe_payment_intent_id = p_stripe_payment_intent_id,
            stripe_status = 'paid',
            amount = (p_amount_total_cents::NUMERIC / 100.0),
            currency = upper(p_currency)
        WHERE id = v_payment_id;
    ELSE
        -- Create new payment record (shouldn't happen, but handle gracefully)
        INSERT INTO public.booking_payments (
            booking_id,
            amount,
            currency,
            payment_type,
            stripe_checkout_session_id,
            stripe_payment_intent_id,
            stripe_status
        ) VALUES (
            v_booking_id,
            (p_amount_total_cents::NUMERIC / 100.0),
            upper(p_currency),
            p_payment_type,
            p_stripe_checkout_session_id,
            p_stripe_payment_intent_id,
            'paid'
        ) RETURNING id INTO v_payment_id;
    END IF;

    -- Step 5: Update booking statuses
    UPDATE public.bookings
    SET
        payment_status = CASE 
            WHEN p_payment_type = 'deposit' THEN 'deposit_paid'
            ELSE 'paid'
        END,
        booking_status = 'confirmed',
        version = version + 1,
        updated_at = now()
    WHERE id = v_booking_id;

    -- Step 6: Check if completion token exists and is unused, create if not
    SELECT EXISTS(
        SELECT 1
        FROM public.booking_completion_tokens
        WHERE booking_id = v_booking_id
        AND used_at IS NULL
    ) INTO v_token_exists;

    IF NOT v_token_exists THEN
        -- Generate token using the new RPC function
        SELECT id, token INTO v_generated_token_id, v_generated_token
        FROM public.rpc_generate_booking_completion_token(v_booking_id);
    END IF;

    -- Return result
    RETURN QUERY
    SELECT
        v_booking_id,
        v_booking_number,
        v_payment_id,
        'paid'::TEXT,
        'confirmed'::TEXT,
        v_current_version + 1;

EXCEPTION WHEN OTHERS THEN
    RAISE;
END;
$$;

COMMENT ON FUNCTION public.rpc_process_checkout_session_completed IS 
'Processes Stripe checkout.session.completed event in a single atomic transaction. Updates payment, booking statuses, and creates completion token if needed. Includes idempotency checks.';

-- Function: rpc_process_payment_failed
-- Processes Stripe payment_intent.payment_failed event in a single transaction
DROP FUNCTION IF EXISTS public.rpc_process_payment_failed(text,integer);

CREATE OR REPLACE FUNCTION public.rpc_process_payment_failed(
    p_stripe_payment_intent_id TEXT,
    p_expected_version INTEGER DEFAULT NULL
)
RETURNS TABLE (
    booking_id UUID,
    payment_id UUID,
    payment_status TEXT,
    version INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_booking_id UUID;
    v_payment_id UUID;
    v_current_version INTEGER;
    v_current_payment_status TEXT;
    v_current_booking_status TEXT;
BEGIN
    -- Start transaction (implicit in function)
    
    -- Step 1: Find the booking_payment record and lock booking
    SELECT
        bp.id,
        bp.booking_id,
        bp.stripe_status,
        b.version,
        b.booking_status
    INTO v_payment_id, v_booking_id, v_current_payment_status, v_current_version, v_current_booking_status
    FROM public.booking_payments bp
    INNER JOIN public.bookings b ON b.id = bp.booking_id
    WHERE bp.stripe_payment_intent_id = p_stripe_payment_intent_id
    FOR UPDATE OF b; -- Lock booking row

    IF v_payment_id IS NULL THEN
        RAISE EXCEPTION 'Payment record not found for payment intent: %', p_stripe_payment_intent_id;
    END IF;

    -- If payment is already marked as failed, skip
    IF v_current_payment_status = 'failed' THEN
        RAISE WARNING 'Payment intent % already marked as failed, skipping.', p_stripe_payment_intent_id;
        -- Return current state
        RETURN QUERY
        SELECT
            v_booking_id,
            v_payment_id,
            'failed'::TEXT,
            v_current_version; -- Return current version as no update happened
        RETURN; -- Exit function
    END IF;

    -- Validate version if provided
    IF p_expected_version IS NOT NULL AND v_current_version != p_expected_version THEN
        RAISE EXCEPTION 'Version mismatch for booking %: expected %, got %', v_booking_id, p_expected_version, v_current_version;
    END IF;

    -- Validate status transition
    PERFORM public.validate_booking_status_transition(
        v_current_booking_status, -- old_booking_status
        v_current_booking_status, -- new_booking_status (unchanged)
        v_current_payment_status, -- old_payment_status
        'failed'                   -- new_payment_status
    );

    -- Step 2: Update booking_payments record
    UPDATE public.booking_payments
    SET
        stripe_status = 'failed'
    WHERE id = v_payment_id;

    -- Step 3: Update booking status
    UPDATE public.bookings
    SET
        payment_status = 'failed',
        version = v_current_version + 1,
        updated_at = now()
    WHERE id = v_booking_id;

    -- Return result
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

COMMENT ON FUNCTION public.rpc_process_payment_failed IS 
'Processes Stripe payment_intent.payment_failed event in a single atomic transaction. Updates payment and booking statuses with optimistic locking.';

-- Function: rpc_complete_booking_with_pilgrims
-- Completes booking by processing all pilgrims in a single transaction
DROP FUNCTION IF EXISTS public.rpc_complete_booking_with_pilgrims(text,jsonb,integer);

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
    v_booking_number TEXT;
    v_current_version INTEGER;
    v_organisation_id UUID;
    v_pilgrim JSONB;
    v_pilgrim_id UUID;
    v_booking_pilgrim_id UUID;
    v_booking_pilgrim_type TEXT;
    v_booking_pilgrim_preferred_roomtype TEXT;
    v_main_pilgrim_id UUID;
    v_email TEXT;
    v_pilgrims_processed INTEGER := 0;
    v_token_row RECORD; -- To store result from rpc_consume_booking_completion_token
    v_trip_id UUID;
    v_main_booker_email TEXT;
    v_booking_number_for_trip TEXT;
BEGIN
    -- Start transaction (implicit in function)

    -- Step 1: Consume and validate the completion token using RPC
    SELECT *
    INTO v_token_row
    FROM public.rpc_consume_booking_completion_token(p_token);

    v_booking_id := v_token_row.booking_id;

    -- Step 2: Lock the booking row and get current details
    SELECT booking_number, organisation_id, version, trip_id
    INTO v_booking_number, v_organisation_id, v_current_version, v_trip_id
    FROM public.bookings
    WHERE id = v_booking_id
    FOR UPDATE; -- Lock booking row

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Booking not found for token %', p_token;
    END IF;

    -- Validate version (optimistic locking)
    IF p_expected_version IS NOT NULL AND v_current_version != p_expected_version THEN
        RAISE EXCEPTION 'Version mismatch for booking %: expected %, got %', v_booking_id, p_expected_version, v_current_version;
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

        -- Also ensure the total number of pilgrims in the booking matches the sum of initial room selection quantities
        IF v_provided_pilgrims_count + (v_expected_pilgrims_count - v_open_booking_pilgrims_count) != v_expected_pilgrims_count THEN
            RAISE EXCEPTION 'BOOKING_PILGRIM_COUNT_MISMATCH: Total pilgrims count inconsistency detected.';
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
            'Nederlands', -- Default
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
            voorkeursmethode_contact = EXCLUDED.voorkeursmethode_contact,
            updated_at = now()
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
            gender = v_pilgrim->>'gender',
            email = v_email,
            phone = NULLIF(v_pilgrim->>'phone', 'null')::TEXT,
            updated_at = now()
        WHERE id = v_booking_pilgrim_id AND booking_id = v_booking_id;

        -- Insert into trip_pilgrims
        INSERT INTO public.trip_pilgrims (
            trip_id,
            pilgrim_id,
            booking_number,
            co_bookers_together,
            room_type_booked,
            geslacht,
            is_main_booker,
            group_id -- NULL by default, assigned later
        ) VALUES (
            v_trip_id,
            v_pilgrim_id,
            v_booking_number_for_trip,
            TRUE, -- Always true for online bookings
            CASE
                WHEN v_booking_pilgrim_preferred_roomtype IN ('1-persoons', '2-persoons', '3-persoons', '4-persoons')
                THEN v_booking_pilgrim_preferred_roomtype
                ELSE NULL
            END,
            v_pilgrim->>'gender', -- Normalized gender
            (v_booking_pilgrim_type = 'main'),
            NULL
        )
        ON CONFLICT (trip_id, pilgrim_id) DO NOTHING; -- Prevent duplicate trip_pilgrims if already exists

        v_pilgrims_processed := v_pilgrims_processed + 1;
    END LOOP;

    -- Step 4: Update bookings.main_pilgrim_id
    IF v_main_pilgrim_id IS NOT NULL THEN
        UPDATE public.bookings
        SET
            main_pilgrim_id = v_main_pilgrim_id,
            version = v_current_version + 1,
            updated_at = now()
        WHERE id = v_booking_id;
    END IF;

    -- Return result
    RETURN QUERY
    SELECT
        v_booking_id,
        v_booking_number,
        v_current_version + 1,
        v_pilgrims_processed;

EXCEPTION WHEN OTHERS THEN
    RAISE;
END;
$$;

COMMENT ON FUNCTION public.rpc_complete_booking_with_pilgrims IS 
'Completes booking by processing all pilgrims in a single atomic transaction. Creates/updates pilgrims, links to booking_pilgrims and trip_pilgrims, updates booking. Includes token validation and optimistic locking.';

-- =====================================================
-- EINDE EXPORT
-- =====================================================
-- Totaal aantal functions: 12
-- Totaal aantal triggers: 5
-- 
-- Functions:
--   1. generate_slug
--   2. set_organisatie_slug (trigger function)
--   3. set_trip_slug (trigger function)
--   4. increment_booking_number
--   5. create_organisation_sequence (trigger function)
--   6. update_organisation_sequences_updated_at (trigger function)
--   7. validate_booking_status_transition
--   8. rpc_generate_booking_completion_token
--   9. rpc_consume_booking_completion_token
--  10. rpc_create_booking_with_pilgrims
--  11. rpc_initiate_booking_checkout
--  12. rpc_process_checkout_session_completed
--  13. rpc_process_payment_failed
--  14. rpc_complete_booking_with_pilgrims
--
-- Triggers:
--   1. trigger_set_organisatie_slug
--   2. trigger_set_trip_slug
--   3. trigger_create_organisation_sequence
--   4. trigger_update_organisation_sequences_updated_at
-- =====================================================

