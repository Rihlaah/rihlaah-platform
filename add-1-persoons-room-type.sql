-- ============================================
-- Add '1-persoons' room type support
-- ============================================
-- This script updates the database constraint to allow '1-persoons' 
-- as a valid room type in the trip_pilgrims table

-- Drop the existing constraint
ALTER TABLE public.trip_pilgrims 
DROP CONSTRAINT IF EXISTS trip_pilgrims_room_type_booked_check;

-- Add the updated constraint with '1-persoons' included
ALTER TABLE public.trip_pilgrims 
ADD CONSTRAINT trip_pilgrims_room_type_booked_check 
CHECK (room_type_booked IN ('1-persoons', '2-persoons', '3-persoons', '4-persoons'));

-- Update the comment to reflect the new room type
COMMENT ON COLUMN public.trip_pilgrims.room_type_booked IS 'The room type booked by this pilgrim (1-persoons, 2-persoons, 3-persoons, 4-persoons)';

