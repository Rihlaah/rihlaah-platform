-- =====================================================
-- Add version column to bookings table for optimistic locking
-- =====================================================
-- This migration adds a version column to the bookings table
-- to support optimistic locking and prevent race conditions
-- in concurrent booking status updates.

ALTER TABLE public.bookings
ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;

-- Create index for version-based queries (optimistic locking)
CREATE INDEX IF NOT EXISTS idx_bookings_id_version 
ON public.bookings(id, version);

-- Add comment
COMMENT ON COLUMN public.bookings.version IS 
'Version number for optimistic locking. Incremented on each update to detect concurrent modifications.';

