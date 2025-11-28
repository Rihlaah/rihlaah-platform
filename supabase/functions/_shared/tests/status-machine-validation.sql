-- =====================================================
-- Test: Status State Machine Validation
-- =====================================================
-- Tests that status transitions are properly enforced

-- Setup: Create test booking
DO $$
DECLARE
    v_org_id UUID := gen_random_uuid();
    v_trip_id UUID := gen_random_uuid();
    v_booking_id UUID := gen_random_uuid();
BEGIN
    -- Create test organisation
    INSERT INTO public.organisaties (id, bedrijfsnaam, status)
    VALUES (v_org_id, 'Test Organisation', 'actief');
    
    -- Create test trip
    INSERT INTO public.trips (id, organisatie_id, reisnaam, reiscode, startdatum, einddatum)
    VALUES (v_trip_id, v_org_id, 'Test Trip', 'TEST001', '2025-06-01', '2025-06-10');
    
    -- Create test booking with initial state
    INSERT INTO public.bookings (
        id,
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
        v_booking_id,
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
    );
    
    -- Test 1: Valid transition: pending/unpaid → pending/awaiting_payment
    BEGIN
        PERFORM public.validate_booking_status_transition(
            'pending',
            'pending',
            'unpaid',
            'awaiting_payment'
        );
        RAISE NOTICE '✅ Test 1 PASSED: Valid transition pending/unpaid → pending/awaiting_payment';
    EXCEPTION WHEN OTHERS THEN
        RAISE NOTICE '❌ Test 1 FAILED: %', SQLERRM;
    END;
    
    -- Test 2: Valid transition: pending/awaiting_payment → confirmed/paid
    BEGIN
        PERFORM public.validate_booking_status_transition(
            'pending',
            'confirmed',
            'awaiting_payment',
            'paid'
        );
        RAISE NOTICE '✅ Test 2 PASSED: Valid transition pending/awaiting_payment → confirmed/paid';
    EXCEPTION WHEN OTHERS THEN
        RAISE NOTICE '❌ Test 2 FAILED: %', SQLERRM;
    END;
    
    -- Test 3: Invalid transition: confirmed → pending (should fail)
    BEGIN
        PERFORM public.validate_booking_status_transition(
            'confirmed',
            'pending',
            'paid',
            'unpaid'
        );
        RAISE NOTICE '❌ Test 3 FAILED: Invalid transition should have been rejected';
    EXCEPTION 
        WHEN OTHERS THEN
            IF SQLERRM LIKE '%INVALID_STATUS_TRANSITION%' THEN
                RAISE NOTICE '✅ Test 3 PASSED: Invalid transition correctly rejected';
            ELSE
                RAISE NOTICE '❌ Test 3 FAILED: Wrong error: %', SQLERRM;
            END IF;
    END;
    
    -- Test 4: Invalid transition: confirmed/unpaid (should fail)
    BEGIN
        PERFORM public.validate_booking_status_transition(
            'pending',
            'confirmed',
            'unpaid',
            'unpaid'
        );
        RAISE NOTICE '❌ Test 4 FAILED: Invalid state combination should have been rejected';
    EXCEPTION 
        WHEN OTHERS THEN
            IF SQLERRM LIKE '%INVALID_STATUS_TRANSITION%' THEN
                RAISE NOTICE '✅ Test 4 PASSED: Invalid state combination correctly rejected';
            ELSE
                RAISE NOTICE '❌ Test 4 FAILED: Wrong error: %', SQLERRM;
            END IF;
    END;
    
    -- Test 5: Invalid transition: cancelled → confirmed (should fail)
    BEGIN
        PERFORM public.validate_booking_status_transition(
            'cancelled',
            'confirmed',
            'paid',
            'paid'
        );
        RAISE NOTICE '❌ Test 5 FAILED: Invalid transition should have been rejected';
    EXCEPTION 
        WHEN OTHERS THEN
            IF SQLERRM LIKE '%INVALID_STATUS_TRANSITION%' THEN
                RAISE NOTICE '✅ Test 5 PASSED: Invalid transition correctly rejected';
            ELSE
                RAISE NOTICE '❌ Test 5 FAILED: Wrong error: %', SQLERRM;
            END IF;
    END;
    
    -- Cleanup
    DELETE FROM public.bookings WHERE id = v_booking_id;
    DELETE FROM public.trips WHERE id = v_trip_id;
    DELETE FROM public.organisaties WHERE id = v_org_id;
    
    RAISE NOTICE '✅ All status machine tests completed';
END $$;

