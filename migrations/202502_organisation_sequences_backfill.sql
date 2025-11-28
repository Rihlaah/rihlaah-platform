-- =====================================================
-- Backfill organisation_sequences for existing organisations
-- =====================================================
-- This script creates sequence entries for all existing organisations
-- that don't have a sequence entry yet

-- Insert sequence entries for all existing organisations
INSERT INTO public.organisation_sequences (organisatie_id, current_booking_number)
SELECT 
    id AS organisatie_id,
    0 AS current_booking_number
FROM public.organisaties
WHERE id NOT IN (
    SELECT organisatie_id 
    FROM public.organisation_sequences
)
ON CONFLICT (organisatie_id) DO NOTHING;

-- Verify backfill
SELECT 
    COUNT(*) as total_organisations,
    COUNT(os.organisatie_id) as organisations_with_sequence,
    COUNT(*) - COUNT(os.organisatie_id) as missing_sequences
FROM public.organisaties o
LEFT JOIN public.organisation_sequences os ON o.id = os.organisatie_id;

-- Expected result: missing_sequences should be 0

