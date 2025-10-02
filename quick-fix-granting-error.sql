-- Quick fix for "Database error granting user" - 500 Internal Server Error
-- This removes the problematic trigger that's causing the login failure

-- Step 1: Drop the problematic trigger
DROP TRIGGER IF EXISTS on_auth_user_login ON auth.users;

-- Step 2: Drop the function that might be failing
DROP FUNCTION IF EXISTS public.update_user_last_login();

-- Step 3: Verify triggers are removed
SELECT 
    trigger_name,
    event_manipulation,
    action_timing
FROM information_schema.triggers 
WHERE event_object_table = 'users' 
AND event_object_schema = 'auth';

-- Step 4: Test login now - it should work
-- The last_login functionality can be re-implemented later if needed
