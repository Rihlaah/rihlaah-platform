-- Add leg_order column to trip_flights table to support multi-leg flights
-- This allows tracking the order of flight segments within a trip (e.g., Amsterdam -> Istanbul -> Jeddah)

-- Voeg leg_order toe om de volgorde van vluchten vast te leggen
ALTER TABLE public.trip_flights 
ADD COLUMN IF NOT EXISTS leg_order INTEGER NOT NULL DEFAULT 1;

-- Maak een index voor snellere lookups op volgorde
CREATE INDEX IF NOT EXISTS idx_trip_flights_leg_order ON public.trip_flights(trip_id, flight_type, leg_order);

-- Zorg dat je binnen één reis en één type (heen/terug) geen dubbele volgordes hebt
-- Bijv: Je kunt niet twee keer "Vlucht 1" hebben voor de heenreis.
ALTER TABLE public.trip_flights
DROP CONSTRAINT IF EXISTS unique_leg_order_per_trip_type;

ALTER TABLE public.trip_flights
ADD CONSTRAINT unique_leg_order_per_trip_type UNIQUE (trip_id, flight_type, leg_order);

-- Comment toevoegen voor documentatie
COMMENT ON COLUMN public.trip_flights.leg_order IS 'Order of flight segment within a trip and flight type (1 = first segment, 2 = second segment, etc.)';
