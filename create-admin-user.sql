-- Create Admin User Script
-- This script creates an admin user with username "admin" and a password

-- First, let's check if we need to add a username field to the users table
-- We'll use email as the login identifier for now, but set it to admin@rihlaah.nl

-- Step 1: Create the auth user in Supabase Auth
-- Note: This needs to be done through the Supabase dashboard or API
-- We'll create a script that can be run to set up the admin user

-- Step 2: Insert the admin user into the public.users table
-- We'll need the auth_user_id from the created auth user

-- For now, let's create a script that you can run after creating the auth user manually

-- First, let's see what users currently exist
SELECT 
    u.id,
    u.email,
    u.role,
    u.status,
    u.created_at,
    au.email as auth_email
FROM public.users u
LEFT JOIN auth.users au ON u.auth_user_id = au.id
ORDER BY u.created_at;

-- If you want to create an admin user, follow these steps:

-- 1. Go to Supabase Dashboard > Authentication > Users
-- 2. Click "Add user" 
-- 3. Set email to: admin@rihlaah.nl
-- 4. Set password to your desired password
-- 5. Make sure "Email Confirmed" is checked
-- 6. Click "Create user"
-- 7. Copy the user ID from the created user
-- 8. Run the INSERT statement below with that user ID

-- Example INSERT (replace 'YOUR_AUTH_USER_ID_HERE' with the actual auth user ID):
/*
INSERT INTO public.users (
    auth_user_id,
    email,
    voornaam,
    achternaam,
    role,
    status,
    created_at,
    updated_at
) VALUES (
    'YOUR_AUTH_USER_ID_HERE',
    'admin@rihlaah.nl',
    'Admin',
    'User',
    'admin',
    'actief',
    NOW(),
    NOW()
);
*/

-- Alternative: Create a function to automatically create admin user
CREATE OR REPLACE FUNCTION create_admin_user(
    admin_email TEXT DEFAULT 'admin@rihlaah.nl',
    admin_password TEXT DEFAULT 'admin123'
)
RETURNS TEXT AS $$
DECLARE
    auth_user_id UUID;
    user_id UUID;
BEGIN
    -- This function would need to be called from the application
    -- since we can't directly create auth users from SQL
    
    -- For now, return instructions
    RETURN 'Please create the auth user manually in Supabase Dashboard first, then run the INSERT statement.';
END;
$$ LANGUAGE plpgsql;

-- Call the function to get instructions
SELECT create_admin_user();
