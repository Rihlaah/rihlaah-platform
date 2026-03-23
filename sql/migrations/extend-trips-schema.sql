-- Extend trips table with additional fields for detailed trip information

-- Add new columns to trips table
ALTER TABLE public.trips ADD COLUMN IF NOT EXISTS begeleider_id UUID REFERENCES public.guides(id);
ALTER TABLE public.trips ADD COLUMN IF NOT EXISTS aantal_steden INTEGER DEFAULT 2;

-- Create flights table
CREATE TABLE IF NOT EXISTS public.trip_flights (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trip_id UUID REFERENCES public.trips(id) ON DELETE CASCADE NOT NULL,
    flight_type TEXT NOT NULL, -- 'heen' or 'terug'
    airline TEXT NOT NULL,
    flight_number TEXT NOT NULL,
    departure_time TIME NOT NULL,
    departure_airport TEXT NOT NULL,
    arrival_airport TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

-- Create accommodations table
CREATE TABLE IF NOT EXISTS public.trip_accommodations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trip_id UUID REFERENCES public.trips(id) ON DELETE CASCADE NOT NULL,
    city TEXT NOT NULL,
    hotel_name TEXT NOT NULL,
    check_in_date DATE NOT NULL,
    check_out_date DATE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

-- Create transport table
CREATE TABLE IF NOT EXISTS public.trip_transport (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trip_id UUID REFERENCES public.trips(id) ON DELETE CASCADE NOT NULL,
    route_name TEXT NOT NULL, -- e.g., "Luchthaven aankomst > Hotel stad 1"
    transport_type TEXT NOT NULL, -- e.g., "Bus", "Trein"
    transport_date DATE NOT NULL,
    transport_time TIME NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

-- Enable RLS for new tables
ALTER TABLE public.trip_flights ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_accommodations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_transport ENABLE ROW LEVEL SECURITY;

-- Create RLS policies for trip_flights
CREATE POLICY "Organisators can view their organisation's trip flights" ON public.trip_flights
FOR SELECT USING (
    EXISTS (
        SELECT 1
        FROM public.trips
        JOIN public.users ON users.organisatie_id = trips.organisatie_id
        WHERE trips.id = trip_flights.trip_id
        AND users.auth_user_id = auth.uid()
        AND users.role = 'organisator'
    )
);

CREATE POLICY "Organisators can create flights for their organisation's trips" ON public.trip_flights
FOR INSERT WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.trips
        JOIN public.users ON users.organisatie_id = trips.organisatie_id
        WHERE trips.id = trip_flights.trip_id
        AND users.auth_user_id = auth.uid()
        AND users.role = 'organisator'
    )
);

CREATE POLICY "Organisators can update flights for their organisation's trips" ON public.trip_flights
FOR UPDATE USING (
    EXISTS (
        SELECT 1
        FROM public.trips
        JOIN public.users ON users.organisatie_id = trips.organisatie_id
        WHERE trips.id = trip_flights.trip_id
        AND users.auth_user_id = auth.uid()
        AND users.role = 'organisator'
    )
);

CREATE POLICY "Organisators can delete flights for their organisation's trips" ON public.trip_flights
FOR DELETE USING (
    EXISTS (
        SELECT 1
        FROM public.trips
        JOIN public.users ON users.organisatie_id = trips.organisatie_id
        WHERE trips.id = trip_flights.trip_id
        AND users.auth_user_id = auth.uid()
        AND users.role = 'organisator'
    )
);

-- Create RLS policies for trip_accommodations
CREATE POLICY "Organisators can view their organisation's trip accommodations" ON public.trip_accommodations
FOR SELECT USING (
    EXISTS (
        SELECT 1
        FROM public.trips
        JOIN public.users ON users.organisatie_id = trips.organisatie_id
        WHERE trips.id = trip_accommodations.trip_id
        AND users.auth_user_id = auth.uid()
        AND users.role = 'organisator'
    )
);

CREATE POLICY "Organisators can create accommodations for their organisation's trips" ON public.trip_accommodations
FOR INSERT WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.trips
        JOIN public.users ON users.organisatie_id = trips.organisatie_id
        WHERE trips.id = trip_accommodations.trip_id
        AND users.auth_user_id = auth.uid()
        AND users.role = 'organisator'
    )
);

CREATE POLICY "Organisators can update accommodations for their organisation's trips" ON public.trip_accommodations
FOR UPDATE USING (
    EXISTS (
        SELECT 1
        FROM public.trips
        JOIN public.users ON users.organisatie_id = trips.organisatie_id
        WHERE trips.id = trip_accommodations.trip_id
        AND users.auth_user_id = auth.uid()
        AND users.role = 'organisator'
    )
);

CREATE POLICY "Organisators can delete accommodations for their organisation's trips" ON public.trip_accommodations
FOR DELETE USING (
    EXISTS (
        SELECT 1
        FROM public.trips
        JOIN public.users ON users.organisatie_id = trips.organisatie_id
        WHERE trips.id = trip_accommodations.trip_id
        AND users.auth_user_id = auth.uid()
        AND users.role = 'organisator'
    )
);

-- Create RLS policies for trip_transport
CREATE POLICY "Organisators can view their organisation's trip transport" ON public.trip_transport
FOR SELECT USING (
    EXISTS (
        SELECT 1
        FROM public.trips
        JOIN public.users ON users.organisatie_id = trips.organisatie_id
        WHERE trips.id = trip_transport.trip_id
        AND users.auth_user_id = auth.uid()
        AND users.role = 'organisator'
    )
);

CREATE POLICY "Organisators can create transport for their organisation's trips" ON public.trip_transport
FOR INSERT WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.trips
        JOIN public.users ON users.organisatie_id = trips.organisatie_id
        WHERE trips.id = trip_transport.trip_id
        AND users.auth_user_id = auth.uid()
        AND users.role = 'organisator'
    )
);

CREATE POLICY "Organisators can update transport for their organisation's trips" ON public.trip_transport
FOR UPDATE USING (
    EXISTS (
        SELECT 1
        FROM public.trips
        JOIN public.users ON users.organisatie_id = trips.organisatie_id
        WHERE trips.id = trip_transport.trip_id
        AND users.auth_user_id = auth.uid()
        AND users.role = 'organisator'
    )
);

CREATE POLICY "Organisators can delete transport for their organisation's trips" ON public.trip_transport
FOR DELETE USING (
    EXISTS (
        SELECT 1
        FROM public.trips
        JOIN public.users ON users.organisatie_id = trips.organisatie_id
        WHERE trips.id = trip_transport.trip_id
        AND users.auth_user_id = auth.uid()
        AND users.role = 'organisator'
    )
);

-- Add triggers for updated_at columns
CREATE TRIGGER set_trip_flights_updated_at
BEFORE UPDATE ON public.trip_flights
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at_timestamp();

CREATE TRIGGER set_trip_accommodations_updated_at
BEFORE UPDATE ON public.trip_accommodations
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at_timestamp();

CREATE TRIGGER set_trip_transport_updated_at
BEFORE UPDATE ON public.trip_transport
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at_timestamp();
