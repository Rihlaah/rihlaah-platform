-- =====================================================
-- RPC Function: increment_booking_number
-- =====================================================
-- This function atomically increments the booking number counter
-- for an organisation and returns the new value.
-- 
-- Uses SELECT ... FOR UPDATE to ensure thread-safety
-- and prevent race conditions in concurrent scenarios.

CREATE OR REPLACE FUNCTION public.increment_booking_number(
    p_organisatie_id UUID
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_current_value INTEGER;
    v_new_value INTEGER;
BEGIN
    -- Check if sequence exists
    SELECT current_booking_number INTO v_current_value
    FROM public.organisation_sequences
    WHERE organisatie_id = p_organisatie_id
    FOR UPDATE; -- Lock row for update (prevents concurrent access)

    -- If sequence doesn't exist, raise error
    IF v_current_value IS NULL THEN
        RAISE EXCEPTION 'Organisation sequence not found for organisation_id: %', p_organisatie_id;
    END IF;

    -- Increment counter
    v_new_value := v_current_value + 1;

    -- Update sequence
    UPDATE public.organisation_sequences
    SET current_booking_number = v_new_value
    WHERE organisatie_id = p_organisatie_id;

    -- Return new value
    RETURN v_new_value;
END;
$$;

-- Add comment
COMMENT ON FUNCTION public.increment_booking_number(UUID) IS 
'Atomically increments booking number counter for an organisation and returns the new value. Uses SELECT FOR UPDATE to ensure thread-safety.';

