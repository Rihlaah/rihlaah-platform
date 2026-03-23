-- ============================================
-- Create Room Management Tables
-- ============================================
-- This script creates the necessary tables for room availability and assignment
-- in the Rihlaah application.

-- ============================================
-- 1. Create room_availability table
-- ============================================

CREATE TABLE IF NOT EXISTS public.room_availability (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    accommodation_id UUID NOT NULL REFERENCES public.trip_accommodations(id) ON DELETE CASCADE,
    room_number VARCHAR(20) NOT NULL,
    room_type VARCHAR(50) NOT NULL, -- e.g., 'Single', 'Double', 'Triple', 'Quad'
    max_occupancy INTEGER NOT NULL DEFAULT 1,
    is_available BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Ensure unique room numbers per accommodation
    UNIQUE(accommodation_id, room_number)
);

-- ============================================
-- 2. Create room_assignments table
-- ============================================

CREATE TABLE IF NOT EXISTS public.room_assignments (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    room_availability_id UUID NOT NULL REFERENCES public.room_availability(id) ON DELETE CASCADE,
    pilgrim_id UUID NOT NULL REFERENCES public.pilgrims(id) ON DELETE CASCADE,
    assigned_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    assigned_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    
    -- Ensure a pilgrim can only be assigned to one room per accommodation
    UNIQUE(pilgrim_id, room_availability_id)
);

-- ============================================
-- 3. Add indexes for performance
-- ============================================

CREATE INDEX IF NOT EXISTS idx_room_availability_accommodation_id ON public.room_availability(accommodation_id);
CREATE INDEX IF NOT EXISTS idx_room_availability_room_number ON public.room_availability(room_number);
CREATE INDEX IF NOT EXISTS idx_room_assignments_room_availability_id ON public.room_assignments(room_availability_id);
CREATE INDEX IF NOT EXISTS idx_room_assignments_pilgrim_id ON public.room_assignments(pilgrim_id);

-- ============================================
-- 4. Add RLS policies
-- ============================================

-- Enable RLS
ALTER TABLE public.room_availability ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_assignments ENABLE ROW LEVEL SECURITY;

-- Room availability policies
CREATE POLICY "Organisators can view room availability for their trips" ON public.room_availability
    FOR SELECT USING (
        accommodation_id IN (
            SELECT ta.id FROM public.trip_accommodations ta
            JOIN public.trips t ON ta.trip_id = t.id
            JOIN public.users u ON t.organisatie_id = u.organisatie_id
            WHERE u.id = auth.uid() AND u.role = 'organisator'
        )
    );

CREATE POLICY "Organisators can insert room availability for their trips" ON public.room_availability
    FOR INSERT WITH CHECK (
        accommodation_id IN (
            SELECT ta.id FROM public.trip_accommodations ta
            JOIN public.trips t ON ta.trip_id = t.id
            JOIN public.users u ON t.organisatie_id = u.organisatie_id
            WHERE u.id = auth.uid() AND u.role = 'organisator'
        )
    );

CREATE POLICY "Organisators can update room availability for their trips" ON public.room_availability
    FOR UPDATE USING (
        accommodation_id IN (
            SELECT ta.id FROM public.trip_accommodations ta
            JOIN public.trips t ON ta.trip_id = t.id
            JOIN public.users u ON t.organisatie_id = u.organisatie_id
            WHERE u.id = auth.uid() AND u.role = 'organisator'
        )
    );

CREATE POLICY "Organisators can delete room availability for their trips" ON public.room_availability
    FOR DELETE USING (
        accommodation_id IN (
            SELECT ta.id FROM public.trip_accommodations ta
            JOIN public.trips t ON ta.trip_id = t.id
            JOIN public.users u ON t.organisatie_id = u.organisatie_id
            WHERE u.id = auth.uid() AND u.role = 'organisator'
        )
    );

-- Room assignments policies
CREATE POLICY "Organisators can view room assignments for their trips" ON public.room_assignments
    FOR SELECT USING (
        room_availability_id IN (
            SELECT ra.id FROM public.room_availability ra
            JOIN public.trip_accommodations ta ON ra.accommodation_id = ta.id
            JOIN public.trips t ON ta.trip_id = t.id
            JOIN public.users u ON t.organisatie_id = u.organisatie_id
            WHERE u.id = auth.uid() AND u.role = 'organisator'
        )
    );

CREATE POLICY "Organisators can insert room assignments for their trips" ON public.room_assignments
    FOR INSERT WITH CHECK (
        room_availability_id IN (
            SELECT ra.id FROM public.room_availability ra
            JOIN public.trip_accommodations ta ON ra.accommodation_id = ta.id
            JOIN public.trips t ON ta.trip_id = t.id
            JOIN public.users u ON t.organisatie_id = u.organisatie_id
            WHERE u.id = auth.uid() AND u.role = 'organisator'
        )
    );

CREATE POLICY "Organisators can update room assignments for their trips" ON public.room_assignments
    FOR UPDATE USING (
        room_availability_id IN (
            SELECT ra.id FROM public.room_availability ra
            JOIN public.trip_accommodations ta ON ra.accommodation_id = ta.id
            JOIN public.trips t ON ta.trip_id = t.id
            JOIN public.users u ON t.organisatie_id = u.organisatie_id
            WHERE u.id = auth.uid() AND u.role = 'organisator'
        )
    );

CREATE POLICY "Organisators can delete room assignments for their trips" ON public.room_assignments
    FOR DELETE USING (
        room_availability_id IN (
            SELECT ra.id FROM public.room_availability ra
            JOIN public.trip_accommodations ta ON ra.accommodation_id = ta.id
            JOIN public.trips t ON ta.trip_id = t.id
            JOIN public.users u ON t.organisatie_id = u.organisatie_id
            WHERE u.id = auth.uid() AND u.role = 'organisator'
        )
    );

-- Admin policies
CREATE POLICY "Admins can view all room availability" ON public.room_availability
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.users u
            WHERE u.id = auth.uid() AND u.role = 'admin'
        )
    );

CREATE POLICY "Admins can manage all room availability" ON public.room_availability
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.users u
            WHERE u.id = auth.uid() AND u.role = 'admin'
        )
    );

CREATE POLICY "Admins can view all room assignments" ON public.room_assignments
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.users u
            WHERE u.id = auth.uid() AND u.role = 'admin'
        )
    );

CREATE POLICY "Admins can manage all room assignments" ON public.room_assignments
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.users u
            WHERE u.id = auth.uid() AND u.role = 'admin'
        )
    );

-- ============================================
-- 5. Add comments for documentation
-- ============================================

COMMENT ON TABLE public.room_availability IS 'Table to store room availability information for accommodations';
COMMENT ON COLUMN public.room_availability.accommodation_id IS 'Foreign key to trip_accommodations table';
COMMENT ON COLUMN public.room_availability.room_number IS 'Room number or identifier';
COMMENT ON COLUMN public.room_availability.room_type IS 'Type of room (Single, Double, Triple, Quad)';
COMMENT ON COLUMN public.room_availability.max_occupancy IS 'Maximum number of people that can stay in this room';

COMMENT ON TABLE public.room_assignments IS 'Table to store room assignments for pilgrims';
COMMENT ON COLUMN public.room_assignments.room_availability_id IS 'Foreign key to room_availability table';
COMMENT ON COLUMN public.room_assignments.pilgrim_id IS 'Foreign key to pilgrims table';
COMMENT ON COLUMN public.room_assignments.assigned_by IS 'User who made the assignment';
