-- =====================================================
-- FIX: rpc_process_checkout_session_completed
-- =====================================================
-- Fixes "ambiguous column" errors by renaming output columns to out_*
-- Also includes payment_provider handling from previous fixes
--
-- Parameters:
--   p_stripe_checkout_session_id: Stripe checkout session ID
--   p_stripe_payment_intent_id: Stripe payment intent ID
--   p_amount_total_cents: Total amount in cents
--   p_currency: Currency code
--   p_payment_type: Payment type ('full', 'deposit', or 'remainder')
--   p_booking_id: Booking ID from metadata (optional, for direct lookup)
--   p_expected_version: Expected version number for optimistic locking (optional)
--
-- Returns:
--   out_booking_id, out_booking_number, out_payment_id, out_payment_status, out_booking_status, out_version

-- Drop existing function first (required when changing return type)
DROP FUNCTION IF EXISTS public.rpc_process_checkout_session_completed(
    TEXT,
    TEXT,
    BIGINT,
    TEXT,
    TEXT,
    UUID,
    INTEGER
) CASCADE;

-- Create function with new return type
CREATE FUNCTION public.rpc_process_checkout_session_completed(
    p_stripe_checkout_session_id TEXT,
    p_stripe_payment_intent_id TEXT,
    p_amount_total_cents BIGINT,
    p_currency TEXT,
    p_payment_type TEXT,
    p_booking_id UUID DEFAULT NULL,
    p_expected_version INTEGER DEFAULT NULL
)
RETURNS TABLE (
    out_booking_id UUID,
    out_booking_number TEXT,
    out_payment_id UUID,
    out_payment_status TEXT,
    out_booking_status TEXT,
    out_version INTEGER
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
    v_payment_provider TEXT;
    v_total_paid NUMERIC;
    v_booking_total NUMERIC;
    v_new_status TEXT;
BEGIN
    -- =====================================================
    -- STAP 1: ZOEK LOGICA (met payment_provider)
    -- =====================================================
    IF p_booking_id IS NOT NULL THEN
        -- Direct booking_id provided (from metadata)
        SELECT 
            b.id,
            b.version,
            b.payment_status,
            b.booking_status,
            b.booking_number,
            b.payment_provider
        INTO 
            v_booking_id,
            v_current_version,
            v_payment_status,
            v_current_booking_status,
            v_booking_number,
            v_payment_provider
        FROM public.bookings b
        WHERE b.id = p_booking_id
        FOR UPDATE; -- Lock booking row
        
        -- Try to find existing payment
        SELECT bp.id INTO v_payment_id
        FROM public.booking_payments bp
        WHERE bp.booking_id = p_booking_id
        AND bp.stripe_checkout_session_id = p_stripe_checkout_session_id
        FOR UPDATE;
    ELSE
        -- Find via payment record (preferred method)
        SELECT 
            bp.booking_id,
            bp.id,
            b.version,
            b.payment_status,
            b.booking_status,
            b.booking_number,
            b.payment_provider
        INTO 
            v_booking_id,
            v_payment_id,
            v_current_version,
            v_payment_status,
            v_current_booking_status,
            v_booking_number,
            v_payment_provider
        FROM public.booking_payments bp
        INNER JOIN public.bookings b ON b.id = bp.booking_id
        WHERE bp.stripe_checkout_session_id = p_stripe_checkout_session_id
        FOR UPDATE OF b; -- Lock booking row
    END IF;
    
    -- If booking still not found, error
    IF v_booking_id IS NULL THEN
        RAISE EXCEPTION 'Booking not found for checkout session: %', p_stripe_checkout_session_id;
    END IF;
    
    -- =====================================================
    -- STAP 2: IDEMPOTENCY CHECK
    -- =====================================================
    IF v_payment_status IN ('paid', 'deposit_paid') THEN
        -- Check if payment record is already marked as paid
        PERFORM 1 
        FROM public.booking_payments bp 
        WHERE bp.id = v_payment_id 
        AND bp.stripe_status = 'paid';
        
        IF FOUND THEN
            -- Already processed, return existing state
            RETURN QUERY
            SELECT
                v_booking_id AS out_booking_id,
                v_booking_number AS out_booking_number,
                v_payment_id AS out_payment_id,
                v_payment_status AS out_payment_status,
                'confirmed'::TEXT AS out_booking_status,
                v_current_version AS out_version;
            RETURN; -- Already processed, exit early
        END IF;
    END IF;
    
    -- =====================================================
    -- STAP 3: VALIDATE VERSION (optimistic locking)
    -- =====================================================
    IF p_expected_version IS NOT NULL AND v_current_version != p_expected_version THEN
        RAISE EXCEPTION 'Version mismatch: expected %, got %', p_expected_version, v_current_version;
    END IF;
    
    -- =====================================================
    -- STAP 4: UPDATE OR CREATE PAYMENT RECORD
    -- =====================================================
    IF v_payment_id IS NOT NULL THEN
        -- Update existing payment record
        UPDATE public.booking_payments
        SET 
            stripe_payment_intent_id = p_stripe_payment_intent_id,
            stripe_status = 'paid',
            amount = (p_amount_total_cents::NUMERIC / 100.0),
            currency = upper(p_currency),
            payment_provider = COALESCE(payment_provider, v_payment_provider)
        WHERE id = v_payment_id;
    ELSE
        -- Create new payment record
        INSERT INTO public.booking_payments (
            booking_id,
            amount,
            currency,
            payment_type,
            stripe_checkout_session_id,
            stripe_payment_intent_id,
            stripe_status,
            payment_provider
        ) VALUES (
            v_booking_id,
            (p_amount_total_cents::NUMERIC / 100.0),
            upper(p_currency),
            p_payment_type,
            p_stripe_checkout_session_id,
            p_stripe_payment_intent_id,
            'paid',
            v_payment_provider
        ) RETURNING id INTO v_payment_id;
    END IF;
    
    -- =====================================================
    -- STAP 5: VALIDATE STATUS TRANSITION
    -- =====================================================
    PERFORM public.validate_booking_status_transition(
        v_current_booking_status, -- old_booking_status
        'confirmed',              -- new_booking_status
        v_payment_status,         -- old_payment_status
        CASE 
            WHEN p_payment_type = 'deposit' THEN 'deposit_paid'
            ELSE 'paid'
        END                       -- new_payment_status
    );
    
    -- =====================================================
    -- STAP 6: CALCULATE TOTAL PAID AND UPDATE BOOKING
    -- =====================================================
    -- Calculate total paid amount (including cash and Stripe payments)
    SELECT total_amount INTO v_booking_total 
    FROM public.bookings 
    WHERE id = v_booking_id;
    
    -- Calculate total paid from all successful payments (cash and Stripe)
    -- Cash payments have stripe_status = 'paid', Stripe payments have 'paid' or 'succeeded'
    SELECT COALESCE(SUM(bp.amount), 0) INTO v_total_paid 
    FROM public.booking_payments bp 
    WHERE bp.booking_id = v_booking_id 
    AND (
        bp.stripe_status = 'paid' 
        OR bp.stripe_status = 'succeeded'
    )
    AND bp.payment_type != 'refund'  -- Exclude refunds
    AND bp.amount > 0;  -- Only count positive amounts
    
    -- Determine new payment status based on total paid
    IF v_total_paid >= v_booking_total THEN 
        v_new_status := 'paid';
    ELSIF v_total_paid > 0 THEN 
        v_new_status := 'deposit_paid';
    ELSE 
        v_new_status := 'unpaid';
    END IF;
    
    -- Update booking statuses
    UPDATE public.bookings
    SET 
        payment_status = v_new_status,
        booking_status = 'confirmed',
        version = v_current_version + 1,
        updated_at = now()
    WHERE id = v_booking_id;
    
    -- =====================================================
    -- STAP 7: CREATE COMPLETION TOKEN (if needed)
    -- =====================================================
    SELECT EXISTS(
        SELECT 1 
        FROM public.booking_completion_tokens
        WHERE booking_id = v_booking_id 
        AND used_at IS NULL
    ) INTO v_token_exists;
    
    IF NOT v_token_exists THEN
        PERFORM public.rpc_generate_booking_completion_token(v_booking_id);
    END IF;
    
    -- =====================================================
    -- STAP 8: RETURN RESULT (met mapping naar out_*)
    -- =====================================================
    RETURN QUERY
    SELECT
        v_booking_id AS out_booking_id,
        v_booking_number AS out_booking_number,
        v_payment_id AS out_payment_id,
        CASE 
            WHEN p_payment_type = 'deposit' THEN 'deposit_paid'::TEXT
            ELSE 'paid'::TEXT
        END AS out_payment_status,
        'confirmed'::TEXT AS out_booking_status,
        v_current_version + 1 AS out_version;
    
EXCEPTION WHEN OTHERS THEN
    -- Re-raise exception (transaction will rollback automatically)
    RAISE;
END;
$$;

-- Add comment
COMMENT ON FUNCTION public.rpc_process_checkout_session_completed IS 
'Processes Stripe checkout.session.completed event in a single atomic transaction. Updates payment, booking statuses, and creates completion token if needed. Includes idempotency checks. Returns columns prefixed with out_ to avoid ambiguous column errors.';


