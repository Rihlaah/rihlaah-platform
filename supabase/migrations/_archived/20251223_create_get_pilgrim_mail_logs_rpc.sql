-- =====================================================
-- RPC Function: get_pilgrim_mail_logs
-- =====================================================
-- Returns all mail logs for a specific pilgrim email and organisation.
-- Includes mails with and without booking_id.
-- 
-- Parameters:
--   target_email: Email address of the pilgrim
--   target_organisation_id: UUID of the organisation
--
-- Returns:
--   Array of mail log entries with:
--     - id
--     - subject
--     - created_at
--     - booking_number (from bookings table, NULL if no booking_id)
-- =====================================================

DROP FUNCTION IF EXISTS public.get_pilgrim_mail_logs(TEXT, UUID) CASCADE;

CREATE OR REPLACE FUNCTION public.get_pilgrim_mail_logs(
    target_email TEXT,
    target_organisation_id UUID
)
RETURNS TABLE (
    id UUID,
    subject TEXT,
    created_at TIMESTAMPTZ,
    booking_number TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    RETURN QUERY
    SELECT 
        ml.id,
        ml.subject,
        ml.created_at,
        b.booking_number
    FROM public.mail_logs ml
    LEFT JOIN public.bookings b ON ml.booking_id = b.id
    WHERE 
        ml.recipient_email = target_email
        AND (
            -- Include mails with booking_id that belong to the organisation
            (ml.booking_id IS NOT NULL AND b.organisatie_id = target_organisation_id)
            OR
            -- Include mails without booking_id if the email matches a pilgrim in this organisation
            (ml.booking_id IS NULL AND EXISTS (
                SELECT 1 
                FROM public.pilgrims p
                WHERE p.email = target_email 
                AND p.organisatie_id = target_organisation_id
            ))
        )
    ORDER BY ml.created_at DESC;
END;
$$;

-- Add comment
COMMENT ON FUNCTION public.get_pilgrim_mail_logs(TEXT, UUID) IS 
'Returns all mail logs for a specific pilgrim email and organisation. Includes mails with and without booking_id.';

