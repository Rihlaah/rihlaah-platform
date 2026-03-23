-- ============================================
-- Validatie Query: Check booking_analytics_events constraint
-- Kopieer en plak deze queries in Supabase SQL Editor
-- ============================================

-- QUERY 1: Check of de constraint bestaat en wat de definitie is
SELECT 
    conname AS constraint_name,
    pg_get_constraintdef(oid) AS constraint_definition
FROM pg_constraint
WHERE conrelid = 'booking_analytics_events'::regclass
  AND contype = 'c'
  AND conname LIKE '%event_type%';

-- QUERY 2: Test of alle nieuwe event types worden geaccepteerd
-- Deze query test alle event types maar voegt niets toe aan de database (ROLLBACK)
BEGIN;

DO $$
DECLARE
    test_trip_id UUID;
    test_session_id UUID := gen_random_uuid();
    event_types TEXT[] := ARRAY[
        'view_page',
        'interaction_start',
        'interaction_persons',
        'interaction_rooms',
        'interaction_extras',
        'interaction_payment_schedule',
        'step_1_completed',
        'interaction_details_form',
        'interaction_payment_method',
        'step2_details',
        'purchase_completed',
        'drop_off'
    ];
    event_type TEXT;
    validation_results TEXT := '';
BEGIN
    -- Haal een bestaand trip_id op
    SELECT id INTO test_trip_id FROM trips LIMIT 1;
    
    IF test_trip_id IS NULL THEN
        RAISE EXCEPTION 'Geen trips gevonden in database';
    END IF;
    
    -- Test elk event type
    FOREACH event_type IN ARRAY event_types
    LOOP
        BEGIN
            -- Probeer een test insert (wordt niet gecommit door ROLLBACK)
            INSERT INTO booking_analytics_events (
                trip_id,
                session_id,
                event_type,
                device_type
            ) VALUES (
                test_trip_id,
                test_session_id,
                event_type,
                'desktop'
            );
            
            validation_results := validation_results || '✓ ' || event_type || E'\n';
        EXCEPTION WHEN OTHERS THEN
            validation_results := validation_results || '✗ ' || event_type || ' - FOUT: ' || SQLERRM || E'\n';
        END;
    END LOOP;
    
    RAISE NOTICE E'\n=== VALIDATIE RESULTATEN ===\n%', validation_results;
END $$;

ROLLBACK;

-- QUERY 3: Check welke event types er al in de database zitten
SELECT 
    event_type,
    COUNT(*) as count
FROM booking_analytics_events
GROUP BY event_type
ORDER BY event_type;
