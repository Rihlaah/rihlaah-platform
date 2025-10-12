-- ============================================
-- Add Room Assignment Fields to trip_pilgrims
-- ============================================
-- This script adds the necessary fields for automatic room assignment
-- based on booking information and preferences

-- Add new columns to trip_pilgrims table
ALTER TABLE public.trip_pilgrims 
ADD COLUMN IF NOT EXISTS booking_number VARCHAR(50),
ADD COLUMN IF NOT EXISTS co_bookers_together BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS room_type_booked VARCHAR(20) CHECK (room_type_booked IN ('2-persoons', '3-persoons', '4-persoons'));

-- Add gender_type to room_availability table for tracking room gender
ALTER TABLE public.room_availability 
ADD COLUMN IF NOT EXISTS gender_type VARCHAR(10) CHECK (gender_type IN ('Man', 'Vrouw', 'Gemengd'));

-- Add indexes for performance
CREATE INDEX IF NOT EXISTS idx_trip_pilgrims_booking_number ON public.trip_pilgrims(booking_number);
CREATE INDEX IF NOT EXISTS idx_trip_pilgrims_room_type_booked ON public.trip_pilgrims(room_type_booked);
CREATE INDEX IF NOT EXISTS idx_room_availability_gender_type ON public.room_availability(gender_type);

-- Add comments
COMMENT ON COLUMN public.trip_pilgrims.booking_number IS 'Booking number linking co-bookers together';
COMMENT ON COLUMN public.trip_pilgrims.co_bookers_together IS 'Whether co-bookers should be placed together in rooms';
COMMENT ON COLUMN public.trip_pilgrims.room_type_booked IS 'The room type booked by this pilgrim (2-persoons, 3-persoons, 4-persoons)';
COMMENT ON COLUMN public.room_availability.gender_type IS 'Gender type of the room (Man, Vrouw, Gemengd)';

-- Update existing room_availability records to have default gender_type
UPDATE public.room_availability 
SET gender_type = 'Gemengd' 
WHERE gender_type IS NULL;
