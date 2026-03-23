-- =====================================================
-- DEBUG QUERIES: Preferred Roomtype Data Flow Analysis
-- =====================================================
-- Use these queries to investigate why preferred_roomtype 
-- is not being updated in booking_pilgrims
-- =====================================================

-- =====================================================
-- Query 1: Check for TRIGGERS on booking_pilgrims table
-- =====================================================
-- This will show if there are any triggers that might
-- be blocking or overriding the preferred_roomtype update
SELECT 
    trigger_name,
    event_manipulation,
    event_object_table,
    action_statement,
    action_timing
FROM information_schema.triggers
WHERE event_object_table = 'booking_pilgrims'
ORDER BY trigger_name;

-- =====================================================
-- Query 2: Check current data in booking_pilgrims
-- =====================================================
-- Replace 'YOUR_BOOKING_NUMBER' with the actual booking number
-- This shows the current state of booking_pilgrims
SELECT 
    bp.id,
    bp.booking_id,
    bp.type,
    bp.first_name,
    bp.last_name,
    bp.preferred_roomtype,
    bp.email,
    bp.pilgrim_id,
    bp.created_at,
    bp.updated_at,
    b.booking_number
FROM booking_pilgrims bp
INNER JOIN bookings b ON b.id = bp.booking_id
WHERE b.booking_number = 'YOUR_BOOKING_NUMBER'  -- REPLACE THIS
ORDER BY bp.type, bp.created_at;

-- =====================================================
-- Query 3: Check for CHECK CONSTRAINTS on preferred_roomtype
-- =====================================================
-- This will show if there are constraints that might
-- prevent certain values from being inserted
SELECT 
    conname AS constraint_name,
    pg_get_constraintdef(oid) AS constraint_definition
FROM pg_constraint
WHERE conrelid = 'booking_pilgrims'::regclass
  AND conname LIKE '%roomtype%' OR conname LIKE '%room_type%';

-- =====================================================
-- Query 4: Check column definition and defaults
-- =====================================================
-- This shows the column definition, including default values
SELECT 
    column_name,
    data_type,
    is_nullable,
    column_default,
    character_maximum_length
FROM information_schema.columns
WHERE table_name = 'booking_pilgrims'
  AND column_name = 'preferred_roomtype';

-- =====================================================
-- Query 5: Check UPDATE history (if you have audit logging)
-- =====================================================
-- This checks if there are any recent updates to booking_pilgrims
-- that might show what's happening
SELECT 
    bp.id,
    bp.booking_id,
    bp.preferred_roomtype,
    bp.updated_at,
    b.booking_number
FROM booking_pilgrims bp
INNER JOIN bookings b ON b.id = bp.booking_id
WHERE bp.updated_at > NOW() - INTERVAL '1 hour'
ORDER BY bp.updated_at DESC
LIMIT 20;

-- =====================================================
-- Query 6: Compare booking_pilgrims vs trip_pilgrims
-- =====================================================
-- This shows if preferred_roomtype in booking_pilgrims
-- matches room_type_booked in trip_pilgrims
SELECT 
    bp.id AS booking_pilgrim_id,
    bp.preferred_roomtype AS booking_pilgrim_roomtype,
    tp.room_type_booked AS trip_pilgrim_roomtype,
    bp.booking_id,
    tp.trip_id,
    b.booking_number
FROM booking_pilgrims bp
INNER JOIN bookings b ON b.id = bp.booking_id
LEFT JOIN trip_pilgrims tp ON tp.pilgrim_id = bp.pilgrim_id 
    AND tp.booking_number = b.booking_number
WHERE b.booking_number = 'YOUR_BOOKING_NUMBER'  -- REPLACE THIS
ORDER BY bp.type;

-- =====================================================
-- Query 7: Check RPC function definition
-- =====================================================
-- This shows the actual RPC function code to verify
-- if preferred_roomtype is being processed
SELECT 
    p.proname AS function_name,
    pg_get_functiondef(p.oid) AS function_definition
FROM pg_proc p
INNER JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'public'
  AND p.proname = 'rpc_complete_booking_with_pilgrims';

-- =====================================================
-- Query 8: Check for RLS (Row Level Security) policies
-- =====================================================
-- RLS policies might prevent updates
SELECT 
    schemaname,
    tablename,
    policyname,
    permissive,
    roles,
    cmd,
    qual,
    with_check
FROM pg_policies
WHERE tablename = 'booking_pilgrims';

-- =====================================================
-- Query 9: Test UPDATE directly (CAREFUL - Test in dev first!)
-- =====================================================
-- This manually tests if an UPDATE works
-- REPLACE the IDs with actual values from your test booking
/*
UPDATE booking_pilgrims
SET preferred_roomtype = '2-persoons',
    updated_at = NOW()
WHERE id = 'YOUR_BOOKING_PILGRIM_ID'  -- REPLACE THIS
RETURNING id, preferred_roomtype, updated_at;
*/

-- =====================================================
-- Query 10: Check booking_completion_tokens usage
-- =====================================================
-- This shows when tokens were used and might help
-- correlate with when updates should have happened
SELECT 
    bct.token,
    bct.booking_id,
    bct.used_at,
    bct.expires_at,
    b.booking_number
FROM booking_completion_tokens bct
INNER JOIN bookings b ON b.id = bct.booking_id
WHERE b.booking_number = 'YOUR_BOOKING_NUMBER'  -- REPLACE THIS
ORDER BY bct.created_at DESC;

