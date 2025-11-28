-- =====================================================
-- Booking Status State Machine
-- =====================================================
-- Enforces valid status transitions for booking_status and payment_status
-- Prevents invalid state combinations and transitions

-- =====================================================
-- 1. State Machine Validation Function
-- =====================================================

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

-- Add comment
COMMENT ON FUNCTION public.validate_booking_status_transition IS 
'Validates booking status transitions to prevent invalid state combinations. Enforces state machine rules for booking_status and payment_status.';

-- =====================================================
-- 2. CHECK Constraints for Status Values
-- =====================================================

-- Add CHECK constraints if they don't exist
DO $$
BEGIN
    -- Check if constraint already exists
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'bookings_booking_status_check'
    ) THEN
        ALTER TABLE public.bookings
        ADD CONSTRAINT bookings_booking_status_check
        CHECK (booking_status IN ('pending', 'confirmed', 'cancelled'));
    END IF;
    
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'bookings_payment_status_check'
    ) THEN
        ALTER TABLE public.bookings
        ADD CONSTRAINT bookings_payment_status_check
        CHECK (payment_status IN ('unpaid', 'awaiting_payment', 'paid', 'deposit_paid', 'failed'));
    END IF;
    
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'bookings_payment_method_check'
    ) THEN
        ALTER TABLE public.bookings
        ADD CONSTRAINT bookings_payment_method_check
        CHECK (payment_method IN ('full', 'deposit'));
    END IF;
END $$;

