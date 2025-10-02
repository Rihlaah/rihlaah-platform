-- Add Admin User - Simple Version
-- This adds your admin user without complex constraints

-- Step 1: Find your auth user ID
SELECT 
    id as auth_user_id,
    email,
    'Copy this ID for the next step' as instruction
FROM auth.users
WHERE email = 'anass-a@live.nl'
LIMIT 1;

-- Step 2: Add your admin user (replace YOUR_AUTH_USER_ID with the ID from step 1)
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
    'YOUR_AUTH_USER_ID',  -- Replace with the ID from step 1
    'anass-a@live.nl',
    'Anass',
    'Azzouz',
    'admin',
    'actief',
    NOW(),
    NOW()
);

-- Step 3: Verify your admin user was added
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

-- Step 4: Test auth check
SELECT 
    'Auth check result:' as test,
    u.*
FROM public.users u
WHERE u.auth_user_id = auth.uid();
