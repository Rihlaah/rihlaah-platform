-- Debug User Issue Script
-- This will help us understand what's wrong

-- 1. Check if users table exists
SELECT 
    table_name,
    table_schema
FROM information_schema.tables 
WHERE table_name = 'users' 
AND table_schema = 'public';

-- 2. Check users table structure
SELECT 
    column_name, 
    data_type, 
    is_nullable, 
    column_default
FROM information_schema.columns 
WHERE table_name = 'users' 
AND table_schema = 'public'
ORDER BY ordinal_position;

-- 3. Check if you exist in auth.users
SELECT 
    id,
    email,
    created_at
FROM auth.users
WHERE email = 'anass-a@live.nl';

-- 4. Check if you exist in public.users
SELECT 
    id,
    auth_user_id,
    email,
    role,
    status
FROM public.users
WHERE email = 'anass-a@live.nl';

-- 5. Check all users in public.users
SELECT 
    id,
    auth_user_id,
    email,
    role,
    status,
    created_at
FROM public.users
ORDER BY created_at DESC;

-- 6. Check constraints on users table
SELECT 
    conname as constraint_name,
    contype as constraint_type,
    pg_get_constraintdef(oid) as constraint_definition
FROM pg_constraint 
WHERE conrelid = 'public.users'::regclass;

-- 7. Check if RLS is enabled
SELECT 
    schemaname,
    tablename,
    rowsecurity
FROM pg_tables 
WHERE tablename = 'users' 
AND schemaname = 'public';

-- 8. Check RLS policies
SELECT 
    policyname,
    permissive,
    roles,
    cmd,
    qual
FROM pg_policies 
WHERE tablename = 'users' 
AND schemaname = 'public';
