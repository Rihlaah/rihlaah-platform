-- =====================================================
-- Create booking_completion_tokens table
-- =====================================================
-- This table stores tokens for the after-booking flow.
-- Tokens are generated during checkout and used to complete pilgrim data.

CREATE TABLE IF NOT EXISTS public.booking_completion_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
    token TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_booking_completion_tokens_token 
ON public.booking_completion_tokens(token);

CREATE INDEX IF NOT EXISTS idx_booking_completion_tokens_booking_id 
ON public.booking_completion_tokens(booking_id);

CREATE INDEX IF NOT EXISTS idx_booking_completion_tokens_expires_at 
ON public.booking_completion_tokens(expires_at);

CREATE INDEX IF NOT EXISTS idx_booking_completion_tokens_used_at 
ON public.booking_completion_tokens(used_at) WHERE used_at IS NULL;

-- Add comments
COMMENT ON TABLE public.booking_completion_tokens IS 
'Stores completion tokens for after-booking flow. Tokens are generated during checkout and used to securely complete pilgrim data.';

COMMENT ON COLUMN public.booking_completion_tokens.token IS 
'Unique token string (32+ characters, URL-safe base64) used to authenticate after-booking requests.';

COMMENT ON COLUMN public.booking_completion_tokens.expires_at IS 
'Token expiration date (typically 14 days from creation).';

COMMENT ON COLUMN public.booking_completion_tokens.used_at IS 
'Timestamp when token was used. NULL means token is still valid.';

