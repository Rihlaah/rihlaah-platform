-- ============================================
-- Check and fix geslacht constraint in pilgrims table
-- ============================================

-- First, let's see what the current constraint is
SELECT 
    conname as constraint_name,
    pg_get_constraintdef(oid) as constraint_definition
FROM pg_constraint
WHERE conrelid = 'public.pilgrims'::regclass
  AND conname = 'pilgrims_geslacht_check';

-- Drop the old constraint
ALTER TABLE public.pilgrims 
DROP CONSTRAINT IF EXISTS pilgrims_geslacht_check;

-- Add new constraint that accepts: 'man', 'vrouw', 'Man', 'Vrouw', or NULL
ALTER TABLE public.pilgrims
ADD CONSTRAINT pilgrims_geslacht_check 
CHECK (geslacht IS NULL OR geslacht IN ('man', 'vrouw', 'Man', 'Vrouw'));

-- Verify the new constraint
SELECT 
    conname as constraint_name,
    pg_get_constraintdef(oid) as constraint_definition
FROM pg_constraint
WHERE conrelid = 'public.pilgrims'::regclass
  AND conname = 'pilgrims_geslacht_check';
