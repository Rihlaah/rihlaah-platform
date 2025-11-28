-- =====================================================
-- Test: CHECK Constraints Validation
-- =====================================================
-- Tests that CHECK constraints prevent invalid data

-- Setup: Create test data
DO $$
DECLARE
    v_org_id UUID := gen_random_uuid();
    v_trip_id UUID := gen_random_uuid();
    v_booking_id UUID;
BEGIN
    -- Create test organisation
    INSERT INTO public.organisaties (id, bedrijfsnaam, status)
    VALUES (v_org_id, 'Test Organisation', 'actief');
    
    -- Create test trip
    INSERT INTO public.trips (id, organisatie_id, reisnaam, reiscode, startdatum, einddatum)
    VALUES (v_trip_id, v_org_id, 'Test Trip', 'TEST001', '2025-06-01', '2025-06-10');
    
    -- Test 1: Valid booking insert (should succeed)
    BEGIN
        INSERT INTO public.bookings (
            booking_number,
            organisation_id,
            trip_id,
            pilgrims_count,
            total_amount,
            rooms_amount,
            extras_amount,
            room_selection,
            payment_method,
            booking_status,
            payment_status,
            version
        )
        VALUES (
            'BOOKING-TEST001-001',
            v_org_id,
            v_trip_id,
            2,
            200.00,
            200.00,
            0.00,
            '[{"room_type_count_id": "test", "quantity": 2}]'::JSONB,
            'full',
            'pending',
            'unpaid',
            1
        )
        RETURNING id INTO v_booking_id;
        
        RAISE NOTICE '✅ Test 1 PASSED: Valid booking insert succeeded';
    EXCEPTION WHEN OTHERS THEN
        RAISE NOTICE '❌ Test 1 FAILED: %', SQLERRM;
    END;
    
    -- Test 2: Invalid pilgrims_count (0, should fail)
    BEGIN
        INSERT INTO public.bookings (
            booking_number,
            organisation_id,
            trip_id,
            pilgrims_count,
            total_amount,
            rooms_amount,
            extras_amount,
            room_selection,
            payment_method,
            booking_status,
            payment_status,
            version
        )
        VALUES (
            'BOOKING-TEST001-002',
            v_org_id,
            v_trip_id,
            0, -- Invalid: must be > 0
            200.00,
            200.00,
            0.00,
            '[{"room_type_count_id": "test", "quantity": 0}]'::JSONB,
            'full',
            'pending',
            'unpaid',
            1
        );
        
        RAISE NOTICE '❌ Test 2 FAILED: Invalid pilgrims_count should have been rejected';
    EXCEPTION 
        WHEN check_violation THEN
            RAISE NOTICE '✅ Test 2 PASSED: Invalid pilgrims_count correctly rejected';
        WHEN OTHERS THEN
            RAISE NOTICE '❌ Test 2 FAILED: Wrong error: %', SQLERRM;
    END;
    
    -- Test 3: Invalid total_amount (negative, should fail)
    BEGIN
        UPDATE public.bookings
        SET total_amount = -100.00
        WHERE id = v_booking_id;
        
        RAISE NOTICE '❌ Test 3 FAILED: Invalid total_amount should have been rejected';
    EXCEPTION 
        WHEN check_violation THEN
            RAISE NOTICE '✅ Test 3 PASSED: Invalid total_amount correctly rejected';
        WHEN OTHERS THEN
            RAISE NOTICE '❌ Test 3 FAILED: Wrong error: %', SQLERRM;
    END;
    
    -- Test 4: Invalid booking_status (should fail)
    BEGIN
        UPDATE public.bookings
        SET booking_status = 'invalid_status'
        WHERE id = v_booking_id;
        
        RAISE NOTICE '❌ Test 4 FAILED: Invalid booking_status should have been rejected';
    EXCEPTION 
        WHEN check_violation THEN
            RAISE NOTICE '✅ Test 4 PASSED: Invalid booking_status correctly rejected';
        WHEN OTHERS THEN
            RAISE NOTICE '❌ Test 4 FAILED: Wrong error: %', SQLERRM;
    END;
    
    -- Test 5: Invalid payment_status (should fail)
    BEGIN
        UPDATE public.bookings
        SET payment_status = 'invalid_payment_status'
        WHERE id = v_booking_id;
        
        RAISE NOTICE '❌ Test 5 FAILED: Invalid payment_status should have been rejected';
    EXCEPTION 
        WHEN check_violation THEN
            RAISE NOTICE '✅ Test 5 PASSED: Invalid payment_status correctly rejected';
        WHEN OTHERS THEN
            RAISE NOTICE '❌ Test 5 FAILED: Wrong error: %', SQLERRM;
    END;
    
    -- Test 6: Invalid state combination (confirmed/unpaid, should fail)
    BEGIN
        UPDATE public.bookings
        SET booking_status = 'confirmed', payment_status = 'unpaid'
        WHERE id = v_booking_id;
        
        RAISE NOTICE '❌ Test 6 FAILED: Invalid state combination should have been rejected';
    EXCEPTION 
        WHEN check_violation THEN
            RAISE NOTICE '✅ Test 6 PASSED: Invalid state combination correctly rejected';
        WHEN OTHERS THEN
            RAISE NOTICE '❌ Test 6 FAILED: Wrong error: %', SQLERRM;
    END;
    
    -- Test 7: Invalid total_amount mismatch (should fail)
    BEGIN
        UPDATE public.bookings
        SET total_amount = 300.00, rooms_amount = 200.00, extras_amount = 0.00
        WHERE id = v_booking_id;
        
        RAISE NOTICE '❌ Test 7 FAILED: Invalid total_amount mismatch should have been rejected';
    EXCEPTION 
        WHEN check_violation THEN
            RAISE NOTICE '✅ Test 7 PASSED: Invalid total_amount mismatch correctly rejected';
        WHEN OTHERS THEN
            RAISE NOTICE '❌ Test 7 FAILED: Wrong error: %', SQLERRM;
    END;
    
    -- Cleanup
    DELETE FROM public.bookings WHERE id = v_booking_id;
    DELETE FROM public.trips WHERE id = v_trip_id;
    DELETE FROM public.organisaties WHERE id = v_org_id;
    
    RAISE NOTICE '✅ All CHECK constraint tests completed';
END $$;

