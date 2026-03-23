-- Create the 'trips' table
CREATE TABLE public.trips (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organisatie_id UUID REFERENCES public.organisaties(id) ON DELETE CASCADE NOT NULL,
    reisnaam TEXT NOT NULL,
    reiscode TEXT UNIQUE NOT NULL,
    aantal_dagen INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'gepland', -- 'gepland', 'op_reis', 'gearchiveerd'
    startdatum DATE NOT NULL,
    einddatum DATE NOT NULL,
    beschrijving TEXT,
    groepen_count INTEGER DEFAULT 0,
    pelgrims_count INTEGER DEFAULT 0,
    begeleiders_info TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

-- Add comments for documentation
COMMENT ON TABLE public.trips IS 'Table to store information about trips/reizen managed by organisations.';
COMMENT ON COLUMN public.trips.organisatie_id IS 'Foreign key to the organisations table, linking a trip to its managing organisation.';
COMMENT ON COLUMN public.trips.reisnaam IS 'Name of the trip.';
COMMENT ON COLUMN public.trips.reiscode IS 'Unique code for the trip.';
COMMENT ON COLUMN public.trips.aantal_dagen IS 'Number of days the trip lasts.';
COMMENT ON COLUMN public.trips.status IS 'Current status of the trip (e.g., gepland, op_reis, gearchiveerd).';
COMMENT ON COLUMN public.trips.startdatum IS 'Start date of the trip.';
COMMENT ON COLUMN public.trips.einddatum IS 'End date of the trip.';
COMMENT ON COLUMN public.trips.beschrijving IS 'Detailed description of the trip.';
COMMENT ON COLUMN public.trips.groepen_count IS 'Number of groups associated with this trip.';
COMMENT ON COLUMN public.trips.pelgrims_count IS 'Number of pilgrims associated with this trip.';
COMMENT ON COLUMN public.trips.begeleiders_info IS 'Summary information about guides assigned to the trip.';

-- Enable Row Level Security (RLS)
ALTER TABLE public.trips ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
-- Organisators can view trips belonging to their organisation
CREATE POLICY "Organisators can view their organisation's trips" ON public.trips
FOR SELECT USING (
    EXISTS (
        SELECT 1
        FROM public.users
        WHERE users.auth_user_id = auth.uid()
        AND users.organisatie_id = trips.organisatie_id
        AND users.role = 'organisator'
    )
);

-- Organisators can create trips for their organisation
CREATE POLICY "Organisators can create trips for their organisation" ON public.trips
FOR INSERT WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.users
        WHERE users.auth_user_id = auth.uid()
        AND users.organisatie_id = trips.organisatie_id
        AND users.role = 'organisator'
    )
);

-- Organisators can update trips belonging to their organisation
CREATE POLICY "Organisators can update their organisation's trips" ON public.trips
FOR UPDATE USING (
    EXISTS (
        SELECT 1
        FROM public.users
        WHERE users.auth_user_id = auth.uid()
        AND users.organisatie_id = trips.organisatie_id
        AND users.role = 'organisator'
    )
) WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.users
        WHERE users.auth_user_id = auth.uid()
        AND users.organisatie_id = trips.organisatie_id
        AND users.role = 'organisator'
    )
);

-- Organisators can delete trips belonging to their organisation
CREATE POLICY "Organisators can delete their organisation's trips" ON public.trips
FOR DELETE USING (
    EXISTS (
        SELECT 1
        FROM public.users
        WHERE users.auth_user_id = auth.uid()
        AND users.organisatie_id = trips.organisatie_id
        AND users.role = 'organisator'
    )
);

-- Set up trigger for updated_at column
CREATE OR REPLACE FUNCTION public.set_updated_at_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER set_trips_updated_at
BEFORE UPDATE ON public.trips
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at_timestamp();
