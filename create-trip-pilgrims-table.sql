-- Create trip_pilgrims junction table to link pilgrims to trips
CREATE TABLE IF NOT EXISTS public.trip_pilgrims (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trip_id UUID REFERENCES public.trips(id) ON DELETE CASCADE NOT NULL,
    pilgrim_id UUID REFERENCES public.pilgrims(id) ON DELETE CASCADE NOT NULL,
    groep_naam TEXT, -- Optional group assignment within the trip
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    UNIQUE(trip_id, pilgrim_id) -- Prevent duplicate entries
);

-- Enable RLS
ALTER TABLE public.trip_pilgrims ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Organisators can manage trip pilgrims for their own organization's trips
CREATE POLICY "Organisators can manage trip pilgrims for their trips"
ON public.trip_pilgrims
FOR ALL
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.trips t
        JOIN public.users u ON u.organisatie_id = t.organisatie_id
        WHERE t.id = trip_pilgrims.trip_id
        AND u.auth_user_id = auth.uid()
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.trips t
        JOIN public.users u ON u.organisatie_id = t.organisatie_id
        WHERE t.id = trip_pilgrims.trip_id
        AND u.auth_user_id = auth.uid()
    )
);

-- Add indexes for better performance
CREATE INDEX IF NOT EXISTS idx_trip_pilgrims_trip_id ON public.trip_pilgrims(trip_id);
CREATE INDEX IF NOT EXISTS idx_trip_pilgrims_pilgrim_id ON public.trip_pilgrims(pilgrim_id);

-- Add comment
COMMENT ON TABLE public.trip_pilgrims IS 'Junction table linking pilgrims to trips';

