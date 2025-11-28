-- =====================================================
-- Create organisation_sequences table for booking number generation
-- =====================================================
-- This table stores the global booking number counter per organisation
-- Format: BOOKING-{trip.reiscode}-{increment}
-- Increment is global per organisation (not per trip)

CREATE TABLE IF NOT EXISTS public.organisation_sequences (
    organisatie_id UUID PRIMARY KEY REFERENCES public.organisaties(id) ON DELETE CASCADE,
    current_booking_number INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
    -- Note: PRIMARY KEY already enforces uniqueness, no need for separate UNIQUE constraint
);

-- Add comment
COMMENT ON TABLE public.organisation_sequences IS 'Stores global booking number counter per organisation for generating unique booking numbers';
COMMENT ON COLUMN public.organisation_sequences.organisatie_id IS 'Foreign key to organisaties table (primary key)';
COMMENT ON COLUMN public.organisation_sequences.current_booking_number IS 'Current booking number counter (incremented atomically)';
COMMENT ON COLUMN public.organisation_sequences.created_at IS 'Timestamp when sequence was created';
COMMENT ON COLUMN public.organisation_sequences.updated_at IS 'Timestamp when sequence was last updated';

-- Create index for performance (though PK already provides index)
CREATE INDEX IF NOT EXISTS idx_organisation_sequences_organisatie_id ON public.organisation_sequences(organisatie_id);

-- Enable RLS
ALTER TABLE public.organisation_sequences ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Service role can manage all sequences
CREATE POLICY "Service role can manage all sequences"
ON public.organisation_sequences
FOR ALL
TO service_role
USING (true)
WITH CHECK (true);

-- RLS Policy: Authenticated users can view sequences for their organisation
CREATE POLICY "Authenticated users can view their organisation sequences"
ON public.organisation_sequences
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.users u
        WHERE u.auth_user_id = auth.uid()
        AND u.organisatie_id = organisation_sequences.organisatie_id
    )
);

-- =====================================================
-- Function: Auto-create sequence when organisation is created
-- =====================================================
-- This trigger automatically creates a sequence entry when a new organisation is created

CREATE OR REPLACE FUNCTION public.create_organisation_sequence()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.organisation_sequences (organisatie_id, current_booking_number)
    VALUES (NEW.id, 0)
    ON CONFLICT (organisatie_id) DO NOTHING;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create trigger
DROP TRIGGER IF EXISTS trigger_create_organisation_sequence ON public.organisaties;
CREATE TRIGGER trigger_create_organisation_sequence
    AFTER INSERT ON public.organisaties
    FOR EACH ROW
    EXECUTE FUNCTION public.create_organisation_sequence();

-- =====================================================
-- Function: Update updated_at timestamp
-- =====================================================

CREATE OR REPLACE FUNCTION public.update_organisation_sequences_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger
DROP TRIGGER IF EXISTS trigger_update_organisation_sequences_updated_at ON public.organisation_sequences;
CREATE TRIGGER trigger_update_organisation_sequences_updated_at
    BEFORE UPDATE ON public.organisation_sequences
    FOR EACH ROW
    EXECUTE FUNCTION public.update_organisation_sequences_updated_at();

