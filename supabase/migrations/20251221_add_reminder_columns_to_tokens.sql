-- =====================================================
-- Add reminder tracking columns to booking_completion_tokens
-- =====================================================
-- This migration adds boolean columns to track which reminder emails
-- have been sent for each completion token.
-- =====================================================

-- Add reminder tracking columns
ALTER TABLE public.booking_completion_tokens
ADD COLUMN IF NOT EXISTS reminder_7d_sent BOOLEAN DEFAULT FALSE NOT NULL,
ADD COLUMN IF NOT EXISTS reminder_14d_sent BOOLEAN DEFAULT FALSE NOT NULL,
ADD COLUMN IF NOT EXISTS reminder_48h_sent BOOLEAN DEFAULT FALSE NOT NULL,
ADD COLUMN IF NOT EXISTS reminder_24h_sent BOOLEAN DEFAULT FALSE NOT NULL;

-- Add comments
COMMENT ON COLUMN public.booking_completion_tokens.reminder_7d_sent IS 
'True if 7-day reminder email has been sent for this token.';

COMMENT ON COLUMN public.booking_completion_tokens.reminder_14d_sent IS 
'True if 14-day reminder email has been sent for this token.';

COMMENT ON COLUMN public.booking_completion_tokens.reminder_48h_sent IS 
'True if 48-hour reminder email has been sent for this token.';

COMMENT ON COLUMN public.booking_completion_tokens.reminder_24h_sent IS 
'True if 24-hour reminder email has been sent for this token.';

-- Create index for efficient querying of unsent reminders
CREATE INDEX IF NOT EXISTS idx_booking_completion_tokens_reminders 
ON public.booking_completion_tokens(expires_at, created_at, used_at) 
WHERE used_at IS NULL;

