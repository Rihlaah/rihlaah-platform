-- =====================================================
-- Test Script: Booking Number Increment Behaviour
-- =====================================================
-- This script tests the atomic increment behaviour of booking numbers
-- Run this in a test environment or with a test organisation

-- IMPORTANT: Replace with a test organisation_id
-- DO NOT run this on production data without proper backup

-- Setup: Create or use a test organisation
-- BEGIN;

-- Test 1: Verify initial state
-- SELECT 
--     organisatie_id,
--     current_booking_number
-- FROM public.organisation_sequences
-- WHERE organisatie_id = 'YOUR_TEST_ORGANISATION_ID';

-- Test 2: Call increment function multiple times
-- SELECT public.increment_booking_number('YOUR_TEST_ORGANISATION_ID') AS increment_1;
-- SELECT public.increment_booking_number('YOUR_TEST_ORGANISATION_ID') AS increment_2;
-- SELECT public.increment_booking_number('YOUR_TEST_ORGANISATION_ID') AS increment_3;

-- Expected: increment_1 = 1, increment_2 = 2, increment_3 = 3

-- Test 3: Verify final state
-- SELECT 
--     organisatie_id,
--     current_booking_number
-- FROM public.organisation_sequences
-- WHERE organisatie_id = 'YOUR_TEST_ORGANISATION_ID';

-- Expected: current_booking_number = 3

-- Test 4: Test with non-existent organisation (should error)
-- SELECT public.increment_booking_number('00000000-0000-0000-0000-000000000000');

-- Expected: Error: Organisation sequence not found

-- Test 5: Format booking numbers
-- SELECT 
--     'BOOKING-' || 'UM2025' || '-' || LPAD(1::text, 3, '0') AS booking_1,
--     'BOOKING-' || 'UM2025' || '-' || LPAD(2::text, 3, '0') AS booking_2,
--     'BOOKING-' || 'UM2025' || '-' || LPAD(100::text, 3, '0') AS booking_100,
--     'BOOKING-' || 'UM2025' || '-' || LPAD(1000::text, 3, '0') AS booking_1000;

-- Expected:
-- booking_1: BOOKING-UM2025-001
-- booking_2: BOOKING-UM2025-002
-- booking_100: BOOKING-UM2025-100
-- booking_1000: BOOKING-UM2025-1000

-- ROLLBACK; -- Only if you want to rollback test changes

