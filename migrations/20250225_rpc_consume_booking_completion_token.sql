-- =====================================================
-- RPC Function: rpc_consume_booking_completion_token
-- =====================================================
-- Validates and consumes a booking completion token atomically.
-- Uses row-level locking (SELECT FOR UPDATE) to prevent race conditions.
-- Marks token as used by setting used_at timestamp.
--
-- Parameters:
--   p_token: Token string to validate and consume
--
-- Returns:
--   Complete booking_completion_tokens record (with used_at set)

CREATE OR REPLACE FUNCTION public.rpc_consume_booking_completion_token(
    p_token TEXT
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
    v_row RECORD;
BEGIN
    -- Validate input
    IF p_token IS NULL OR length(trim(p_token)) = 0 THEN
        RAISE EXCEPTION 'TOKEN_REQUIRED';
    END IF;

    -- Lock token row to prevent concurrent access
    SELECT *
    INTO v_row
    FROM public.booking_completion_tokens
    WHERE token = p_token
    FOR UPDATE; -- Lock row to prevent race conditions

    -- Check if token exists
    IF NOT FOUND THEN
        RAISE EXCEPTION 'TOKEN_NOT_FOUND';
    END IF;

    -- Check if token already used
    IF v_row.used_at IS NOT NULL THEN
        RAISE EXCEPTION 'TOKEN_ALREADY_USED';
    END IF;

    -- Check if token expired
    IF v_row.expires_at <= now() THEN
        RAISE EXCEPTION 'TOKEN_EXPIRED';
    END IF;

    -- Mark token as used
    UPDATE public.booking_completion_tokens
    SET 
        used_at = now(),
        updated_at = now()
    WHERE id = v_row.id
    RETURNING * INTO v_row;

    -- Return the updated row
    RETURN QUERY
    SELECT 
        v_row.id,
        v_row.booking_id,
        v_row.token,
        v_row.expires_at,
        v_row.used_at,
        v_row.created_at,
        v_row.updated_at;
END;
$$;

-- Add comment
COMMENT ON FUNCTION public.rpc_consume_booking_completion_token IS 
'Validates and consumes a booking completion token atomically with row-level locking. Prevents race conditions and duplicate token usage.';

