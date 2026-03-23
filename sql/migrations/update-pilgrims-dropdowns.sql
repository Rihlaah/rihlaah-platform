-- Update pilgrims table dropdown values to match begeleiders
-- Update geslacht values from 'Man'/'Vrouw'/'Anders' to 'man'/'vrouw'
UPDATE public.pilgrims 
SET geslacht = LOWER(geslacht)
WHERE geslacht IN ('Man', 'Vrouw', 'Anders');

-- Remove 'Anders' option - set to 'man' as default
UPDATE public.pilgrims 
SET geslacht = 'man'
WHERE geslacht = 'anders';

-- Update the CHECK constraint
ALTER TABLE public.pilgrims DROP CONSTRAINT IF EXISTS pilgrims_geslacht_check;
ALTER TABLE public.pilgrims ADD CONSTRAINT pilgrims_geslacht_check CHECK (geslacht IN ('man', 'vrouw'));
