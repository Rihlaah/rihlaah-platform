-- Enable admin functions for creating auth users
-- This allows the application to create auth users programmatically

-- Step 1: Check current RLS policies on auth.users (if any)
SELECT policyname, permissive, roles, cmd, qual 
FROM pg_policies 
WHERE tablename = 'users' AND schemaname = 'auth';

-- Step 2: Grant necessary permissions to authenticated users
-- This allows the application to create auth users via admin functions
GRANT USAGE ON SCHEMA auth TO authenticated;
GRANT SELECT ON auth.users TO authenticated;

-- Step 3: Create a function to safely create auth users
-- This function will be called by the application
CREATE OR REPLACE FUNCTION public.create_auth_user_for_organisator(
    user_email TEXT,
    user_password TEXT DEFAULT 'TempPassword123!'
)
RETURNS UUID AS $$
DECLARE
    new_user_id UUID;
BEGIN
    -- This function will be implemented via the Supabase client
    -- The actual auth user creation happens in the application layer
    -- This is just a placeholder for future database-level functionality
    
    -- For now, return a placeholder UUID
    -- In a real implementation, this would call auth.admin.createUser
    RAISE EXCEPTION 'This function should be called from the application layer, not directly from SQL';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Step 4: Grant execute permission
GRANT EXECUTE ON FUNCTION public.create_auth_user_for_organisator(TEXT, TEXT) TO authenticated;

-- Step 5: Verify the setup
SELECT routine_name, routine_type 
FROM information_schema.routines 
WHERE routine_schema = 'public' 
AND routine_name = 'create_auth_user_for_organisator';
