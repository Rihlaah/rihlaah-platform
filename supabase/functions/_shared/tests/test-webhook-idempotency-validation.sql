-- =====================================================
-- Stripe Event Log Validation Queries
-- =====================================================
-- Use these queries to validate idempotency behavior

-- =====================================================
-- Query 1: Check if specific event was processed
-- =====================================================
SELECT 
    id,
    booking_id,
    event_type,
    received_at,
    processed_at
FROM stripe_event_log
WHERE id = 'evt_test_checkout_completed_001';

-- Expected: 1 row if processed, 0 rows if not processed

-- =====================================================
-- Query 2: Count events per booking
-- =====================================================
SELECT 
    booking_id,
    COUNT(*) as event_count,
    array_agg(event_type) as event_types,
    array_agg(id) as event_ids
FROM stripe_event_log
WHERE booking_id = '00000000-0000-0000-0000-000000000001'
GROUP BY booking_id;

-- Expected: Should show all events processed for this booking

-- =====================================================
-- Query 3: Find duplicate events (should be 0)
-- =====================================================
SELECT 
    id,
    COUNT(*) as occurrence_count
FROM stripe_event_log
GROUP BY id
HAVING COUNT(*) > 1;

-- Expected: 0 rows (no duplicates possible due to PRIMARY KEY)

-- =====================================================
-- Query 4: Recent events (last 24 hours)
-- =====================================================
SELECT 
    id,
    booking_id,
    event_type,
    received_at,
    processed_at,
    EXTRACT(EPOCH FROM (processed_at - received_at)) as processing_time_seconds
FROM stripe_event_log
WHERE received_at >= NOW() - INTERVAL '24 hours'
ORDER BY received_at DESC
LIMIT 100;

-- Expected: List of recent events with processing times

-- =====================================================
-- Query 5: Events by type
-- =====================================================
SELECT 
    event_type,
    COUNT(*) as count,
    MIN(received_at) as first_occurrence,
    MAX(received_at) as last_occurrence
FROM stripe_event_log
GROUP BY event_type
ORDER BY count DESC;

-- Expected: Summary of events by type

-- =====================================================
-- Query 6: Check for unprocessed events (should be 0)
-- =====================================================
-- Note: All events in stripe_event_log should have processed_at set
-- This query checks for any anomalies
SELECT 
    id,
    booking_id,
    event_type,
    received_at,
    processed_at
FROM stripe_event_log
WHERE processed_at IS NULL;

-- Expected: 0 rows (all events should have processed_at)

-- =====================================================
-- Query 7: Idempotency test - verify same event ID appears only once
-- =====================================================
-- This is the critical test: each event ID should appear exactly once
SELECT 
    id,
    COUNT(*) as count
FROM stripe_event_log
WHERE id IN (
    'evt_test_checkout_completed_001',
    'evt_test_payment_failed_001',
    'evt_test_payment_failed_002'
)
GROUP BY id
ORDER BY id;

-- Expected: Each event ID should have count = 1

