-- Script to recreate admin user if missing

-- Step 1: Find your auth user ID
-- Replace 'anass-a@live.nl' with your actual email
SELECT id as auth_user_id, email 
FROM auth.users 
WHERE email = 'anass-a@live.nl';

-- Step 2: Delete existing admin user if exists (to avoid conflicts)
DELETE FROM public.users 
WHERE email = 'anass-a@live.nl';

-- Step 3: Insert new admin user
-- IMPORTANT: Replace 'YOUR_AUTH_USER_ID' with the ID from Step 1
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
    'YOUR_AUTH_USER_ID', -- REPLACE THIS WITH YOUR ACTUAL AUTH_USER_ID
    'anass-a@live.nl',   -- REPLACE THIS WITH YOUR ACTUAL EMAIL
    'Anass',             -- Your first name
    'Azzouz',            -- Your last name
    'admin',
    'actief',
    NOW(),
    NOW()
);

-- Step 4: Verify the admin user was created
SELECT id, auth_user_id, email, role, status 
FROM public.users 
WHERE email = 'anass-a@live.nl';
