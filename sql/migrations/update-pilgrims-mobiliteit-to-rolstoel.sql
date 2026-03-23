-- Update pilgrims table: change mobiliteitsbehoeften to rolstoel boolean
-- First, add the new rolstoel column
ALTER TABLE public.pilgrims ADD COLUMN IF NOT EXISTS rolstoel BOOLEAN DEFAULT FALSE;

-- Update existing records: if mobiliteitsbehoeften contains 'rolstoel' or similar, set rolstoel to true
UPDATE public.pilgrims 
SET rolstoel = TRUE 
WHERE mobiliteitsbehoeften ILIKE '%rolstoel%' 
   OR mobiliteitsbehoeften ILIKE '%wheelchair%'
   OR mobiliteitsbehoeften ILIKE '%mobility%';

-- Drop the old mobiliteitsbehoeften column
ALTER TABLE public.pilgrims DROP COLUMN IF EXISTS mobiliteitsbehoeften;
