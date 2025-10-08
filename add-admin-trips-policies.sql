-- ============================================
-- Add RLS policies for admins to access trips
-- ============================================

-- Admin can view all trips
CREATE POLICY "Admins can view all trips" ON public.trips
FOR SELECT USING (
    EXISTS (
        SELECT 1
        FROM public.users
        WHERE users.auth_user_id = auth.uid()
        AND users.role = 'admin'
    )
);

-- Admin can create trips for any organisation
CREATE POLICY "Admins can create trips" ON public.trips
FOR INSERT WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.users
        WHERE users.auth_user_id = auth.uid()
        AND users.role = 'admin'
    )
);

-- Admin can update any trip
CREATE POLICY "Admins can update trips" ON public.trips
FOR UPDATE USING (
    EXISTS (
        SELECT 1
        FROM public.users
        WHERE users.auth_user_id = auth.uid()
        AND users.role = 'admin'
    )
) WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.users
        WHERE users.auth_user_id = auth.uid()
        AND users.role = 'admin'
    )
);

-- Admin can delete any trip
CREATE POLICY "Admins can delete trips" ON public.trips
FOR DELETE USING (
    EXISTS (
        SELECT 1
        FROM public.users
        WHERE users.auth_user_id = auth.uid()
        AND users.role = 'admin'
    )
);

-- Verify policies
SELECT 
    schemaname,
    tablename,
    policyname,
    permissive,
    roles,
    cmd
FROM pg_policies
WHERE tablename = 'trips'
ORDER BY policyname;
