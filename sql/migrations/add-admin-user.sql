-- Add Admin User Script
-- This script adds your admin user to the users table

-- Step 1: First, let's see what auth users exist
SELECT 
    id as auth_user_id,
    email,
    created_at
FROM auth.users
ORDER BY created_at DESC;

-- Step 2: Add your admin user to the users table
-- Replace 'YOUR_AUTH_USER_ID' with your actual auth.uid() from the query above
-- Replace 'your-email@example.com' with your actual email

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
    'YOUR_AUTH_USER_ID',  -- Replace with your actual auth.uid()
    'your-email@example.com',  -- Replace with your actual email
    'Anass',  -- Your first name
    'Azzouz',  -- Your last name
    'admin',
    'actief',
    NOW(),
    NOW()
) ON CONFLICT (auth_user_id) DO UPDATE SET
    email = EXCLUDED.email,
    voornaam = EXCLUDED.voornaam,
    achternaam = EXCLUDED.achternaam,
    role = EXCLUDED.role,
    status = EXCLUDED.status,
    updated_at = NOW();

-- Step 3: Verify the user was added
SELECT 
    id,
    auth_user_id,
    email,
    voornaam,
    achternaam,
    role,
    status,
    created_at
FROM public.users
WHERE role = 'admin';

-- Step 4: Test if you can now access the admin functions
-- This should return your user record
SELECT * FROM public.users 
WHERE auth_user_id = auth.uid();
