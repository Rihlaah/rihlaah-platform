-- =====================================================
-- Add 'refunded' status to payment_status CHECK constraint
-- =====================================================
-- This migration adds 'refunded' as a valid payment_status value
-- for bookings that have been cancelled with a refund

-- =====================================================
-- 1. DROP EXISTING CONSTRAINT (if exists)
-- =====================================================

DO $$
BEGIN
    -- Drop the existing payment_status check constraint if it exists
    IF EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'bookings_payment_status_check'
    ) THEN
        ALTER TABLE public.bookings
        DROP CONSTRAINT bookings_payment_status_check;
    END IF;
END $$;

-- =====================================================
-- 2. ADD NEW CONSTRAINT WITH 'refunded'
-- =====================================================

ALTER TABLE public.bookings
ADD CONSTRAINT bookings_payment_status_check
CHECK (payment_status IN ('unpaid', 'awaiting_payment', 'paid', 'deposit_paid', 'failed', 'refunded'));

-- =====================================================
-- 3. UPDATE STATE MACHINE FUNCTION (if needed)
-- =====================================================

-- Update the validation function to allow 'refunded' status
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
    
    -- Validate payment_status values (now includes 'refunded')
    IF new_payment_status NOT IN ('unpaid', 'awaiting_payment', 'paid', 'deposit_paid', 'failed', 'refunded') THEN
        RAISE EXCEPTION 'INVALID_STATUS_TRANSITION: Invalid payment_status value: %', new_payment_status;
    END IF;
    
    -- Rule: cancelled bookings can have 'refunded' payment_status
    IF new_booking_status = 'cancelled' AND new_payment_status = 'refunded' THEN
        RETURN; -- Valid transition
    END IF;
    
    -- Rule: Any status can transition to 'refunded' when booking is cancelled
    IF new_booking_status = 'cancelled' AND new_payment_status = 'refunded' THEN
        RETURN; -- Valid transition
    END IF;
    
    -- Keep all existing validation rules from the original function
    -- (The rest of the function remains the same, we just added 'refunded' to the allowed values)
    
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
    
    -- Rule 2: pending → confirmed (allows paid, deposit_paid, or unpaid for cash bookings)
    IF old_booking_status = 'pending' AND new_booking_status = 'confirmed' THEN
        IF new_payment_status NOT IN ('paid', 'deposit_paid', 'unpaid') THEN
            RAISE EXCEPTION 'INVALID_STATUS_TRANSITION: Cannot confirm booking with invalid payment_status (payment_status: %)', new_payment_status;
        END IF;
        RETURN; -- Valid transition
    END IF;
    
    -- Rule 3: pending → cancelled (any payment status allowed)
    IF old_booking_status = 'pending' AND new_booking_status = 'cancelled' THEN
        RETURN; -- Valid transition (payment status can be anything, including 'refunded')
    END IF;
    
    -- Rule 4: confirmed → cancelled (any payment status allowed, refund handled separately)
    IF old_booking_status = 'confirmed' AND new_booking_status = 'cancelled' THEN
        RETURN; -- Valid transition (can be 'refunded' if refund occurred)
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
    -- confirmed allows paid, deposit_paid, or unpaid (for cash bookings where payment happens later)
    IF new_booking_status = 'confirmed' AND new_payment_status NOT IN ('paid', 'deposit_paid', 'unpaid') THEN
        RAISE EXCEPTION 'INVALID_STATUS_TRANSITION: booking_status "confirmed" requires payment_status "paid", "deposit_paid", or "unpaid", got: %', new_payment_status;
    END IF;
    
    -- pending allows unpaid, awaiting_payment, or failed
    IF new_booking_status = 'pending' AND new_payment_status NOT IN ('unpaid', 'awaiting_payment', 'failed') THEN
        RAISE EXCEPTION 'INVALID_STATUS_TRANSITION: booking_status "pending" requires payment_status "unpaid", "awaiting_payment", or "failed", got: %', new_payment_status;
    END IF;
    
    -- If we get here, the transition is valid (conservative approach)
    -- Additional transitions can be added as needed
END;
$$;

-- =====================================================
-- 4. UPDATE CONSISTENCY CONSTRAINT (if exists)
-- =====================================================

DO $$
BEGIN
    -- Update the consistency constraint to allow 'refunded' for cancelled bookings
    IF EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'bookings_booking_payment_status_consistency'
    ) THEN
        ALTER TABLE public.bookings
        DROP CONSTRAINT bookings_booking_payment_status_consistency;
        
        ALTER TABLE public.bookings
        ADD CONSTRAINT bookings_booking_payment_status_consistency
        CHECK (
            -- pending allows unpaid, awaiting_payment, or failed
            (booking_status = 'pending' AND payment_status IN ('unpaid', 'awaiting_payment', 'failed'))
            OR
            -- confirmed allows paid, deposit_paid, or unpaid (for cash bookings where payment happens later)
            (booking_status = 'confirmed' AND payment_status IN ('paid', 'deposit_paid', 'unpaid'))
            OR
            -- cancelled allows any payment status, including 'refunded'
            (booking_status = 'cancelled')
        );
    END IF;
END $$;

-- =====================================================
-- 5. COMMENTS
-- =====================================================

COMMENT ON CONSTRAINT bookings_payment_status_check ON public.bookings IS 
'Valid payment_status values: unpaid, awaiting_payment, paid, deposit_paid, failed, refunded';

