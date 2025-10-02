-- Implement last_login functionality at application level instead of database triggers
-- This is more reliable and won't cause login issues

-- Step 1: Ensure last_login column exists
ALTER TABLE public.users
ADD COLUMN IF NOT EXISTS last_login TIMESTAMP WITH TIME ZONE;

-- Step 2: Create a simple function to update last_login (without triggers)
CREATE OR REPLACE FUNCTION public.update_user_last_login(user_id UUID)
RETURNS VOID AS $$
BEGIN
    UPDATE public.users
    SET last_login = NOW()
    WHERE auth_user_id = user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Step 3: Grant execute permission to authenticated users
GRANT EXECUTE ON FUNCTION public.update_user_last_login(UUID) TO authenticated;

-- Step 4: Test the function (replace with your actual auth_user_id)
-- SELECT public.update_user_last_login('YOUR_AUTH_USER_ID');

-- Step 5: Verify the function exists
SELECT routine_name, routine_type 
FROM information_schema.routines 
WHERE routine_schema = 'public' 
AND routine_name = 'update_user_last_login';
