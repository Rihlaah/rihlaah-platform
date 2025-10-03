-- Fix RLS policy for organisaties table to allow organisators to read their own organisation data
-- This will resolve the HTTP 406 error when organisators try to access their organisation data

-- Drop existing policy if it exists
DROP POLICY IF EXISTS "Organisators can view their own organisation" ON public.organisaties;

-- Create new policy for organisators to view their own organisation
CREATE POLICY "Organisators can view their own organisation" ON public.organisaties
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE auth_user_id = auth.uid() 
            AND role = 'organisator'
            AND organisatie_id = organisaties.id
        )
    );

-- Also allow organisators to update their own organisation (for future use)
DROP POLICY IF EXISTS "Organisators can update their own organisation" ON public.organisaties;

CREATE POLICY "Organisators can update their own organisation" ON public.organisaties
    FOR UPDATE USING (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE auth_user_id = auth.uid() 
            AND role = 'organisator'
            AND organisatie_id = organisaties.id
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
WHERE tablename = 'organisaties'
ORDER BY policyname;
