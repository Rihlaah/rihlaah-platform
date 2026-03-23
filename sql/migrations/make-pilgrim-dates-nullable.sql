-- ============================================
-- Make visum_vervaldatum nullable in pilgrims table
-- ============================================
-- Visa expiry date should be optional as not all pilgrims
-- may have applied for a visa yet during import
-- 
-- Note: geboortedatum and paspoort_vervaldatum remain required (NOT NULL)

-- Make visum_vervaldatum nullable (if it has NOT NULL constraint)
ALTER TABLE public.pilgrims 
ALTER COLUMN visum_vervaldatum DROP NOT NULL;

-- Verify the changes
SELECT 
    column_name,
    data_type,
    is_nullable,
    CASE 
        WHEN is_nullable = 'YES' THEN '✅ Optional'
        ELSE '❌ Required'
    END as status
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'pilgrims'
  AND column_name IN ('geboortedatum', 'paspoort_vervaldatum', 'visum_vervaldatum')
ORDER BY column_name;
