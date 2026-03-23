-- Update Last Login Functionality
-- This script adds last_login tracking to the users table

-- Step 1: Add last_login column if it doesn't exist
ALTER TABLE public.users 
ADD COLUMN IF NOT EXISTS last_login TIMESTAMP WITH TIME ZONE;

-- Step 2: Create a function to update last_login when user signs in
CREATE OR REPLACE FUNCTION update_user_last_login()
RETURNS TRIGGER AS $$
BEGIN
    -- Update last_login when user signs in
    UPDATE public.users 
    SET last_login = NOW(), 
        last_activity = NOW(),
        updated_at = NOW()
    WHERE auth_user_id = NEW.id;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Step 3: Create trigger to automatically update last_login
DROP TRIGGER IF EXISTS update_last_login_trigger ON auth.users;
CREATE TRIGGER update_last_login_trigger
    AFTER UPDATE OF last_sign_in_at ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION update_user_last_login();

-- Step 4: Update existing users with current timestamp as last_login (if they don't have one)
UPDATE public.users 
SET last_login = NOW() 
WHERE last_login IS NULL;

-- Step 5: Verify the changes
SELECT 
    id,
    email,
    voornaam,
    achternaam,
    last_login,
    last_activity,
    created_at
FROM public.users
ORDER BY created_at DESC;
