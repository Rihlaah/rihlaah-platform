-- ============================================
-- Create Room Type Counts Table
-- ============================================
-- This script creates a table to store room type counts per accommodation
-- instead of individual room records

-- ============================================
-- 1. Create room_type_counts table
-- ============================================

CREATE TABLE IF NOT EXISTS public.room_type_counts (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    accommodation_id UUID NOT NULL REFERENCES public.trip_accommodations(id) ON DELETE CASCADE,
    room_type VARCHAR(50) NOT NULL, -- e.g., '2-persoons', '3-persoons', '4-persoons'
    count INTEGER NOT NULL DEFAULT 0,
    remarks TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Ensure unique room types per accommodation
    UNIQUE(accommodation_id, room_type)
);

-- ============================================
-- 2. Add indexes for performance
-- ============================================

CREATE INDEX IF NOT EXISTS idx_room_type_counts_accommodation_id ON public.room_type_counts(accommodation_id);
CREATE INDEX IF NOT EXISTS idx_room_type_counts_room_type ON public.room_type_counts(room_type);

-- ============================================
-- 3. Add RLS policies
-- ============================================

-- Enable RLS
ALTER TABLE public.room_type_counts ENABLE ROW LEVEL SECURITY;

-- Room type counts policies for organisators
CREATE POLICY "Organisators can view room type counts for their trips" ON public.room_type_counts
    FOR SELECT USING (
        accommodation_id IN (
            SELECT ta.id FROM public.trip_accommodations ta
            JOIN public.trips t ON ta.trip_id = t.id
            JOIN public.users u ON t.organisatie_id = u.organisatie_id
            WHERE u.auth_user_id = auth.uid() AND u.role = 'organisator'
        )
    );

CREATE POLICY "Organisators can insert room type counts for their trips" ON public.room_type_counts
    FOR INSERT WITH CHECK (
        accommodation_id IN (
            SELECT ta.id FROM public.trip_accommodations ta
            JOIN public.trips t ON ta.trip_id = t.id
            JOIN public.users u ON t.organisatie_id = u.organisatie_id
            WHERE u.auth_user_id = auth.uid() AND u.role = 'organisator'
        )
    );

CREATE POLICY "Organisators can update room type counts for their trips" ON public.room_type_counts
    FOR UPDATE USING (
        accommodation_id IN (
            SELECT ta.id FROM public.trip_accommodations ta
            JOIN public.trips t ON ta.trip_id = t.id
            JOIN public.users u ON t.organisatie_id = u.organisatie_id
            WHERE u.auth_user_id = auth.uid() AND u.role = 'organisator'
        )
    );

CREATE POLICY "Organisators can delete room type counts for their trips" ON public.room_type_counts
    FOR DELETE USING (
        accommodation_id IN (
            SELECT ta.id FROM public.trip_accommodations ta
            JOIN public.trips t ON ta.trip_id = t.id
            JOIN public.users u ON t.organisatie_id = u.organisatie_id
            WHERE u.auth_user_id = auth.uid() AND u.role = 'organisator'
        )
    );

-- Admin policies
CREATE POLICY "Admins can view all room type counts" ON public.room_type_counts
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.users u
            WHERE u.auth_user_id = auth.uid() AND u.role = 'admin'
        )
    );

CREATE POLICY "Admins can manage all room type counts" ON public.room_type_counts
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.users u
            WHERE u.auth_user_id = auth.uid() AND u.role = 'admin'
        )
    );

-- ============================================
-- 4. Add comments for documentation
-- ============================================

COMMENT ON TABLE public.room_type_counts IS 'Table to store room type counts per accommodation';
COMMENT ON COLUMN public.room_type_counts.accommodation_id IS 'Foreign key to trip_accommodations table';
COMMENT ON COLUMN public.room_type_counts.room_type IS 'Type of room (2-persoons, 3-persoons, 4-persoons)';
COMMENT ON COLUMN public.room_type_counts.count IS 'Number of rooms of this type available';
COMMENT ON COLUMN public.room_type_counts.remarks IS 'Optional remarks for this room type';
