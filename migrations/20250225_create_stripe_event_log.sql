-- =====================================================
-- Create stripe_event_log table for webhook idempotency
-- =====================================================
-- This table stores processed Stripe webhook events to prevent
-- duplicate processing of the same event.

CREATE TABLE IF NOT EXISTS public.stripe_event_log (
    id TEXT PRIMARY KEY, -- Stripe event ID (e.g., "evt_1234567890")
    booking_id UUID REFERENCES public.bookings(id) ON DELETE SET NULL,
    event_type TEXT NOT NULL, -- e.g., "checkout.session.completed", "payment_intent.payment_failed"
    received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    processed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_stripe_event_log_booking_id 
ON public.stripe_event_log(booking_id);

CREATE INDEX IF NOT EXISTS idx_stripe_event_log_event_type 
ON public.stripe_event_log(event_type);

CREATE INDEX IF NOT EXISTS idx_stripe_event_log_received_at 
ON public.stripe_event_log(received_at);

-- Disable RLS (webhook uses service_role, no RLS needed)
ALTER TABLE public.stripe_event_log DISABLE ROW LEVEL SECURITY;

-- Add comments
COMMENT ON TABLE public.stripe_event_log IS 
'Stores processed Stripe webhook events for idempotency. Prevents duplicate processing of the same event.';

COMMENT ON COLUMN public.stripe_event_log.id IS 
'Stripe event ID (primary key). Used to check if event has already been processed.';

COMMENT ON COLUMN public.stripe_event_log.booking_id IS 
'Booking ID associated with this event (nullable, as not all events have a booking).';

COMMENT ON COLUMN public.stripe_event_log.event_type IS 
'Stripe event type (e.g., checkout.session.completed, payment_intent.payment_failed).';

COMMENT ON COLUMN public.stripe_event_log.received_at IS 
'Timestamp when event was first received.';

COMMENT ON COLUMN public.stripe_event_log.processed_at IS 
'Timestamp when event was successfully processed.';

