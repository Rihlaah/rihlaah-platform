-- ============================================
-- Add RLS policies for admins to access trip_accommodations
-- ============================================

-- Admin can view all trip accommodations
CREATE POLICY "Admins can view all trip accommodations" ON public.trip_accommodations
FOR SELECT USING (
    EXISTS (
        SELECT 1
        FROM public.users
        WHERE users.auth_user_id = auth.uid()
        AND users.role = 'admin'
    )
);

-- Admin can create accommodations for any trip
CREATE POLICY "Admins can create trip accommodations" ON public.trip_accommodations
FOR INSERT WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.users
        WHERE users.auth_user_id = auth.uid()
        AND users.role = 'admin'
    )
);

-- Admin can update any trip accommodation
CREATE POLICY "Admins can update trip accommodations" ON public.trip_accommodations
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

-- Admin can delete any trip accommodation
CREATE POLICY "Admins can delete trip accommodations" ON public.trip_accommodations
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
WHERE tablename = 'trip_accommodations'
ORDER BY policyname;
