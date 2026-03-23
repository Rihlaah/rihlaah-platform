-- Fix "Database error granting user" - 500 Internal Server Error
-- This error usually comes from a failing trigger on auth.users table

-- Step 1: Check for triggers on auth.users table
SELECT 
    trigger_name,
    event_manipulation,
    action_timing,
    action_statement
FROM information_schema.triggers 
WHERE event_object_table = 'users' 
AND event_object_schema = 'auth';

-- Step 2: Check for triggers on public.users table that might be causing issues
SELECT 
    trigger_name,
    event_manipulation,
    action_timing,
    action_statement
FROM information_schema.triggers 
WHERE event_object_table = 'users' 
AND event_object_schema = 'public';

-- Step 3: Check for functions that might be failing
SELECT 
    routine_name,
    routine_type,
    routine_definition
FROM information_schema.routines 
WHERE routine_schema = 'public' 
AND routine_name LIKE '%user%';

-- Step 4: Drop the problematic trigger that updates last_login
-- This trigger might be causing the issue
DROP TRIGGER IF EXISTS on_auth_user_login ON auth.users;

-- Step 5: Drop the function that might be failing
DROP FUNCTION IF EXISTS public.update_user_last_login();

-- Step 6: Check if there are any other problematic triggers
SELECT 
    trigger_name,
    event_manipulation,
    action_timing,
    action_statement
FROM information_schema.triggers 
WHERE event_object_table = 'users' 
AND event_object_schema = 'auth';

-- Step 7: Test login now (should work without the trigger)
-- If login works, we can recreate the trigger properly later
