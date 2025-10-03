-- Fix RLS policies for organization_subscriptions table to allow organisators to view their own organization's subscription data
-- This will resolve the issue where organisators cannot see start and end dates

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Users can view organization subscriptions" ON public.organization_subscriptions;
DROP POLICY IF EXISTS "Admins can manage organization subscriptions" ON public.organization_subscriptions;

-- Create policy for users to view organization subscriptions
CREATE POLICY "Users can view organization subscriptions" ON public.organization_subscriptions
    FOR SELECT USING (
        -- Admins can view all
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE auth_user_id = auth.uid() 
            AND role = 'admin' 
            AND status = 'actief'
        )
        OR
        -- Organisators can view their own organization's subscription
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE auth_user_id = auth.uid() 
            AND organisatie_id = organization_subscriptions.organisatie_id
            AND status = 'actief'
        )
    );

-- Create policy for admins to manage organization subscriptions
CREATE POLICY "Admins can manage organization subscriptions" ON public.organization_subscriptions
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
WHERE tablename = 'organization_subscriptions'
ORDER BY policyname;
