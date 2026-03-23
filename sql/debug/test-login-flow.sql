-- Test script to diagnose login flow issues

-- Step 1: Check if your user exists in auth.users
SELECT id, email, created_at, last_sign_in_at, email_confirmed_at
FROM auth.users 
WHERE email = 'anass-a@live.nl';

-- Step 2: Check if your user exists in public.users
SELECT id, auth_user_id, email, role, status, created_at
FROM public.users 
WHERE email = 'anass-a@live.nl';

-- Step 3: Check if the auth_user_id matches between tables
SELECT 
    au.id as auth_id,
    au.email as auth_email,
    pu.id as public_id,
    pu.auth_user_id as public_auth_id,
    pu.email as public_email,
    pu.role,
    pu.status
FROM auth.users au
LEFT JOIN public.users pu ON au.id = pu.auth_user_id
WHERE au.email = 'anass-a@live.nl';

-- Step 4: Check current RLS status
SELECT schemaname, tablename, rowsecurity 
FROM pg_tables 
WHERE tablename = 'users' AND schemaname = 'public';

-- Step 5: List all RLS policies on users table
SELECT policyname, permissive, roles, cmd, qual 
FROM pg_policies 
WHERE tablename = 'users' 
ORDER BY policyname;
