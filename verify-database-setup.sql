-- Database Verification Script
-- Run this to check if everything is set up correctly

-- 1. Check if users table has all required columns
SELECT 
    column_name, 
    data_type, 
    is_nullable, 
    column_default
FROM information_schema.columns 
WHERE table_name = 'users' 
AND table_schema = 'public'
ORDER BY ordinal_position;

-- 2. Check role constraint values
SELECT 
    conname as constraint_name,
    pg_get_constraintdef(oid) as constraint_definition
FROM pg_constraint 
WHERE conrelid = 'public.users'::regclass 
AND conname = 'users_role_check';

-- 3. Check status constraint values
SELECT 
    conname as constraint_name,
    pg_get_constraintdef(oid) as constraint_definition
FROM pg_constraint 
WHERE conrelid = 'public.users'::regclass 
AND conname = 'users_status_check';

-- 4. Check existing users and their roles
SELECT 
    id,
    email,
    voornaam,
    achternaam,
    role,
    status,
    organisatie_id,
    created_at
FROM public.users
ORDER BY created_at DESC;

-- 5. Check if indexes exist
SELECT 
    indexname,
    indexdef
FROM pg_indexes 
WHERE tablename = 'users' 
AND schemaname = 'public';

-- 6. Check RLS policies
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
WHERE tablename = 'users' 
AND schemaname = 'public';

-- 7. Check triggers
SELECT 
    trigger_name,
    event_manipulation,
    action_timing,
    action_statement
FROM information_schema.triggers 
WHERE event_object_table = 'users' 
AND event_object_schema = 'public';

-- 8. Summary of what should be there:
-- Expected columns: id, auth_user_id, email, voornaam, achternaam, role, organisatie_id, status, created_by, last_activity, created_at, updated_at
-- Expected role values: admin, organisator, guide, pilgrim
-- Expected status values: actief, inactief, pending
-- Expected indexes: idx_users_auth_user_id, idx_users_organisatie_id, idx_users_email, idx_users_role, idx_users_status, idx_users_created_by
-- Expected policies: Admins can view/insert/update/delete users, Users can view their own record
-- Expected trigger: update_users_updated_at
