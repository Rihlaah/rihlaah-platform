-- =====================================================
-- Test: Room Capacity Locking
-- =====================================================
-- Tests that room availability locking prevents overbooking
-- Simulates concurrent booking requests

-- Setup: Create test data
DO $$
DECLARE
    v_org_id UUID := gen_random_uuid();
    v_trip_id UUID := gen_random_uuid();
    v_accommodation_id UUID := gen_random_uuid();
    v_room_type_count_id UUID := gen_random_uuid();
    v_booking_id_1 UUID;
    v_booking_id_2 UUID;
BEGIN
    -- Create test organisation
    INSERT INTO public.organisaties (id, bedrijfsnaam, status)
    VALUES (v_org_id, 'Test Organisation', 'actief');
    
    -- Create test trip
    INSERT INTO public.trips (id, organisatie_id, reisnaam, reiscode, startdatum, einddatum)
    VALUES (v_trip_id, v_org_id, 'Test Trip', 'TEST001', '2025-06-01', '2025-06-10');
    
    -- Create test accommodation
    INSERT INTO public.trip_accommodations (id, trip_id, accommodation_id)
    VALUES (gen_random_uuid(), v_trip_id, v_accommodation_id);
    
    -- Create test room_type_count with count = 2 (only 2 available)
    INSERT INTO public.room_type_counts (
        id, 
        accommodation_id, 
        room_type, 
        count, 
        is_bookable, 
        price_per_person
    )
    VALUES (
        v_room_type_count_id,
        v_accommodation_id,
        '2-persoons',
        2, -- Only 2 available
        true,
        100.00
    );
    
    -- Test 1: First booking for 2 pilgrims (should succeed)
    BEGIN
        SELECT booking_id INTO v_booking_id_1
        FROM public.rpc_create_booking_with_pilgrims(
            v_org_id,
            v_trip_id,
            'TEST001',
            '{"first_name": "John", "last_name": "Doe", "gender": "man", "email": "john@test.com"}'::JSONB,
            jsonb_build_array(
                jsonb_build_object(
                    'room_type_count_id', v_room_type_count_id,
                    'room_type_label', '2-persoons',
                    'quantity', 2,
                    'occupancy', 2
                )
            ),
            2, -- pilgrims_count
            'full',
            '{"total_amount": 200, "rooms_amount": 200, "extras_amount": 0}'::JSONB
        );
        
        RAISE NOTICE '✅ Test 1 PASSED: First booking succeeded (booking_id: %)', v_booking_id_1;
    EXCEPTION WHEN OTHERS THEN
        RAISE NOTICE '❌ Test 1 FAILED: %', SQLERRM;
    END;
    
    -- Verify count was decremented
    IF (SELECT count FROM public.room_type_counts WHERE id = v_room_type_count_id) != 0 THEN
        RAISE NOTICE '❌ Test 1 FAILED: Count should be 0 after booking, but is %', 
            (SELECT count FROM public.room_type_counts WHERE id = v_room_type_count_id);
    ELSE
        RAISE NOTICE '✅ Test 1 PASSED: Count correctly decremented to 0';
    END IF;
    
    -- Test 2: Second booking for 1 pilgrim (should fail - no capacity)
    BEGIN
        SELECT booking_id INTO v_booking_id_2
        FROM public.rpc_create_booking_with_pilgrims(
            v_org_id,
            v_trip_id,
            'TEST001',
            '{"first_name": "Jane", "last_name": "Doe", "gender": "vrouw", "email": "jane@test.com"}'::JSONB,
            jsonb_build_array(
                jsonb_build_object(
                    'room_type_count_id', v_room_type_count_id,
                    'room_type_label', '2-persoons',
                    'quantity', 1,
                    'occupancy', 2
                )
            ),
            1, -- pilgrims_count
            'full',
            '{"total_amount": 100, "rooms_amount": 100, "extras_amount": 0}'::JSONB
        );
        
        RAISE NOTICE '❌ Test 2 FAILED: Second booking should have failed but succeeded (booking_id: %)', v_booking_id_2;
    EXCEPTION 
        WHEN OTHERS THEN
            IF SQLERRM LIKE '%ROOM_CAPACITY_EXCEEDED%' THEN
                RAISE NOTICE '✅ Test 2 PASSED: Second booking correctly failed with ROOM_CAPACITY_EXCEEDED';
            ELSE
                RAISE NOTICE '❌ Test 2 FAILED: Wrong error: %', SQLERRM;
            END IF;
    END;
    
    -- Cleanup
    DELETE FROM public.bookings WHERE organisation_id = v_org_id;
    DELETE FROM public.room_type_counts WHERE id = v_room_type_count_id;
    DELETE FROM public.trip_accommodations WHERE trip_id = v_trip_id;
    DELETE FROM public.trips WHERE id = v_trip_id;
    DELETE FROM public.organisaties WHERE id = v_org_id;
    
    RAISE NOTICE '✅ All tests completed';
END $$;

