-- =====================================================
-- Add payment_link column to booking_payments table
-- =====================================================
-- Stores the payment link URL for online payments created by organizers
-- This allows organizers to retrieve the link later if needed
-- =====================================================

-- Step 1: Add payment_link column to booking_payments table
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' 
        AND table_name = 'booking_payments' 
        AND column_name = 'payment_link'
    ) THEN
        ALTER TABLE public.booking_payments
        ADD COLUMN payment_link TEXT;
        
        COMMENT ON COLUMN public.booking_payments.payment_link IS 
        'Payment link URL for online payments created by organizers. Format: {base_url}/pay/{payment_id}';
    END IF;
END $$;

-- Step 2: Create or replace rpc_create_organizer_payment function
-- This function creates a payment record for a booking
DROP FUNCTION IF EXISTS public.rpc_create_organizer_payment(
    UUID,
    NUMERIC,
    TEXT,
    TEXT,
    TEXT,
    TEXT
) CASCADE;

CREATE OR REPLACE FUNCTION public.rpc_create_organizer_payment(
    p_booking_id UUID,
    p_amount NUMERIC,
    p_payment_type TEXT,
    p_payment_provider TEXT,
    p_stripe_status TEXT,
    p_description TEXT DEFAULT NULL,
    p_payment_link TEXT DEFAULT NULL
)
RETURNS TABLE (
    payment_id UUID,
    status TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_payment_id UUID;
BEGIN
    -- Insert payment record
    INSERT INTO public.booking_payments (
        booking_id,
        amount,
        currency,
        payment_type,
        payment_provider,
        stripe_status,
        description,
        payment_link
    ) VALUES (
        p_booking_id,
        p_amount,
        'EUR',
        p_payment_type,
        p_payment_provider,
        p_stripe_status,
        p_description,
        p_payment_link
    ) RETURNING id INTO v_payment_id;

    -- Return payment ID and status
    RETURN QUERY
    SELECT
        v_payment_id AS payment_id,
        p_stripe_status AS status;
END;
$$;

COMMENT ON FUNCTION public.rpc_create_organizer_payment IS 
'Creates a payment record for a booking. Used by organizers to manually register cash payments or create online payment links.';

