-- TEMPORARY FIX: Disable RLS to test login
-- WARNING: This makes the users table accessible to all authenticated users
-- Only use this for testing, then re-enable with proper policies

-- Step 1: Disable RLS temporarily
ALTER TABLE public.users DISABLE ROW LEVEL SECURITY;

-- Step 2: Verify RLS is disabled
SELECT schemaname, tablename, rowsecurity 
FROM pg_tables 
WHERE tablename = 'users' AND schemaname = 'public';

-- Step 3: Test if you can now access your user record
-- Replace 'anass-a@live.nl' with your actual email
SELECT id, auth_user_id, email, role, status 
FROM public.users 
WHERE email = 'anass-a@live.nl';

-- Step 4: If login works, you can re-enable RLS later with this command:
-- ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
