-- Update guides table: change mobiliteitsbehoeften to rolstoel boolean
-- This makes the guides table consistent with the pilgrims table

-- First, add the new rolstoel column
ALTER TABLE public.guides ADD COLUMN IF NOT EXISTS rolstoel BOOLEAN DEFAULT FALSE;

-- Update existing records: if mobiliteitsbehoeften contains 'rolstoel' or similar, set rolstoel to true
UPDATE public.guides 
SET rolstoel = TRUE 
WHERE mobiliteitsbehoeften ILIKE '%rolstoel%' 
   OR mobiliteitsbehoeften ILIKE '%wheelchair%'
   OR mobiliteitsbehoeften ILIKE '%mobility%';

-- Drop the old mobiliteitsbehoeften column
ALTER TABLE public.guides DROP COLUMN IF EXISTS mobiliteitsbehoeften;

-- Add comment to document the change
COMMENT ON COLUMN public.guides.rolstoel IS 'Boolean indicating if guide uses a wheelchair';
