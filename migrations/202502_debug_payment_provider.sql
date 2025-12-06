-- =====================================================
-- Debug Script: Check payment_provider column and RPC function
-- =====================================================
-- Use this script to verify that:
-- 1. The payment_provider column exists in bookings table
-- 2. The RPC function accepts the p_payment_provider parameter
-- 3. Recent bookings have payment_provider values
-- =====================================================

-- Step 1: Check if payment_provider column exists
SELECT 
    column_name,
    data_type,
    is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'bookings'
  AND column_name = 'payment_provider';

-- Step 2: Check RPC function signature
SELECT 
    p.proname AS function_name,
    pg_get_function_arguments(p.oid) AS arguments,
    pg_get_function_result(p.oid) AS return_type
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'public'
  AND p.proname = 'rpc_create_booking_with_pilgrims'
ORDER BY p.oid DESC
LIMIT 1;

-- Step 3: Check recent bookings for payment_provider values
SELECT 
    id,
    booking_number,
    payment_method,
    payment_provider,  -- This should show the provider if column exists
    created_at
FROM public.bookings
ORDER BY created_at DESC
LIMIT 10;

-- Step 4: Count bookings with/without payment_provider
SELECT 
    COUNT(*) AS total_bookings,
    COUNT(payment_provider) AS bookings_with_provider,
    COUNT(*) - COUNT(payment_provider) AS bookings_without_provider
FROM public.bookings;

