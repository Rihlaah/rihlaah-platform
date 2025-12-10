-- Migration: Add helper function to check and update booking payment status
-- This function checks if a booking is fully paid and updates the payment_status accordingly
-- Used after manual payments (cash) and Stripe webhook payments

-- Drop function if exists
DROP FUNCTION IF EXISTS public.rpc_check_and_update_booking_payment_status(UUID) CASCADE;

-- Create function
CREATE OR REPLACE FUNCTION public.rpc_check_and_update_booking_payment_status(
    p_booking_id UUID
)
RETURNS TABLE (
    booking_id UUID,
    total_amount NUMERIC,
    total_paid NUMERIC,
    old_payment_status TEXT,
    new_payment_status TEXT,
    updated BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_booking_total NUMERIC;
    v_total_paid NUMERIC;
    v_current_payment_status TEXT;
    v_new_payment_status TEXT;
    v_updated BOOLEAN := FALSE;
BEGIN
    -- Get booking total amount and current payment status
    SELECT 
        total_amount,
        payment_status
    INTO 
        v_booking_total,
        v_current_payment_status
    FROM public.bookings
    WHERE id = p_booking_id;
    
    -- If booking not found, return error
    IF v_booking_total IS NULL THEN
        RAISE EXCEPTION 'Booking % not found', p_booking_id;
    END IF;
    
    -- Calculate total paid amount from all successful payments
    -- Include both 'paid' and 'succeeded' stripe_status, and exclude refunds
    -- Cash payments have stripe_status = 'paid', Stripe payments have 'paid' or 'succeeded'
    SELECT COALESCE(SUM(bp.amount), 0)
    INTO v_total_paid
    FROM public.booking_payments bp
    WHERE bp.booking_id = p_booking_id
    AND (
        bp.stripe_status = 'paid' 
        OR bp.stripe_status = 'succeeded'
    )
    AND bp.payment_type != 'refund'  -- Exclude refunds
    AND bp.amount > 0;  -- Only count positive amounts
    
    -- Determine new payment status based on total paid
    IF v_total_paid >= v_booking_total THEN
        v_new_payment_status := 'paid';
    ELSIF v_total_paid > 0 THEN
        v_new_payment_status := 'deposit_paid';
    ELSE
        v_new_payment_status := 'unpaid';
    END IF;
    
    -- Only update if status has changed
    IF v_current_payment_status != v_new_payment_status THEN
        -- Validate status transition
        PERFORM public.validate_booking_status_transition(
            (SELECT booking_status FROM public.bookings WHERE id = p_booking_id),  -- old_booking_status
            (SELECT booking_status FROM public.bookings WHERE id = p_booking_id),  -- new_booking_status (no change)
            v_current_payment_status,  -- old_payment_status
            v_new_payment_status       -- new_payment_status
        );
        
        -- Update booking payment status
        UPDATE public.bookings
        SET 
            payment_status = v_new_payment_status,
            updated_at = now()
        WHERE id = p_booking_id;
        
        v_updated := TRUE;
    END IF;
    
    -- Return result
    RETURN QUERY
    SELECT
        p_booking_id,
        v_booking_total,
        v_total_paid,
        v_current_payment_status,
        v_new_payment_status,
        v_updated;
END;
$$;

COMMENT ON FUNCTION public.rpc_check_and_update_booking_payment_status IS 
'Checks if a booking is fully paid by summing all successful payments and updates the payment_status accordingly. Returns booking_id, total_amount, total_paid, old_payment_status, new_payment_status, and whether an update occurred.';

