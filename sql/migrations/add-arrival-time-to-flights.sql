-- Add arrival_time column to trip_flights table
ALTER TABLE public.trip_flights ADD COLUMN IF NOT EXISTS arrival_time TIME;
