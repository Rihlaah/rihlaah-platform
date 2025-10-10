-- ============================================
-- Fix Room Management RLS Policies
-- ============================================
-- This script fixes the RLS policies for room management tables
-- to properly match auth.uid() with users.auth_user_id

-- ============================================
-- 1. Drop existing policies
-- ============================================

-- Drop room_availability policies
DROP POLICY IF EXISTS "Organisators can view room availability for their trips" ON public.room_availability;
DROP POLICY IF EXISTS "Organisators can insert room availability for their trips" ON public.room_availability;
DROP POLICY IF EXISTS "Organisators can update room availability for their trips" ON public.room_availability;
DROP POLICY IF EXISTS "Organisators can delete room availability for their trips" ON public.room_availability;
DROP POLICY IF EXISTS "Admins can view all room availability" ON public.room_availability;
DROP POLICY IF EXISTS "Admins can manage all room availability" ON public.room_availability;

-- Drop room_assignments policies
DROP POLICY IF EXISTS "Organisators can view room assignments for their trips" ON public.room_assignments;
DROP POLICY IF EXISTS "Organisators can insert room assignments for their trips" ON public.room_assignments;
DROP POLICY IF EXISTS "Organisators can update room assignments for their trips" ON public.room_assignments;
DROP POLICY IF EXISTS "Organisators can delete room assignments for their trips" ON public.room_assignments;
DROP POLICY IF EXISTS "Admins can view all room assignments" ON public.room_assignments;
DROP POLICY IF EXISTS "Admins can manage all room assignments" ON public.room_assignments;

-- ============================================
-- 2. Create corrected policies
-- ============================================

-- Room availability policies for organisators
CREATE POLICY "Organisators can view room availability for their trips" ON public.room_availability
    FOR SELECT USING (
        accommodation_id IN (
            SELECT ta.id FROM public.trip_accommodations ta
            JOIN public.trips t ON ta.trip_id = t.id
            JOIN public.users u ON t.organisatie_id = u.organisatie_id
            WHERE u.auth_user_id = auth.uid() AND u.role = 'organisator'
        )
    );

CREATE POLICY "Organisators can insert room availability for their trips" ON public.room_availability
    FOR INSERT WITH CHECK (
        accommodation_id IN (
            SELECT ta.id FROM public.trip_accommodations ta
            JOIN public.trips t ON ta.trip_id = t.id
            JOIN public.users u ON t.organisatie_id = u.organisatie_id
            WHERE u.auth_user_id = auth.uid() AND u.role = 'organisator'
        )
    );

CREATE POLICY "Organisators can update room availability for their trips" ON public.room_availability
    FOR UPDATE USING (
        accommodation_id IN (
            SELECT ta.id FROM public.trip_accommodations ta
            JOIN public.trips t ON ta.trip_id = t.id
            JOIN public.users u ON t.organisatie_id = u.organisatie_id
            WHERE u.auth_user_id = auth.uid() AND u.role = 'organisator'
        )
    );

CREATE POLICY "Organisators can delete room availability for their trips" ON public.room_availability
    FOR DELETE USING (
        accommodation_id IN (
            SELECT ta.id FROM public.trip_accommodations ta
            JOIN public.trips t ON ta.trip_id = t.id
            JOIN public.users u ON t.organisatie_id = u.organisatie_id
            WHERE u.auth_user_id = auth.uid() AND u.role = 'organisator'
        )
    );

-- Room assignments policies for organisators
CREATE POLICY "Organisators can view room assignments for their trips" ON public.room_assignments
    FOR SELECT USING (
        room_availability_id IN (
            SELECT ra.id FROM public.room_availability ra
            JOIN public.trip_accommodations ta ON ra.accommodation_id = ta.id
            JOIN public.trips t ON ta.trip_id = t.id
            JOIN public.users u ON t.organisatie_id = u.organisatie_id
            WHERE u.auth_user_id = auth.uid() AND u.role = 'organisator'
        )
    );

CREATE POLICY "Organisators can insert room assignments for their trips" ON public.room_assignments
    FOR INSERT WITH CHECK (
        room_availability_id IN (
            SELECT ra.id FROM public.room_availability ra
            JOIN public.trip_accommodations ta ON ra.accommodation_id = ta.id
            JOIN public.trips t ON ta.trip_id = t.id
            JOIN public.users u ON t.organisatie_id = u.organisatie_id
            WHERE u.auth_user_id = auth.uid() AND u.role = 'organisator'
        )
    );

CREATE POLICY "Organisators can update room assignments for their trips" ON public.room_assignments
    FOR UPDATE USING (
        room_availability_id IN (
            SELECT ra.id FROM public.room_availability ra
            JOIN public.trip_accommodations ta ON ra.accommodation_id = ta.id
            JOIN public.trips t ON ta.trip_id = t.id
            JOIN public.users u ON t.organisatie_id = u.organisatie_id
            WHERE u.auth_user_id = auth.uid() AND u.role = 'organisator'
        )
    );

CREATE POLICY "Organisators can delete room assignments for their trips" ON public.room_assignments
    FOR DELETE USING (
        room_availability_id IN (
            SELECT ra.id FROM public.room_availability ra
            JOIN public.trip_accommodations ta ON ra.accommodation_id = ta.id
            JOIN public.trips t ON ta.trip_id = t.id
            JOIN public.users u ON t.organisatie_id = u.organisatie_id
            WHERE u.auth_user_id = auth.uid() AND u.role = 'organisator'
        )
    );

-- Admin policies
CREATE POLICY "Admins can view all room availability" ON public.room_availability
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.users u
            WHERE u.auth_user_id = auth.uid() AND u.role = 'admin'
        )
    );

CREATE POLICY "Admins can manage all room availability" ON public.room_availability
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.users u
            WHERE u.auth_user_id = auth.uid() AND u.role = 'admin'
        )
    );

CREATE POLICY "Admins can view all room assignments" ON public.room_assignments
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.users u
            WHERE u.auth_user_id = auth.uid() AND u.role = 'admin'
        )
    );

CREATE POLICY "Admins can manage all room assignments" ON public.room_assignments
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.users u
            WHERE u.auth_user_id = auth.uid() AND u.role = 'admin'
        )
    );
