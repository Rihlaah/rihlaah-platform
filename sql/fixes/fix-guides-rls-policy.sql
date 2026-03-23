-- Fix RLS policies for guides table to allow organisators to manage their guides
-- This allows organisators to create, update, and manage guides within their organization

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Organisators can view their guides" ON public.guides;
DROP POLICY IF EXISTS "Organisators can manage their guides" ON public.guides;
DROP POLICY IF EXISTS "Organisators can insert their guides" ON public.guides;
DROP POLICY IF EXISTS "Organisators can update their guides" ON public.guides;
DROP POLICY IF EXISTS "Organisators can delete their guides" ON public.guides;
DROP POLICY IF EXISTS "Admins can manage all guides" ON public.guides;

-- Create new policies for organisators to manage guides
CREATE POLICY "Organisators can view their guides" ON public.guides
    FOR SELECT USING (
        organisatie_id IN (
            SELECT organisatie_id FROM public.users
            WHERE auth_user_id = auth.uid() AND role = 'organisator' AND status = 'actief'
        )
    );

CREATE POLICY "Organisators can insert their guides" ON public.guides
    FOR INSERT WITH CHECK (
        organisatie_id IN (
            SELECT organisatie_id FROM public.users
            WHERE auth_user_id = auth.uid() AND role = 'organisator' AND status = 'actief'
        )
    );

CREATE POLICY "Organisators can update their guides" ON public.guides
    FOR UPDATE USING (
        organisatie_id IN (
            SELECT organisatie_id FROM public.users
            WHERE auth_user_id = auth.uid() AND role = 'organisator' AND status = 'actief'
        )
    ) WITH CHECK (
        organisatie_id IN (
            SELECT organisatie_id FROM public.users
            WHERE auth_user_id = auth.uid() AND role = 'organisator' AND status = 'actief'
        )
    );

CREATE POLICY "Organisators can delete their guides" ON public.guides
    FOR DELETE USING (
        organisatie_id IN (
            SELECT organisatie_id FROM public.users
            WHERE auth_user_id = auth.uid() AND role = 'organisator' AND status = 'actief'
        )
    );

-- Also ensure admins can manage all guides
CREATE POLICY "Admins can manage all guides" ON public.guides
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.users
            WHERE auth_user_id = auth.uid() AND role = 'admin' AND status = 'actief'
        )
    ) WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.users
            WHERE auth_user_id = auth.uid() AND role = 'admin' AND status = 'actief'
        )
    );
