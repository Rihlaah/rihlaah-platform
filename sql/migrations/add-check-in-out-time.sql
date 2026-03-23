-- Add check-in and check-out time fields to trip_accommodations table

-- Add new columns for check-in and check-out times
ALTER TABLE public.trip_accommodations 
ADD COLUMN IF NOT EXISTS check_in_time TIME,
ADD COLUMN IF NOT EXISTS check_out_time TIME;

-- Add comments for documentation
COMMENT ON COLUMN public.trip_accommodations.check_in_time IS 'Check-in time for the accommodation';
COMMENT ON COLUMN public.trip_accommodations.check_out_time IS 'Check-out time for the accommodation';

-- Update existing records to have default times (if needed)
-- You can uncomment and modify these if you want to set default times for existing records
-- UPDATE public.trip_accommodations SET check_in_time = '15:00' WHERE check_in_time IS NULL;
-- UPDATE public.trip_accommodations SET check_out_time = '11:00' WHERE check_out_time IS NULL;
