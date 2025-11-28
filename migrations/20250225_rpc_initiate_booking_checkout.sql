-- =====================================================
-- RPC Function: rpc_initiate_booking_checkout
-- =====================================================
-- Initiates booking checkout by creating payment record, completion token,
-- and updating booking status in a single transaction.
-- Uses optimistic locking to prevent race conditions.
--
-- Parameters:
--   p_booking_id: Booking UUID
--   p_expected_version: Expected version number for optimistic locking
--   p_payment_data: JSONB with payment information
--   p_token_data: JSONB with token information
--
-- Returns:
--   booking_id, booking_number, payment_id, payment_status, version

CREATE OR REPLACE FUNCTION public.rpc_initiate_booking_checkout(
    p_booking_id UUID,
    p_expected_version INTEGER,
    p_payment_data JSONB,
    p_token_data JSONB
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

-- Add comment
COMMENT ON FUNCTION public.rpc_initiate_booking_checkout IS 
'Initiates booking checkout in a single atomic transaction. Creates payment record, completion token, and updates booking status with optimistic locking.';

