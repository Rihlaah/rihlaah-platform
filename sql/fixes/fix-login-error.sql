-- SQL script to fix login error "Database error granting user"
-- This error typically occurs due to RLS policy issues

-- Step 1: Check current RLS policies on users table
SELECT policyname, permissive, roles, cmd, qual 
FROM pg_policies 
WHERE tablename = 'users' 
ORDER BY policyname;

-- Step 2: Check if your admin user exists in public.users
-- Replace 'anass-a@live.nl' with your actual email
SELECT id, auth_user_id, email, role, status 
FROM public.users 
WHERE email = 'anass-a@live.nl';

-- Step 3: Check if your auth user exists
-- Replace 'anass-a@live.nl' with your actual email
SELECT id, email, created_at, last_sign_in_at 
FROM auth.users 
WHERE email = 'anass-a@live.nl';

-- Step 4: Temporarily disable RLS to test (BE CAREFUL - only for testing)
-- ALTER TABLE public.users DISABLE ROW LEVEL SECURITY;

-- Step 5: If needed, recreate simplified RLS policies
-- First drop existing policies
DROP POLICY IF EXISTS "Admins can view all users" ON public.users;
DROP POLICY IF EXISTS "Users can view their own record" ON public.users;
DROP POLICY IF EXISTS "Admins can insert users" ON public.users;
DROP POLICY IF EXISTS "Admins can update users" ON public.users;
DROP POLICY IF EXISTS "Admins can delete users" ON public.users;

-- Create new simplified policies
-- Policy 1: Allow all authenticated users to view all users (for admin functionality)
CREATE POLICY "Authenticated users can view all users" ON public.users
FOR SELECT USING (auth.uid() IS NOT NULL);

-- Policy 2: Allow all authenticated users to insert users (for admin functionality)
CREATE POLICY "Authenticated users can insert users" ON public.users
FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

-- Policy 3: Allow all authenticated users to update users (for admin functionality)
CREATE POLICY "Authenticated users can update users" ON public.users
FOR UPDATE USING (auth.uid() IS NOT NULL);

-- Policy 4: Allow all authenticated users to delete users (for admin functionality)
CREATE POLICY "Authenticated users can delete users" ON public.users
FOR DELETE USING (auth.uid() IS NOT NULL);

-- Step 6: Re-enable RLS
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

-- Step 7: Verify policies are working
SELECT policyname, permissive, roles, cmd, qual 
FROM pg_policies 
WHERE tablename = 'users' 
ORDER BY policyname;

-- Step 8: Test if you can now access your user record
-- This should return your user record if everything is working
SELECT * FROM public.users WHERE email = 'anass-a@live.nl';
