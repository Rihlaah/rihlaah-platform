-- =====================================================
-- RPC Function: rpc_save_booking_draft
-- =====================================================
-- Saves draft data for booking_pilgrims without completing the booking.
-- This allows users to save their progress and return later.
-- Does NOT mark the token as used or update booking status.
--
-- Parameters:
--   p_token: Booking completion token
--   p_pilgrims_data: JSONB array with pilgrim data (partial data allowed)
--
-- Returns:
--   booking_id, pilgrims_updated

CREATE OR REPLACE FUNCTION public.rpc_save_booking_draft(
    p_token TEXT,
    p_pilgrims_data JSONB
)
RETURNS TABLE (
    booking_id UUID,
    pilgrims_updated INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_booking_id UUID;
    v_token_expires_at TIMESTAMPTZ;
    v_token_used_at TIMESTAMPTZ;
    v_pilgrim JSONB;
    v_booking_pilgrim_id UUID;
    v_pilgrims_updated INTEGER := 0;
    v_first_name TEXT;
    v_last_name TEXT;
    v_birthdate DATE;
    v_gender TEXT;
    v_email TEXT;
    v_phone TEXT;
    v_address TEXT;
    v_postal_code TEXT;
    v_city TEXT;
    v_country TEXT;
    v_nationaliteit TEXT;
    v_paspoortnummer TEXT;
    v_paspoort_vervaldatum DATE;
    v_medisch TEXT;
    v_rolstoel BOOLEAN;
    v_noodcontact_naam TEXT;
    v_noodcontact_mobiel TEXT;
    v_noodcontact_relatie TEXT;
    v_paspoort_document_url TEXT;
BEGIN
    -- Step 1: Validate token exists and is not expired
    SELECT 
        bct.booking_id,
        bct.expires_at,
        bct.used_at
    INTO 
        v_booking_id,
        v_token_expires_at,
        v_token_used_at
    FROM public.booking_completion_tokens bct
    WHERE bct.token = p_token;

    IF v_booking_id IS NULL THEN
        RAISE EXCEPTION 'TOKEN_NOT_FOUND: Invalid or expired token';
    END IF;

    IF v_token_expires_at IS NOT NULL AND v_token_expires_at < now() THEN
        RAISE EXCEPTION 'TOKEN_EXPIRED: Token has expired';
    END IF;

    -- Note: We allow saving draft even if token was already used (for re-saving drafts)

    -- Step 2: Loop through pilgrims_data and update booking_pilgrims
    FOR v_pilgrim IN SELECT * FROM jsonb_array_elements(p_pilgrims_data)
    LOOP
        -- Extract booking_pilgrim_id
        v_booking_pilgrim_id := (v_pilgrim->>'booking_pilgrim_id')::UUID;
        
        IF v_booking_pilgrim_id IS NULL THEN
            CONTINUE; -- Skip if no booking_pilgrim_id provided
        END IF;

        -- Verify this booking_pilgrim belongs to the booking
        IF NOT EXISTS (
            SELECT 1 
            FROM public.booking_pilgrims 
            WHERE id = v_booking_pilgrim_id 
            AND booking_id = v_booking_id
        ) THEN
            CONTINUE; -- Skip if booking_pilgrim doesn't belong to this booking
        END IF;

        -- Extract and clean values (empty strings -> NULL)
        v_first_name := NULLIF(TRIM(v_pilgrim->>'first_name'), '');
        v_last_name := NULLIF(TRIM(v_pilgrim->>'last_name'), '');
        v_birthdate := NULLIF(v_pilgrim->>'birthdate', '')::DATE;
        v_gender := NULLIF(TRIM(v_pilgrim->>'gender'), '');
        v_email := NULLIF(TRIM(v_pilgrim->>'email'), '');
        v_phone := NULLIF(TRIM(v_pilgrim->>'phone'), '');
        v_address := NULLIF(TRIM(v_pilgrim->>'address'), '');
        v_postal_code := NULLIF(TRIM(v_pilgrim->>'postal_code'), '');
        v_city := NULLIF(TRIM(v_pilgrim->>'city'), '');
        v_country := NULLIF(TRIM(v_pilgrim->>'country'), '');
        v_nationaliteit := NULLIF(TRIM(v_pilgrim->>'nationaliteit'), '');
        v_paspoortnummer := NULLIF(TRIM(v_pilgrim->>'paspoortnummer'), '');
        v_paspoort_vervaldatum := NULLIF(v_pilgrim->>'paspoort_vervaldatum', '')::DATE;
        
        -- Handle medical_conditions (can be array or null)
        IF v_pilgrim->>'medical_conditions' IS NOT NULL THEN
            IF jsonb_typeof(v_pilgrim->'medical_conditions') = 'array' THEN
                v_medisch := v_pilgrim->'medical_conditions'::TEXT;
            ELSE
                v_medisch := NULLIF(TRIM(v_pilgrim->>'medical_conditions'), '');
            END IF;
        ELSE
            v_medisch := NULL;
        END IF;
        
        v_rolstoel := COALESCE((v_pilgrim->>'wheelchair_usage')::BOOLEAN, false);
        v_noodcontact_naam := NULLIF(TRIM(v_pilgrim->>'noodcontact_naam'), '');
        v_noodcontact_mobiel := NULLIF(TRIM(v_pilgrim->>'noodcontact_mobiel'), '');
        v_noodcontact_relatie := NULLIF(TRIM(v_pilgrim->>'noodcontact_relatie'), '');
        v_paspoort_document_url := NULLIF(TRIM(v_pilgrim->>'paspoort_afbeelding_url'), '');

        -- Update booking_pilgrims with draft data
        -- Only update fields that are provided (partial updates allowed)
        -- Note: passport, medical conditions, wheelchair are stored temporarily in booking_pilgrims
        -- and will be migrated to pilgrims table when booking is completed
        UPDATE public.booking_pilgrims
        SET
            first_name = COALESCE(v_first_name, first_name),
            last_name = COALESCE(v_last_name, last_name),
            birthdate = COALESCE(v_birthdate, birthdate),
            gender = COALESCE(v_gender, gender),
            email = COALESCE(v_email, email),
            phone = COALESCE(v_phone, phone),
            address = COALESCE(v_address, address),
            postal_code = COALESCE(v_postal_code, postal_code),
            city = COALESCE(v_city, city),
            country = COALESCE(v_country, country),
            nationaliteit = COALESCE(v_nationaliteit, nationaliteit),
            paspoortnummer = COALESCE(v_paspoortnummer, paspoortnummer),
            paspoort_vervaldatum = COALESCE(v_paspoort_vervaldatum, paspoort_vervaldatum),
            medische_aandoeningen = COALESCE(v_medisch, medische_aandoeningen),
            rolstoel = COALESCE(v_rolstoel, rolstoel),
            noodcontact_naam = COALESCE(v_noodcontact_naam, noodcontact_naam),
            noodcontact_mobiel = COALESCE(v_noodcontact_mobiel, noodcontact_mobiel),
            noodcontact_relatie = COALESCE(v_noodcontact_relatie, noodcontact_relatie),
            paspoort_document_url = COALESCE(v_paspoort_document_url, paspoort_document_url),
            updated_at = now()
        WHERE id = v_booking_pilgrim_id
        AND booking_id = v_booking_id;

        -- Check if we actually updated a row
        IF FOUND THEN
            v_pilgrims_updated := v_pilgrims_updated + 1;
        END IF;
    END LOOP;

    -- Return result
    RETURN QUERY SELECT v_booking_id, v_pilgrims_updated;
END;
$$;

-- Add comment
COMMENT ON FUNCTION public.rpc_save_booking_draft IS 'Saves draft data for booking_pilgrims without completing the booking. Allows partial data updates. Does not mark token as used or update booking status.';

