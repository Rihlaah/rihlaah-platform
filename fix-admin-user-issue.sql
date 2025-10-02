-- Fix Admin User Issue Script
-- This script fixes the constraint issue and adds your admin user

-- Step 1: Add unique constraint on auth_user_id if it doesn't exist
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'users_auth_user_id_key'
    ) THEN
        ALTER TABLE public.users 
        ADD CONSTRAINT users_auth_user_id_key UNIQUE (auth_user_id);
    END IF;
END $$;

-- Step 2: Find your auth user ID
SELECT 
    id as auth_user_id,
    email,
    'Copy this ID for the next step' as instruction
FROM auth.users
WHERE email = 'anass-a@live.nl'  -- Replace with your actual email
LIMIT 1;

-- Step 3: Add your admin user (replace YOUR_AUTH_USER_ID with the ID from step 2)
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
    'YOUR_AUTH_USER_ID',  -- Replace with the ID from step 2
    'anass-a@live.nl',    -- Your email
    'Anass',              -- Your first name
    'Azzouz',             -- Your last name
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

-- Step 4: Verify the user was added
SELECT 'Admin user added successfully!' as status;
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

-- Step 5: Test the auth check
SELECT 
    'Auth check result:' as test,
    u.*
FROM public.users u
WHERE u.auth_user_id = auth.uid();
