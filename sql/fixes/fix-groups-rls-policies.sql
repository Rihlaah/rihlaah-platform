-- Fix RLS policies for groups table to allow organisators to manage groups
-- This script ensures organisators can create, view, update, and delete groups

-- First, let's see the current policies
SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies 
WHERE tablename = 'groups';

-- Drop existing policies if they exist (to avoid conflicts)
DROP POLICY IF EXISTS "Organisators can view groups for their trips" ON public.groups;
DROP POLICY IF EXISTS "Organisators can create groups for their trips" ON public.groups;
DROP POLICY IF EXISTS "Organisators can update groups for their trips" ON public.groups;
DROP POLICY IF EXISTS "Organisators can delete groups for their trips" ON public.groups;

-- Create comprehensive RLS policies for organisators
-- 1. SELECT policy - organisators can view groups for their trips
CREATE POLICY "Organisators can view groups for their trips" ON public.groups
    FOR SELECT USING (
        trip_id IN (
            SELECT t.id FROM public.trips t
            WHERE t.organisatie_id IN (
                SELECT organisatie_id FROM public.users 
                WHERE auth_user_id = auth.uid() AND role = 'organisator'
            )
        )
    );

-- 2. INSERT policy - organisators can create groups for their trips
CREATE POLICY "Organisators can create groups for their trips" ON public.groups
    FOR INSERT WITH CHECK (
        trip_id IN (
            SELECT t.id FROM public.trips t
            WHERE t.organisatie_id IN (
                SELECT organisatie_id FROM public.users 
                WHERE auth_user_id = auth.uid() AND role = 'organisator'
            )
        )
    );

-- 3. UPDATE policy - organisators can update groups for their trips
CREATE POLICY "Organisators can update groups for their trips" ON public.groups
    FOR UPDATE USING (
        trip_id IN (
            SELECT t.id FROM public.trips t
            WHERE t.organisatie_id IN (
                SELECT organisatie_id FROM public.users 
                WHERE auth_user_id = auth.uid() AND role = 'organisator'
            )
        )
    ) WITH CHECK (
        trip_id IN (
            SELECT t.id FROM public.trips t
            WHERE t.organisatie_id IN (
                SELECT organisatie_id FROM public.users 
                WHERE auth_user_id = auth.uid() AND role = 'organisator'
            )
        )
    );

-- 4. DELETE policy - organisators can delete groups for their trips
CREATE POLICY "Organisators can delete groups for their trips" ON public.groups
    FOR DELETE USING (
        trip_id IN (
            SELECT t.id FROM public.trips t
            WHERE t.organisatie_id IN (
                SELECT organisatie_id FROM public.users 
                WHERE auth_user_id = auth.uid() AND role = 'organisator'
            )
        )
    );

-- Also add admin policies for full access (if they don't exist)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'groups' 
        AND policyname = 'Admins can do everything with groups'
    ) THEN
        CREATE POLICY "Admins can do everything with groups" ON public.groups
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
    END IF;
END $$;

-- Now fix group_pilgrims table policies
-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Organisators can view group pilgrim assignments" ON public.group_pilgrims;
DROP POLICY IF EXISTS "Organisators can create group pilgrim assignments" ON public.group_pilgrims;
DROP POLICY IF EXISTS "Organisators can update group pilgrim assignments" ON public.group_pilgrims;
DROP POLICY IF EXISTS "Organisators can delete group pilgrim assignments" ON public.group_pilgrims;

-- Create policies for group_pilgrims table
CREATE POLICY "Organisators can view group pilgrim assignments" ON public.group_pilgrims
    FOR SELECT USING (
        group_id IN (
            SELECT g.id FROM public.groups g
            JOIN public.trips t ON g.trip_id = t.id
            WHERE t.organisatie_id IN (
                SELECT organisatie_id FROM public.users 
                WHERE auth_user_id = auth.uid() AND role = 'organisator'
            )
        )
    );

CREATE POLICY "Organisators can create group pilgrim assignments" ON public.group_pilgrims
    FOR INSERT WITH CHECK (
        group_id IN (
            SELECT g.id FROM public.groups g
            JOIN public.trips t ON g.trip_id = t.id
            WHERE t.organisatie_id IN (
                SELECT organisatie_id FROM public.users 
                WHERE auth_user_id = auth.uid() AND role = 'organisator'
            )
        )
    );

CREATE POLICY "Organisators can update group pilgrim assignments" ON public.group_pilgrims
    FOR UPDATE USING (
        group_id IN (
            SELECT g.id FROM public.groups g
            JOIN public.trips t ON g.trip_id = t.id
            WHERE t.organisatie_id IN (
                SELECT organisatie_id FROM public.users 
                WHERE auth_user_id = auth.uid() AND role = 'organisator'
            )
        )
    ) WITH CHECK (
        group_id IN (
            SELECT g.id FROM public.groups g
            JOIN public.trips t ON g.trip_id = t.id
            WHERE t.organisatie_id IN (
                SELECT organisatie_id FROM public.users 
                WHERE auth_user_id = auth.uid() AND role = 'organisator'
            )
        )
    );

CREATE POLICY "Organisators can delete group pilgrim assignments" ON public.group_pilgrims
    FOR DELETE USING (
        group_id IN (
            SELECT g.id FROM public.groups g
            JOIN public.trips t ON g.trip_id = t.id
            WHERE t.organisatie_id IN (
                SELECT organisatie_id FROM public.users 
                WHERE auth_user_id = auth.uid() AND role = 'organisator'
            )
        )
    );

-- Admin policies for group_pilgrims (if they don't exist)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'group_pilgrims' 
        AND policyname = 'Admins can do everything with group pilgrim assignments'
    ) THEN
        CREATE POLICY "Admins can do everything with group pilgrim assignments" ON public.group_pilgrims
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
    END IF;
END $$;

-- Verify the policies were created
SELECT schemaname, tablename, policyname, permissive, roles, cmd
FROM pg_policies 
WHERE tablename IN ('groups', 'group_pilgrims')
ORDER BY tablename, policyname;
