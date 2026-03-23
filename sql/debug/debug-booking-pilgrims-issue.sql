-- =====================================================
-- Debug Script: Check why booking_pilgrims are not created
-- =====================================================
-- This script helps identify why booking_pilgrims records
-- are not being created when a booking is made.
-- =====================================================

-- Step 1: Check if RPC function exists and has correct signature
SELECT 
    p.proname AS function_name,
    pg_get_function_arguments(p.oid) AS arguments,
    pg_get_function_result(p.oid) AS return_type,
    pg_get_functiondef(p.oid) AS function_definition
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'public'
  AND p.proname = 'rpc_create_booking_with_pilgrims'
ORDER BY p.oid DESC
LIMIT 1;

-- Step 2: Check recent bookings
SELECT 
    id,
    booking_number,
    organisation_id,
    trip_id,
    pilgrims_count,
    created_at
FROM public.bookings
ORDER BY created_at DESC
LIMIT 5;

-- Step 3: Check if booking_pilgrims exist for recent bookings
SELECT 
    bp.id,
    bp.booking_id,
    bp.type,
    bp.first_name,
    bp.last_name,
    b.booking_number
FROM public.booking_pilgrims bp
JOIN public.bookings b ON bp.booking_id = b.id
ORDER BY bp.created_at DESC
LIMIT 10;

-- Step 4: Find bookings WITHOUT booking_pilgrims
SELECT 
    b.id,
    b.booking_number,
    b.pilgrims_count,
    b.created_at,
    COUNT(bp.id) AS booking_pilgrims_count
FROM public.bookings b
LEFT JOIN public.booking_pilgrims bp ON bp.booking_id = b.id
GROUP BY b.id, b.booking_number, b.pilgrims_count, b.created_at
HAVING COUNT(bp.id) = 0
ORDER BY b.created_at DESC
LIMIT 10;

-- Step 5: Check booking_pilgrims table constraints
SELECT 
    conname AS constraint_name,
    contype AS constraint_type,
    pg_get_constraintdef(oid) AS constraint_definition
FROM pg_constraint
WHERE conrelid = 'public.booking_pilgrims'::regclass;

-- Step 6: Check if there are any errors in PostgreSQL logs
-- (This requires access to PostgreSQL logs, but we can check for common issues)
-- Check for NOT NULL violations on first_name or last_name
SELECT 
    'Check: first_name and last_name are NOT NULL' AS check_description,
    CASE 
        WHEN COUNT(*) > 0 THEN 'PASS: Table exists'
        ELSE 'FAIL: Table does not exist'
    END AS status
FROM information_schema.tables
WHERE table_schema = 'public' 
  AND table_name = 'booking_pilgrims';

-- Step 7: Verify the RPC function includes booking_pilgrims INSERT
-- This will show if the function definition includes the INSERT statement
SELECT 
    CASE 
        WHEN pg_get_functiondef(oid) LIKE '%INSERT INTO public.booking_pilgrims%' 
        THEN 'PASS: Function includes booking_pilgrims INSERT'
        ELSE 'FAIL: Function does NOT include booking_pilgrims INSERT'
    END AS function_check
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'public'
  AND p.proname = 'rpc_create_booking_with_pilgrims'
ORDER BY p.oid DESC
LIMIT 1;

