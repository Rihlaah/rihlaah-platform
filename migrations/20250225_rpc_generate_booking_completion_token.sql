-- =====================================================
-- RPC Function: rpc_generate_booking_completion_token
-- =====================================================
-- Generates a cryptographically secure token for booking completion
-- and stores it in booking_completion_tokens table atomically.
-- Uses retry logic to handle token collisions.
--
-- Parameters:
--   p_booking_id: Booking UUID
--
-- Returns:
--   Complete booking_completion_tokens record

CREATE OR REPLACE FUNCTION public.rpc_generate_booking_completion_token(
    p_booking_id UUID
)
RETURNS TABLE (
    id UUID,
    booking_id UUID,
    token TEXT,
    expires_at TIMESTAMPTZ,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_token TEXT;
    v_row RECORD;
    v_try_count INTEGER := 0;
    v_max_tries INTEGER := 5;
BEGIN
    -- Validate input
    IF p_booking_id IS NULL THEN
        RAISE EXCEPTION 'BOOKING_ID_REQUIRED';
    END IF;

    -- Check if booking exists
    PERFORM 1 FROM public.bookings WHERE id = p_booking_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'BOOKING_NOT_FOUND: %', p_booking_id;
    END IF;

    -- Retry loop to handle token collisions
    LOOP
        v_try_count := v_try_count + 1;
        
        IF v_try_count > v_max_tries THEN
            RAISE EXCEPTION 'TOKEN_GENERATION_FAILED: Unable to generate unique token after % attempts', v_max_tries;
        END IF;

        -- Generate cryptographically secure token (48 hex characters = 24 bytes)
        -- This is URL-safe and cryptographically secure
        v_token := encode(gen_random_bytes(24), 'hex');

        BEGIN
            -- Insert token with 14 days expiry
            INSERT INTO public.booking_completion_tokens (
                booking_id,
                token,
                expires_at,
                used_at
            ) VALUES (
                p_booking_id,
                v_token,
                now() + INTERVAL '14 days',
                NULL
            )
            RETURNING * INTO v_row;

            -- Return the inserted row
            RETURN QUERY
            SELECT 
                v_row.id,
                v_row.booking_id,
                v_row.token,
                v_row.expires_at,
                v_row.used_at,
                v_row.created_at,
                v_row.updated_at;

            -- Success, exit loop
            EXIT;

        EXCEPTION WHEN unique_violation THEN
            -- Token collision, try again
            CONTINUE;
        END;
    END LOOP;
END;
$$;

-- Add comment
COMMENT ON FUNCTION public.rpc_generate_booking_completion_token IS 
'Generates a cryptographically secure token for booking completion and stores it atomically. Uses retry logic to handle token collisions.';

