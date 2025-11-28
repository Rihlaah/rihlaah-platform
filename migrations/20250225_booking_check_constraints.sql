-- =====================================================
-- Booking Module - CHECK Constraints
-- =====================================================
-- Adds database-level constraints for data integrity
-- Prevents invalid data from being stored

-- =====================================================
-- 0. Add missing deposit_amount column to bookings table
-- =====================================================
-- The deposit_amount column is used in rpc_create_booking_with_pilgrims
-- but was not included in the original table creation
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' 
        AND table_name = 'bookings' 
        AND column_name = 'deposit_amount'
    ) THEN
        ALTER TABLE public.bookings
        ADD COLUMN deposit_amount NUMERIC;
    END IF;
END $$;

-- =====================================================
-- 1. bookings table constraints
-- =====================================================

-- pilgrims_count must be positive
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'bookings_pilgrims_count_positive'
    ) THEN
        ALTER TABLE public.bookings
        ADD CONSTRAINT bookings_pilgrims_count_positive
        CHECK (pilgrims_count > 0);
    END IF;
END $$;

-- Amounts must be non-negative
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'bookings_total_amount_non_negative'
    ) THEN
        ALTER TABLE public.bookings
        ADD CONSTRAINT bookings_total_amount_non_negative
        CHECK (total_amount >= 0);
    END IF;
    
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'bookings_rooms_amount_non_negative'
    ) THEN
        ALTER TABLE public.bookings
        ADD CONSTRAINT bookings_rooms_amount_non_negative
        CHECK (rooms_amount >= 0);
    END IF;
    
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'bookings_extras_amount_non_negative'
    ) THEN
        ALTER TABLE public.bookings
        ADD CONSTRAINT bookings_extras_amount_non_negative
        CHECK (extras_amount >= 0);
    END IF;
END $$;

-- deposit_amount must be non-negative if not null
-- Only add constraint if deposit_amount column exists
DO $$
BEGIN
    -- Check if column exists
    IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' 
        AND table_name = 'bookings' 
        AND column_name = 'deposit_amount'
    ) THEN
        -- Check if constraint already exists
        IF NOT EXISTS (
            SELECT 1 FROM pg_constraint 
            WHERE conname = 'bookings_deposit_amount_non_negative'
        ) THEN
            ALTER TABLE public.bookings
            ADD CONSTRAINT bookings_deposit_amount_non_negative
            CHECK (deposit_amount IS NULL OR deposit_amount >= 0);
        END IF;
    END IF;
END $$;

-- total_amount must equal rooms_amount + extras_amount
-- NOTE: This is a simple calculation without subqueries, so it's safe for CHECK constraint
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'bookings_total_amount_matches_sum'
    ) THEN
        ALTER TABLE public.bookings
        ADD CONSTRAINT bookings_total_amount_matches_sum
        CHECK (total_amount = rooms_amount + COALESCE(extras_amount, 0));
    END IF;
END $$;

-- pilgrims_count must match sum of room_selection quantities
-- NOTE: This validation is done in rpc_create_booking_with_pilgrims
-- PostgreSQL does not allow subqueries in CHECK constraints, so we cannot enforce this at the database level
-- The RPC function validates this before inserting the booking
-- DO $$
-- BEGIN
--     IF NOT EXISTS (
--         SELECT 1 FROM pg_constraint 
--         WHERE conname = 'bookings_pilgrims_count_matches_room_selection'
--     ) THEN
--         ALTER TABLE public.bookings
--         ADD CONSTRAINT bookings_pilgrims_count_matches_room_selection
--         CHECK (
--             pilgrims_count = (
--                 SELECT COALESCE(SUM((value->>'quantity')::INTEGER), 0)
--                 FROM jsonb_array_elements(room_selection)
--             )
--         );
--     END IF;
-- END $$;

-- Status consistency (booking_status and payment_status)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'bookings_booking_payment_status_consistency'
    ) THEN
        ALTER TABLE public.bookings
        ADD CONSTRAINT bookings_booking_payment_status_consistency
        CHECK (
            -- pending allows unpaid, awaiting_payment, or failed
            (booking_status = 'pending' AND payment_status IN ('unpaid', 'awaiting_payment', 'failed'))
            OR
            -- confirmed requires paid or deposit_paid
            (booking_status = 'confirmed' AND payment_status IN ('paid', 'deposit_paid'))
            OR
            -- cancelled allows any payment status (refund handled separately)
            (booking_status = 'cancelled')
        );
    END IF;
END $$;

-- =====================================================
-- 2. booking_pilgrims table constraints
-- =====================================================

-- first_name and last_name must not be empty
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'booking_pilgrims_first_name_not_empty'
    ) THEN
        ALTER TABLE public.booking_pilgrims
        ADD CONSTRAINT booking_pilgrims_first_name_not_empty
        CHECK (first_name IS NOT NULL AND length(trim(first_name)) > 0);
    END IF;
    
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'booking_pilgrims_last_name_not_empty'
    ) THEN
        ALTER TABLE public.booking_pilgrims
        ADD CONSTRAINT booking_pilgrims_last_name_not_empty
        CHECK (last_name IS NOT NULL AND length(trim(last_name)) > 0);
    END IF;
END $$;

-- gender must be valid if not null
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'booking_pilgrims_gender_valid'
    ) THEN
        ALTER TABLE public.booking_pilgrims
        ADD CONSTRAINT booking_pilgrims_gender_valid
        CHECK (gender IS NULL OR gender IN ('man', 'vrouw'));
    END IF;
END $$;

-- =====================================================
-- 3. booking_payments table constraints
-- =====================================================

-- amount must be positive
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'booking_payments_amount_positive'
    ) THEN
        ALTER TABLE public.booking_payments
        ADD CONSTRAINT booking_payments_amount_positive
        CHECK (amount > 0);
    END IF;
END $$;

-- currency must be valid (EUR for now)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'booking_payments_currency_valid'
    ) THEN
        ALTER TABLE public.booking_payments
        ADD CONSTRAINT booking_payments_currency_valid
        CHECK (currency IN ('EUR', 'USD', 'GBP'));
    END IF;
END $$;

-- application_fee_amount must be non-negative if not null
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'booking_payments_application_fee_non_negative'
    ) THEN
        ALTER TABLE public.booking_payments
        ADD CONSTRAINT booking_payments_application_fee_non_negative
        CHECK (application_fee_amount IS NULL OR application_fee_amount >= 0);
    END IF;
END $$;

-- =====================================================
-- 4. room_type_counts table constraints
-- =====================================================

-- count must be non-negative
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'room_type_counts_count_non_negative'
    ) THEN
        ALTER TABLE public.room_type_counts
        ADD CONSTRAINT room_type_counts_count_non_negative
        CHECK (count >= 0);
    END IF;
END $$;

-- price_per_person must be non-negative if not null
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'room_type_counts_price_per_person_non_negative'
    ) THEN
        ALTER TABLE public.room_type_counts
        ADD CONSTRAINT room_type_counts_price_per_person_non_negative
        CHECK (price_per_person IS NULL OR price_per_person >= 0);
    END IF;
END $$;

-- =====================================================
-- 5. booking_completion_tokens table constraints
-- =====================================================

-- expires_at must be after created_at
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'booking_completion_tokens_expires_at_after_created_at'
    ) THEN
        ALTER TABLE public.booking_completion_tokens
        ADD CONSTRAINT booking_completion_tokens_expires_at_after_created_at
        CHECK (expires_at > created_at);
    END IF;
END $$;

-- used_at must be after created_at if not null
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'booking_completion_tokens_used_at_after_created_at'
    ) THEN
        ALTER TABLE public.booking_completion_tokens
        ADD CONSTRAINT booking_completion_tokens_used_at_after_created_at
        CHECK (used_at IS NULL OR used_at >= created_at);
    END IF;
END $$;

-- =====================================================
-- 6. Comments
-- =====================================================

COMMENT ON CONSTRAINT bookings_pilgrims_count_positive ON public.bookings IS 
'Ensures pilgrims_count is always positive';

COMMENT ON CONSTRAINT bookings_total_amount_matches_sum ON public.bookings IS 
'Ensures total_amount equals rooms_amount + extras_amount';

-- NOTE: bookings_pilgrims_count_matches_room_selection constraint was removed
-- because PostgreSQL does not allow subqueries in CHECK constraints.
-- This validation is done in rpc_create_booking_with_pilgrims instead.
-- COMMENT ON CONSTRAINT bookings_pilgrims_count_matches_room_selection ON public.bookings IS 
-- 'Ensures pilgrims_count matches sum of room_selection quantities';

COMMENT ON CONSTRAINT bookings_booking_payment_status_consistency ON public.bookings IS 
'Ensures booking_status and payment_status are consistent';

