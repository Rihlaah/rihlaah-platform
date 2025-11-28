-- =====================================================
-- RPC Function: rpc_process_payment_failed
-- =====================================================
-- Processes Stripe payment_intent.payment_failed event in a single transaction.
-- Updates payment record and booking payment status.
--
-- Parameters:
--   p_stripe_payment_intent_id: Stripe payment intent ID
--   p_expected_version: Expected version number for optimistic locking (optional)
--
-- Returns:
--   booking_id, payment_id, payment_status, version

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
    v_current_booking_status TEXT;
    v_current_payment_status TEXT;
BEGIN
    -- Start transaction (implicit in function)
    
    -- Step 1: Find payment record and lock booking
    SELECT 
        bp.booking_id,
        bp.id,
        b.version,
        b.booking_status,
        b.payment_status
    INTO 
        v_booking_id,
        v_payment_id,
        v_current_version,
        v_current_booking_status,
        v_current_payment_status
    FROM public.booking_payments bp
    INNER JOIN public.bookings b ON b.id = bp.booking_id
    WHERE bp.stripe_payment_intent_id = p_stripe_payment_intent_id
    FOR UPDATE OF b; -- Lock booking row
    
    IF v_booking_id IS NULL THEN
        RAISE EXCEPTION 'Payment record not found for payment intent: %', p_stripe_payment_intent_id;
    END IF;
    
    -- Step 2: Validate version if provided (optimistic locking)
    IF p_expected_version IS NOT NULL AND v_current_version != p_expected_version THEN
        RAISE EXCEPTION 'Version mismatch: expected %, got %', p_expected_version, v_current_version;
    END IF;
    
    -- Step 3: Update payment status
    UPDATE public.booking_payments
    SET stripe_status = 'failed'
    WHERE id = v_payment_id;
    
    -- Step 4: Validate status transition before update
    PERFORM public.validate_booking_status_transition(
        v_current_booking_status, -- old_booking_status
        v_current_booking_status, -- new_booking_status (unchanged)
        v_current_payment_status, -- old_payment_status
        'failed'                   -- new_payment_status
    );
    
    -- Step 5: Update booking payment status
    UPDATE public.bookings
    SET 
        payment_status = 'failed',
        version = version + 1,
        updated_at = now()
    WHERE id = v_booking_id;
    
    -- Return result
    RETURN QUERY
    SELECT
        v_booking_id,
        v_payment_id,
        'failed'::TEXT,
        v_current_version + 1;
    
    -- Transaction commits automatically on success
    -- On error, transaction rolls back automatically
    
EXCEPTION WHEN OTHERS THEN
    -- Re-raise exception (transaction will rollback automatically)
    RAISE;
END;
$$;

-- Add comment
COMMENT ON FUNCTION public.rpc_process_payment_failed IS 
'Processes Stripe payment_intent.payment_failed event in a single atomic transaction. Updates payment and booking statuses with optimistic locking.';

