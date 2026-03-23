-- Fix RLS policies for trips table to allow organisators to update trip settings
-- This script ensures organisators can update trip-specific settings like max_groepsgrootte

-- First, let's see the current policies
SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies 
WHERE tablename = 'trips';

-- Drop existing policies if they exist (to avoid conflicts)
DROP POLICY IF EXISTS "Organisators can view trips belonging to their organisation" ON public.trips;
DROP POLICY IF EXISTS "Organisators can create trips for their organisation" ON public.trips;
DROP POLICY IF EXISTS "Organisators can update trips belonging to their organisation" ON public.trips;
DROP POLICY IF EXISTS "Organisators can delete trips belonging to their organisation" ON public.trips;

-- Create comprehensive RLS policies for organisators
-- 1. SELECT policy - organisators can view their trips
CREATE POLICY "Organisators can view trips belonging to their organisation" ON public.trips
    FOR SELECT USING (
        organisatie_id IN (
            SELECT organisatie_id FROM public.users 
            WHERE auth_user_id = auth.uid() AND role = 'organisator'
        )
    );

-- 2. INSERT policy - organisators can create trips for their organisation
CREATE POLICY "Organisators can create trips for their organisation" ON public.trips
    FOR INSERT WITH CHECK (
        organisatie_id IN (
            SELECT organisatie_id FROM public.users 
            WHERE auth_user_id = auth.uid() AND role = 'organisator'
        )
    );

-- 3. UPDATE policy - organisators can update ALL fields of their trips
CREATE POLICY "Organisators can update trips belonging to their organisation" ON public.trips
    FOR UPDATE USING (
        organisatie_id IN (
            SELECT organisatie_id FROM public.users 
            WHERE auth_user_id = auth.uid() AND role = 'organisator'
        )
    ) WITH CHECK (
        organisatie_id IN (
            SELECT organisatie_id FROM public.users 
            WHERE auth_user_id = auth.uid() AND role = 'organisator'
        )
    );

-- 4. DELETE policy - organisators can delete their trips
CREATE POLICY "Organisators can delete trips belonging to their organisation" ON public.trips
    FOR DELETE USING (
        organisatie_id IN (
            SELECT organisatie_id FROM public.users 
            WHERE auth_user_id = auth.uid() AND role = 'organisator'
        )
    );

-- Also add admin policies for full access
CREATE POLICY "Admins can do everything with trips" ON public.trips
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE auth_user_id = auth.uid() AND role = 'admin'
        )
    ) WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE auth_user_id = auth.uid() AND role = 'admin'
        )
    );

-- Verify the policies were created
SELECT schemaname, tablename, policyname, permissive, roles, cmd
FROM pg_policies 
WHERE tablename = 'trips'
ORDER BY policyname;
