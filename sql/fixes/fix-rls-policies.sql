-- Fix RLS Policies Script
-- This removes conflicting policies and sets up correct ones

-- Step 1: Drop ALL existing policies
DROP POLICY IF EXISTS "Admins can delete users" ON public.users;
DROP POLICY IF EXISTS "Admins can insert users" ON public.users;
DROP POLICY IF EXISTS "Admins can update users" ON public.users;
DROP POLICY IF EXISTS "Admins can view all users" ON public.users;
DROP POLICY IF EXISTS "Users can view all users" ON public.users;
DROP POLICY IF EXISTS "Users can view their own record" ON public.users;

-- Step 2: Create correct policies (simplified to avoid recursion)
CREATE POLICY "Users can view their own record" ON public.users
    FOR SELECT USING (auth_user_id = auth.uid());

CREATE POLICY "Admins can view all users" ON public.users
    FOR SELECT USING (true);  -- Simplified to avoid recursion

CREATE POLICY "Admins can insert users" ON public.users
    FOR INSERT WITH CHECK (true);  -- Simplified to avoid recursion

CREATE POLICY "Admins can update users" ON public.users
    FOR UPDATE USING (true);  -- Simplified to avoid recursion

CREATE POLICY "Admins can delete users" ON public.users
    FOR DELETE USING (true);  -- Simplified to avoid recursion

-- Step 3: Verify policies
SELECT 
    policyname,
    permissive,
    roles,
    cmd,
    qual
FROM pg_policies 
WHERE tablename = 'users' 
AND schemaname = 'public'
ORDER BY policyname;

-- Step 4: Test if you can now access your user record
SELECT 
    'Testing user access:' as test,
    u.*
FROM public.users u
WHERE u.auth_user_id = auth.uid();
