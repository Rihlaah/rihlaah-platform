-- =====================================================
-- Add payment_provider column to bookings table
-- =====================================================
-- Adds a column to store the payment provider (iDEAL, Bancontact, Creditcard, Cash, etc.)
-- This is separate from payment_method which stores the payment regulation (full/deposit)
-- =====================================================

-- Step 1: Add payment_provider column to bookings table
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' 
        AND table_name = 'bookings' 
        AND column_name = 'payment_provider'
    ) THEN
        ALTER TABLE public.bookings
        ADD COLUMN payment_provider TEXT;
        
        COMMENT ON COLUMN public.bookings.payment_provider IS 
        'Payment provider used for this booking (e.g., ideal, bancontact, creditcard, cash). Separate from payment_method which indicates payment regulation (full/deposit).';
    END IF;
END $$;

