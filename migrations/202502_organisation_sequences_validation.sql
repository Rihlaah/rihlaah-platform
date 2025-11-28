-- =====================================================
-- Validation Script: organisation_sequences
-- =====================================================
-- Run this script to validate the organisation_sequences setup

-- 1. Check if table exists
SELECT 
    CASE 
        WHEN EXISTS (
            SELECT FROM information_schema.tables 
            WHERE table_schema = 'public' 
            AND table_name = 'organisation_sequences'
        ) 
        THEN '✅ Table exists'
        ELSE '❌ Table does not exist'
    END AS table_check;

-- 2. Check primary key constraint
SELECT 
    CASE 
        WHEN EXISTS (
            SELECT FROM pg_constraint 
            WHERE conrelid = 'public.organisation_sequences'::regclass 
            AND contype = 'p'
        ) 
        THEN '✅ Primary key exists'
        ELSE '❌ Primary key missing'
    END AS pk_check;

-- 3. Check unique constraint on organisatie_id
-- Note: PRIMARY KEY already enforces uniqueness, so we check for PRIMARY KEY on organisatie_id
SELECT 
    CASE 
        WHEN EXISTS (
            SELECT FROM pg_constraint c
            JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
            WHERE c.conrelid = 'public.organisation_sequences'::regclass 
            AND c.contype = 'p'
            AND a.attname = 'organisatie_id'
        ) 
        THEN '✅ Unique constraint exists (via PRIMARY KEY on organisatie_id)'
        ELSE '❌ Unique constraint missing'
    END AS unique_check;

-- 4. Check foreign key to organisaties
SELECT 
    CASE 
        WHEN EXISTS (
            SELECT FROM pg_constraint 
            WHERE conrelid = 'public.organisation_sequences'::regclass 
            AND contype = 'f'
            AND confrelid = 'public.organisaties'::regclass
        ) 
        THEN '✅ Foreign key exists'
        ELSE '❌ Foreign key missing'
    END AS fk_check;

-- 5. Check if all organisations have sequences
SELECT 
    COUNT(DISTINCT o.id) AS total_organisations,
    COUNT(DISTINCT os.organisatie_id) AS organisations_with_sequence,
    COUNT(DISTINCT o.id) - COUNT(DISTINCT os.organisatie_id) AS missing_sequences
FROM public.organisaties o
LEFT JOIN public.organisation_sequences os ON o.id = os.organisatie_id;

-- Expected: missing_sequences = 0

-- 6. Check for sequences with negative or invalid values
SELECT 
    organisatie_id,
    current_booking_number
FROM public.organisation_sequences
WHERE current_booking_number < 0;

-- Expected: 0 rows

-- 7. Check trigger exists
SELECT 
    CASE 
        WHEN EXISTS (
            SELECT FROM pg_trigger 
            WHERE tgname = 'trigger_create_organisation_sequence'
            AND tgrelid = 'public.organisaties'::regclass
        ) 
        THEN '✅ Trigger exists'
        ELSE '❌ Trigger missing'
    END AS trigger_check;

-- 8. Check RPC function exists
SELECT 
    CASE 
        WHEN EXISTS (
            SELECT FROM pg_proc 
            WHERE proname = 'increment_booking_number'
            AND pronamespace = 'public'::regnamespace
        ) 
        THEN '✅ RPC function exists'
        ELSE '❌ RPC function missing'
    END AS rpc_check;

-- 9. Sample sequences (first 10)
SELECT 
    os.organisatie_id,
    o.bedrijfsnaam,
    os.current_booking_number,
    os.created_at,
    os.updated_at
FROM public.organisation_sequences os
JOIN public.organisaties o ON os.organisatie_id = o.id
ORDER BY os.created_at DESC
LIMIT 10;

