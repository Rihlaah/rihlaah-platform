-- Fix all triggers that might be causing the login issue
-- This will remove all user-related triggers and functions

-- Step 1: Find all triggers on auth.users table
SELECT 
    trigger_name,
    event_manipulation,
    action_timing,
    action_statement
FROM information_schema.triggers 
WHERE event_object_table = 'users' 
AND event_object_schema = 'auth';

-- Step 2: Find all triggers on public.users table
SELECT 
    trigger_name,
    event_manipulation,
    action_timing,
    action_statement
FROM information_schema.triggers 
WHERE event_object_table = 'users' 
AND event_object_schema = 'public';

-- Step 3: Drop ALL triggers on auth.users table
DROP TRIGGER IF EXISTS on_auth_user_login ON auth.users;
DROP TRIGGER IF EXISTS update_last_login_trigger ON auth.users;

-- Step 4: Drop the function with CASCADE to remove all dependencies
DROP FUNCTION IF EXISTS public.update_user_last_login() CASCADE;

-- Step 5: Verify all triggers are removed
SELECT 
    trigger_name,
    event_manipulation,
    action_timing
FROM information_schema.triggers 
WHERE event_object_table = 'users' 
AND (event_object_schema = 'auth' OR event_object_schema = 'public');

-- Step 6: Test login now - it should work
