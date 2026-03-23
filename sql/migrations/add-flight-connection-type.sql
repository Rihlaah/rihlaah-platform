-- Add connection_type column to trip_flights table to distinguish between direct and connecting flights
ALTER TABLE public.trip_flights ADD COLUMN IF NOT EXISTS connection_type TEXT DEFAULT 'direct' CHECK (connection_type IN ('direct', 'met_overstap'));
