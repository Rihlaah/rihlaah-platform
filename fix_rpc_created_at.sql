-- Fix ambiguous created_at reference in rpc_create_booking_with_pilgrims
-- Add v_created_at variable declaration and use it in RETURN QUERY

DO $$
BEGIN
    -- Check if function exists and get its definition
    IF EXISTS (
        SELECT 1 FROM pg_proc 
        WHERE proname = 'rpc_create_booking_with_pilgrims' 
        AND pronamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'public')
    ) THEN
        -- Drop and recreate with fix
        EXECUTE '
        CREATE OR REPLACE FUNCTION public.rpc_create_booking_with_pilgrims(
            p_organisation_id UUID,
            p_trip_id UUID,
            p_trip_reiscode TEXT,
            p_main_booker JSONB,
            p_room_selection JSONB,
            p_pilgrims_count INTEGER,
            p_payment_method TEXT,
            p_calculated_amounts JSONB,
            p_extras_selection JSONB DEFAULT NULL
        )
        RETURNS TABLE (
            booking_id UUID,
            booking_number TEXT,
            created_at TIMESTAMPTZ,
            payment_status TEXT,
            booking_status TEXT,
            version INTEGER
        )
        LANGUAGE plpgsql
        SECURITY DEFINER
        AS $func$
        DECLARE
            v_booking_id UUID;
            v_booking_number TEXT;
            v_increment INTEGER;
            v_org_slug TEXT;
            v_clean_slug TEXT;
            v_year INTEGER;
            v_main_booker_room_type TEXT;
            v_pilgrims_to_create JSONB[];
            v_room_item JSONB;
            v_persons_for_room INTEGER;
            v_is_first_room BOOLEAN := true;
            v_i INTEGER;
            v_created_at TIMESTAMPTZ;
        BEGIN
            -- Step 1: Get organisation slug
            SELECT slug INTO v_org_slug
            FROM public.organisaties
            WHERE id = p_organisation_id;
            
            -- Fallback: if slug is null, generate from bedrijfsnaam
            IF v_org_slug IS NULL OR v_org_slug = '''' THEN
                SELECT lower(regexp_replace(bedrijfsnaam, ''[^a-z0-9]+'', ''-'', ''g'')) INTO v_org_slug
                FROM public.organisaties
                WHERE id = p_organisation_id;
            END IF;
            
            -- Clean slug: remove dashes
            v_clean_slug := REPLACE(v_org_slug, ''-'', '''');
            
            -- Step 2: Generate booking number using existing atomic increment function
            SELECT public.increment_booking_number(p_organisation_id) INTO v_increment;
            
            -- Step 3: Get current year
            v_year := EXTRACT(YEAR FROM CURRENT_DATE);
            
            -- Step 4: Format booking number: {slug}-{YEAR}{increment}
            v_booking_number := v_clean_slug || ''-'' || v_year || v_increment;
            
            -- Step 5: Insert booking
            INSERT INTO public.bookings (
                booking_number,
                organisation_id,
                trip_id,
                main_pilgrim_id,
                pilgrims_count,
                total_amount,
                rooms_amount,
                extras_amount,
                room_selection,
                extras_selection,
                payment_method,
                booking_status,
                payment_status,
                version
            ) VALUES (
                v_booking_number,
                p_organisation_id,
                p_trip_id,
                NULL,
                p_pilgrims_count,
                (p_calculated_amounts->>''total_amount'')::NUMERIC,
                (p_calculated_amounts->>''rooms_amount'')::NUMERIC,
                (p_calculated_amounts->>''extras_amount'')::NUMERIC,
                p_room_selection,
                p_extras_selection,
                p_payment_method,
                ''pending'',
                ''unpaid'',
                1
            ) RETURNING id, created_at INTO v_booking_id, v_created_at;
            
            -- Step 6: Prepare booking_pilgrims records
            v_main_booker_room_type := NULL;
            IF jsonb_array_length(p_room_selection) > 0 THEN
                v_main_booker_room_type := p_room_selection->0->>''room_type_label'';
            END IF;
            
            v_pilgrims_to_create := ARRAY[]::JSONB[];
            
            -- Add main booker
            v_pilgrims_to_create := array_append(v_pilgrims_to_create, jsonb_build_object(
                ''booking_id'', v_booking_id,
                ''type'', ''main'',
                ''first_name'', p_main_booker->>''first_name'',
                ''last_name'', p_main_booker->>''last_name'',
                ''birthdate'', NULLIF(p_main_booker->>''birthdate'', ''null''),
                ''gender'', p_main_booker->>''gender'',
                ''email'', p_main_booker->>''email'',
                ''phone'', NULLIF(p_main_booker->>''phone'', ''null''),
                ''preferred_roomtype'', v_main_booker_room_type
            ));
            
            -- Add additional pilgrims
            v_is_first_room := true;
            FOR v_room_item IN SELECT * FROM jsonb_array_elements(p_room_selection) LOOP
                IF v_is_first_room THEN
                    v_persons_for_room := (v_room_item->>''quantity'')::INTEGER - 1;
                    v_is_first_room := false;
                ELSE
                    v_persons_for_room := (v_room_item->>''quantity'')::INTEGER;
                END IF;
                
                FOR v_i IN 1..v_persons_for_room LOOP
                    v_pilgrims_to_create := array_append(v_pilgrims_to_create, jsonb_build_object(
                        ''booking_id'', v_booking_id,
                        ''type'', ''additional'',
                        ''first_name'', '''',
                        ''last_name'', '''',
                        ''birthdate'', NULL,
                        ''gender'', NULL,
                        ''email'', NULL,
                        ''phone'', NULL,
                        ''preferred_roomtype'', v_room_item->>''room_type_label''
                    ));
                END LOOP;
            END LOOP;
            
            -- Step 7: Insert all booking_pilgrims records
            INSERT INTO public.booking_pilgrims (
                booking_id,
                type,
                first_name,
                last_name,
                birthdate,
                gender,
                email,
                phone,
                preferred_roomtype
            )
            SELECT
                (bp->>''booking_id'')::UUID,
                (bp->>''type'')::TEXT,
                bp->>''first_name'',
                bp->>''last_name'',
                NULLIF(bp->>''birthdate'', ''null'')::DATE,
                NULLIF(bp->>''gender'', ''null'')::TEXT,
                NULLIF(bp->>''email'', ''null'')::TEXT,
                NULLIF(bp->>''phone'', ''null'')::TEXT,
                NULLIF(bp->>''preferred_roomtype'', ''null'')::TEXT
            FROM unnest(v_pilgrims_to_create) AS bp;
            
            -- Return result
            RETURN QUERY
            SELECT
                v_booking_id,
                v_booking_number,
                v_created_at,
                ''unpaid''::TEXT,
                ''pending''::TEXT,
                1::INTEGER;
        EXCEPTION WHEN OTHERS THEN
            RAISE;
        END;
        $func$;
        ';
    END IF;
END $$;
