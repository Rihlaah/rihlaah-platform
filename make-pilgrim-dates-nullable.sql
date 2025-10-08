-- ============================================
-- Make date fields nullable in pilgrims table
-- ============================================
-- Some pilgrims may not have all dates available during import
-- This allows importing pilgrims with incomplete date information

-- Make paspoort_vervaldatum nullable
ALTER TABLE public.pilgrims 
ALTER COLUMN paspoort_vervaldatum DROP NOT NULL;

-- Make visum_vervaldatum nullable (if it has NOT NULL constraint)
ALTER TABLE public.pilgrims 
ALTER COLUMN visum_vervaldatum DROP NOT NULL;

-- Make geboortedatum nullable (if it has NOT NULL constraint)
ALTER TABLE public.pilgrims 
ALTER COLUMN geboortedatum DROP NOT NULL;

-- Verify the changes
SELECT 
    column_name,
    data_type,
    is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'pilgrims'
  AND column_name IN ('geboortedatum', 'paspoort_vervaldatum', 'visum_vervaldatum')
ORDER BY column_name;
