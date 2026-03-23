-- Add is_manual field to activiteiten table to distinguish between manual and system-generated activities
ALTER TABLE public.activiteiten 
ADD COLUMN IF NOT EXISTS is_manual BOOLEAN DEFAULT FALSE;

-- Add comment for documentation
COMMENT ON COLUMN public.activiteiten.is_manual IS 'Indicates whether this activity was manually created by a user (true) or system-generated (false)';

-- Update existing activities to be system-generated (since they were created by the system)
UPDATE public.activiteiten 
SET is_manual = FALSE 
WHERE is_manual IS NULL;

-- Create index for better performance when filtering by is_manual
CREATE INDEX IF NOT EXISTS idx_activiteiten_is_manual ON public.activiteiten(is_manual);
