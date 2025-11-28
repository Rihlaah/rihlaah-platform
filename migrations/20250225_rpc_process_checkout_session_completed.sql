-- =====================================================
-- RPC Function: rpc_process_checkout_session_completed
-- =====================================================
-- Processes Stripe checkout.session.completed event in a single transaction.
-- Updates payment record, booking statuses, and creates completion token if needed.
-- Uses optimistic locking and idempotency checks.
--
-- Parameters:
--   p_stripe_checkout_session_id: Stripe checkout session ID
--   p_stripe_payment_intent_id: Stripe payment intent ID
--   p_amount_total_cents: Total amount in cents
--   p_currency: Currency code
--   p_payment_type: Payment type ('full' or 'deposit')
--   p_expected_version: Expected version number for optimistic locking (optional, NULL to skip check)
--
-- Returns:
--   booking_id, booking_number, payment_id, payment_status, booking_status, version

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
    
    -- Step 5: Validate status transition before update
    PERFORM public.validate_booking_status_transition(
        v_current_booking_status, -- old_booking_status
        'confirmed',              -- new_booking_status
        v_payment_status,         -- old_payment_status
        CASE 
            WHEN p_payment_type = 'deposit' THEN 'deposit_paid'
            ELSE 'paid'
        END                       -- new_payment_status
    );
    
    -- Step 6: Update booking statuses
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
    
    -- Step 7: Check if completion token exists, create if not (fallback)
    -- Note: Token should normally be created during checkout via rpc_generate_booking_completion_token
    -- This is a fallback in case token wasn't created during checkout
    SELECT EXISTS(
        SELECT 1 
        FROM public.booking_completion_tokens
        WHERE booking_id = v_booking_id 
        AND used_at IS NULL
    ) INTO v_token_exists;
    
    IF NOT v_token_exists THEN
        -- Use the proper token generation RPC function for fallback token creation
        -- This ensures consistent, cryptographically secure token generation
        PERFORM public.rpc_generate_booking_completion_token(v_booking_id);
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
    
    -- Transaction commits automatically on success
    -- On error, transaction rolls back automatically
    
EXCEPTION WHEN OTHERS THEN
    -- Re-raise exception (transaction will rollback automatically)
    RAISE;
END;
$$;

-- Add comment
COMMENT ON FUNCTION public.rpc_process_checkout_session_completed IS 
'Processes Stripe checkout.session.completed event in a single atomic transaction. Updates payment, booking statuses, and creates completion token if needed. Includes idempotency checks.';

