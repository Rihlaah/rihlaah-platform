-- =====================================================
-- Add payment_reminder_sent column to bookings table
-- =====================================================
-- This migration adds a boolean column to track whether
-- a payment reminder email has been sent for a booking.
-- =====================================================

-- Add payment_reminder_sent column
ALTER TABLE public.bookings
ADD COLUMN IF NOT EXISTS payment_reminder_sent BOOLEAN DEFAULT FALSE NOT NULL;

-- Add comment
COMMENT ON COLUMN public.bookings.payment_reminder_sent IS 
'True if payment reminder email has been sent for this booking (14 days before trip start date).';

-- Create index for efficient querying
CREATE INDEX IF NOT EXISTS idx_bookings_payment_reminder_sent 
ON public.bookings(payment_reminder_sent, booking_status, payment_status) 
WHERE payment_reminder_sent = FALSE AND booking_status = 'confirmed';

