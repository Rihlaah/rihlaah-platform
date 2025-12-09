-- Add attachments support to booking_notes table
-- This migration adds a JSONB column to store multiple attachment URLs

-- Step 1: Add attachments column (JSONB array)
ALTER TABLE public.booking_notes
ADD COLUMN IF NOT EXISTS attachments JSONB DEFAULT '[]'::jsonb;

-- Step 2: Add comment for documentation
COMMENT ON COLUMN public.booking_notes.attachments IS 'Array of attachment URLs stored as JSONB. Format: ["url1", "url2", ...]';

-- Step 3: Create index for better query performance (optional, but recommended)
CREATE INDEX IF NOT EXISTS idx_booking_notes_attachments 
    ON public.booking_notes USING GIN (attachments);

-- Step 4: Ensure updated_at trigger exists (if not already present)
-- This is typically handled by a general trigger, but we check here
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_trigger 
        WHERE tgname = 'update_booking_notes_updated_at'
    ) THEN
        CREATE TRIGGER update_booking_notes_updated_at
            BEFORE UPDATE ON public.booking_notes
            FOR EACH ROW
            EXECUTE FUNCTION update_updated_at_column();
    END IF;
END $$;

