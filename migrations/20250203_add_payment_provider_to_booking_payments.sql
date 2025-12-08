-- =====================================================
-- Add payment_provider to booking_payments and update RPC function
-- =====================================================
-- Fix: payment_provider wordt niet opgeslagen in booking_payments
-- wanneer een Stripe betaling wordt verwerkt via webhook
-- 
-- Changes:
-- 1. Add payment_provider column to booking_payments table
-- 2. Update rpc_process_checkout_session_completed to:
--    - Haal payment_provider op uit bookings tabel
--    - Sla payment_provider op in booking_payments bij INSERT en UPDATE
-- =====================================================

-- Step 1: Add payment_provider column to booking_payments table
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' 
        AND table_name = 'booking_payments' 
        AND column_name = 'payment_provider'
    ) THEN
        ALTER TABLE public.booking_payments
        ADD COLUMN payment_provider TEXT;
        
        COMMENT ON COLUMN public.booking_payments.payment_provider IS 
        'Payment provider used for this payment (e.g., ideal, bancontact, creditcard, cash, link). Retrieved from bookings.payment_provider when processing Stripe webhooks.';
    END IF;
END $$;

-- Step 2: Update rpc_process_checkout_session_completed function
-- to retrieve and store payment_provider from bookings table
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
    v_payment_provider TEXT;  -- NIEUW: Variabele voor payment_provider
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
            booking_number,
            payment_provider  -- NIEUW: Haal payment_provider op
        INTO 
            v_booking_id,
            v_current_version,
            v_payment_status,
            v_current_booking_status,
            v_booking_number,
            v_payment_provider  -- NIEUW: Sla payment_provider op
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
            b.booking_number,
            b.payment_provider  -- NIEUW: Haal payment_provider op
        INTO 
            v_booking_id,
            v_payment_id,
            v_current_version,
            v_payment_status,
            v_current_booking_status,
            v_booking_number,
            v_payment_provider  -- NIEUW: Sla payment_provider op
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
    IF v_payment_status IN ('paid', 'deposit_paid') THEN
        RETURN QUERY
        SELECT
            v_booking_id,
            v_booking_number,
            v_payment_id,
            v_payment_status,  -- Return actual status (paid or deposit_paid)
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
            currency = upper(p_currency),
            payment_provider = v_payment_provider  -- NIEUW: Update payment_provider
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
            stripe_status,
            payment_provider  -- NIEUW: Include payment_provider in INSERT
        ) VALUES (
            v_booking_id,
            (p_amount_total_cents::NUMERIC / 100.0),
            upper(p_currency),
            p_payment_type,
            p_stripe_checkout_session_id,
            p_stripe_payment_intent_id,
            'paid',
            v_payment_provider  -- NIEUW: Insert payment_provider value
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
        CASE 
            WHEN p_payment_type = 'deposit' THEN 'deposit_paid'::TEXT
            ELSE 'paid'::TEXT
        END,
        'confirmed'::TEXT,
        v_current_version + 1;
    
    -- Transaction commits automatically on success
    -- On error, transaction rolls back automatically
    
EXCEPTION WHEN OTHERS THEN
    -- Re-raise exception (transaction will rollback automatically)
    RAISE;
END;
$$;

-- Update comment
COMMENT ON FUNCTION public.rpc_process_checkout_session_completed IS 
'Processes Stripe checkout.session.completed event in a single atomic transaction. Updates payment, booking statuses, and creates completion token if needed. Includes idempotency checks. FIXED: Now retrieves and stores payment_provider from bookings table into booking_payments.';

