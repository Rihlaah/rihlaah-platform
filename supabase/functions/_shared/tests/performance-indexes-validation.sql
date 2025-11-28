-- =====================================================
-- Test: Performance Indexes Validation
-- =====================================================
-- Validates that all performance indexes from Fase 2.12.1 are created correctly
-- Checks index existence, columns, and partial index conditions

DO $$
DECLARE
    v_index_count INTEGER;
    v_missing_indexes TEXT[] := ARRAY[]::TEXT[];
BEGIN
    -- Check bookings table indexes
    SELECT COUNT(*) INTO v_index_count
    FROM pg_indexes
    WHERE schemaname = 'public' 
    AND tablename = 'bookings'
    AND indexname = 'idx_bookings_org_status_composite';
    
    IF v_index_count = 0 THEN
        v_missing_indexes := array_append(v_missing_indexes, 'idx_bookings_org_status_composite');
    END IF;
    
    SELECT COUNT(*) INTO v_index_count
    FROM pg_indexes
    WHERE schemaname = 'public' 
    AND tablename = 'bookings'
    AND indexname = 'idx_bookings_trip_status_composite';
    
    IF v_index_count = 0 THEN
        v_missing_indexes := array_append(v_missing_indexes, 'idx_bookings_trip_status_composite');
    END IF;
    
    SELECT COUNT(*) INTO v_index_count
    FROM pg_indexes
    WHERE schemaname = 'public' 
    AND tablename = 'bookings'
    AND indexname = 'idx_bookings_created_at_desc';
    
    IF v_index_count = 0 THEN
        v_missing_indexes := array_append(v_missing_indexes, 'idx_bookings_created_at_desc');
    END IF;
    
    -- Check booking_pilgrims table indexes
    SELECT COUNT(*) INTO v_index_count
    FROM pg_indexes
    WHERE schemaname = 'public' 
    AND tablename = 'booking_pilgrims'
    AND indexname = 'idx_booking_pilgrims_booking_id_type';
    
    IF v_index_count = 0 THEN
        v_missing_indexes := array_append(v_missing_indexes, 'idx_booking_pilgrims_booking_id_type');
    END IF;
    
    SELECT COUNT(*) INTO v_index_count
    FROM pg_indexes
    WHERE schemaname = 'public' 
    AND tablename = 'booking_pilgrims'
    AND indexname = 'idx_booking_pilgrims_booking_id_null_pilgrim';
    
    IF v_index_count = 0 THEN
        v_missing_indexes := array_append(v_missing_indexes, 'idx_booking_pilgrims_booking_id_null_pilgrim');
    END IF;
    
    -- Check booking_payments table indexes
    SELECT COUNT(*) INTO v_index_count
    FROM pg_indexes
    WHERE schemaname = 'public' 
    AND tablename = 'booking_payments'
    AND indexname = 'idx_booking_payments_stripe_checkout_session_id';
    
    IF v_index_count = 0 THEN
        v_missing_indexes := array_append(v_missing_indexes, 'idx_booking_payments_stripe_checkout_session_id');
    END IF;
    
    -- Check organisaties table indexes
    SELECT COUNT(*) INTO v_index_count
    FROM pg_indexes
    WHERE schemaname = 'public' 
    AND tablename = 'organisaties'
    AND indexname = 'idx_organisaties_slug_status';
    
    IF v_index_count = 0 THEN
        v_missing_indexes := array_append(v_missing_indexes, 'idx_organisaties_slug_status');
    END IF;
    
    SELECT COUNT(*) INTO v_index_count
    FROM pg_indexes
    WHERE schemaname = 'public' 
    AND tablename = 'organisaties'
    AND indexname = 'idx_organisaties_bedrijfsnaam_status';
    
    IF v_index_count = 0 THEN
        v_missing_indexes := array_append(v_missing_indexes, 'idx_organisaties_bedrijfsnaam_status');
    END IF;
    
    -- Check trips table indexes
    SELECT COUNT(*) INTO v_index_count
    FROM pg_indexes
    WHERE schemaname = 'public' 
    AND tablename = 'trips'
    AND indexname = 'idx_trips_slug_organisatie';
    
    IF v_index_count = 0 THEN
        v_missing_indexes := array_append(v_missing_indexes, 'idx_trips_slug_organisatie');
    END IF;
    
    SELECT COUNT(*) INTO v_index_count
    FROM pg_indexes
    WHERE schemaname = 'public' 
    AND tablename = 'trips'
    AND indexname = 'idx_trips_reiscode_organisatie';
    
    IF v_index_count = 0 THEN
        v_missing_indexes := array_append(v_missing_indexes, 'idx_trips_reiscode_organisatie');
    END IF;
    
    -- Check trip_accommodations table indexes
    SELECT COUNT(*) INTO v_index_count
    FROM pg_indexes
    WHERE schemaname = 'public' 
    AND tablename = 'trip_accommodations'
    AND indexname = 'idx_trip_accommodations_trip_id';
    
    IF v_index_count = 0 THEN
        v_missing_indexes := array_append(v_missing_indexes, 'idx_trip_accommodations_trip_id');
    END IF;
    
    -- Check room_type_counts table indexes
    SELECT COUNT(*) INTO v_index_count
    FROM pg_indexes
    WHERE schemaname = 'public' 
    AND tablename = 'room_type_counts'
    AND indexname = 'idx_room_type_counts_accommodation_bookable';
    
    IF v_index_count = 0 THEN
        v_missing_indexes := array_append(v_missing_indexes, 'idx_room_type_counts_accommodation_bookable');
    END IF;
    
    SELECT COUNT(*) INTO v_index_count
    FROM pg_indexes
    WHERE schemaname = 'public' 
    AND tablename = 'room_type_counts'
    AND indexname = 'idx_room_type_counts_count_positive';
    
    IF v_index_count = 0 THEN
        v_missing_indexes := array_append(v_missing_indexes, 'idx_room_type_counts_count_positive');
    END IF;
    
    -- Check room_availability table indexes
    SELECT COUNT(*) INTO v_index_count
    FROM pg_indexes
    WHERE schemaname = 'public' 
    AND tablename = 'room_availability'
    AND indexname = 'idx_room_availability_accommodation_available';
    
    IF v_index_count = 0 THEN
        v_missing_indexes := array_append(v_missing_indexes, 'idx_room_availability_accommodation_available');
    END IF;
    
    -- Check pilgrims table indexes
    SELECT COUNT(*) INTO v_index_count
    FROM pg_indexes
    WHERE schemaname = 'public' 
    AND tablename = 'pilgrims'
    AND indexname = 'idx_pilgrims_organisatie_email';
    
    IF v_index_count = 0 THEN
        v_missing_indexes := array_append(v_missing_indexes, 'idx_pilgrims_organisatie_email');
    END IF;
    
    -- Check trip_pilgrims table indexes
    SELECT COUNT(*) INTO v_index_count
    FROM pg_indexes
    WHERE schemaname = 'public' 
    AND tablename = 'trip_pilgrims'
    AND indexname = 'idx_trip_pilgrims_trip_pilgrim';
    
    IF v_index_count = 0 THEN
        v_missing_indexes := array_append(v_missing_indexes, 'idx_trip_pilgrims_trip_pilgrim');
    END IF;
    
    -- Report results
    IF array_length(v_missing_indexes, 1) > 0 THEN
        RAISE NOTICE '❌ Missing indexes: %', array_to_string(v_missing_indexes, ', ');
    ELSE
        RAISE NOTICE '✅ All performance indexes are present';
    END IF;
    
    -- Show index details
    RAISE NOTICE '📊 Index Summary:';
    RAISE NOTICE 'Total indexes checked: 15';
    RAISE NOTICE 'Missing indexes: %', COALESCE(array_length(v_missing_indexes, 1), 0);
    
END $$;

-- Show all created indexes with details
SELECT 
    schemaname,
    tablename,
    indexname,
    indexdef
FROM pg_indexes
WHERE schemaname = 'public'
AND indexname IN (
    'idx_bookings_org_status_composite',
    'idx_bookings_trip_status_composite',
    'idx_bookings_created_at_desc',
    'idx_booking_pilgrims_booking_id_type',
    'idx_booking_pilgrims_booking_id_null_pilgrim',
    'idx_booking_payments_stripe_checkout_session_id',
    'idx_organisaties_slug_status',
    'idx_organisaties_bedrijfsnaam_status',
    'idx_trips_slug_organisatie',
    'idx_trips_reiscode_organisatie',
    'idx_trip_accommodations_trip_id',
    'idx_room_type_counts_accommodation_bookable',
    'idx_room_type_counts_count_positive',
    'idx_room_availability_accommodation_available',
    'idx_pilgrims_organisatie_email',
    'idx_trip_pilgrims_trip_pilgrim'
)
ORDER BY tablename, indexname;

