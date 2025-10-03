-- Fix RLS policies for organisators table to allow organisators to create new organisators
-- This will resolve the "new row violates row-level security policy for table 'organisators'" error

-- Enable Row Level Security for organisators table if not already enabled
ALTER TABLE IF EXISTS public.organisators ENABLE ROW LEVEL SECURITY;

-- Drop existing policies that might conflict
DROP POLICY IF EXISTS "Organisators can view organisators in their organisation" ON public.organisators;
DROP POLICY IF EXISTS "Organisators can create organisators in their organisation" ON public.organisators;
DROP POLICY IF EXISTS "Organisators can update organisators in their organisation" ON public.organisators;
DROP POLICY IF EXISTS "Admins can manage all organisators" ON public.organisators;

-- Policy for organisators to view organisators in their own organisation
CREATE POLICY "Organisators can view organisators in their organisation" ON public.organisators
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.users
            WHERE auth_user_id = auth.uid()
            AND role = 'organisator'
            AND status = 'actief'
            AND organisatie_id = organisators.organisatie_id
        )
    );

-- Policy for organisators to create organisators in their own organisation
CREATE POLICY "Organisators can create organisators in their organisation" ON public.organisators
    FOR INSERT WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.users
            WHERE auth_user_id = auth.uid()
            AND role = 'organisator'
            AND status = 'actief'
            AND organisatie_id = organisators.organisatie_id
        )
    );

-- Policy for organisators to update organisators in their own organisation
CREATE POLICY "Organisators can update organisators in their organisation" ON public.organisators
    FOR UPDATE USING (
        EXISTS (
            SELECT 1 FROM public.users
            WHERE auth_user_id = auth.uid()
            AND role = 'organisator'
            AND status = 'actief'
            AND organisatie_id = organisators.organisatie_id
        )
    ) WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.users
            WHERE auth_user_id = auth.uid()
            AND role = 'organisator'
            AND status = 'actief'
            AND organisatie_id = organisators.organisatie_id
        )
    );

-- Policy for admins to manage all organisators
CREATE POLICY "Admins can manage all organisators" ON public.organisators
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.users
            WHERE auth_user_id = auth.uid()
            AND role = 'admin'
            AND status = 'actief'
        )
    );

-- Verify the policies are created
SELECT 
    schemaname,
    tablename,
    policyname,
    permissive,
    roles,
    cmd,
    qual,
    with_check
FROM pg_policies 
WHERE tablename = 'organisators'
ORDER BY policyname;
