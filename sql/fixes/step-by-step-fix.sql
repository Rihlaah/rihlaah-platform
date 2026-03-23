-- Step-by-Step Database Fix
-- Execute each section one by one

-- STEP 1: Check current users table structure
SELECT 
    column_name, 
    data_type, 
    is_nullable, 
    column_default
FROM information_schema.columns 
WHERE table_name = 'users' 
AND table_schema = 'public'
ORDER BY ordinal_position;

-- STEP 2: Add missing columns (run this if columns are missing)
ALTER TABLE public.users 
ADD COLUMN IF NOT EXISTS voornaam TEXT,
ADD COLUMN IF NOT EXISTS achternaam TEXT,
ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'actief',
ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS last_activity TIMESTAMP WITH TIME ZONE;

-- STEP 3: Add unique constraint on auth_user_id
ALTER TABLE public.users 
ADD CONSTRAINT IF NOT EXISTS users_auth_user_id_key UNIQUE (auth_user_id);

-- STEP 4: Find your auth user ID
SELECT 
    id as auth_user_id,
    email,
    'Use this ID in the next step' as instruction
FROM auth.users
WHERE email = 'anass-a@live.nl'
LIMIT 1;

-- STEP 5: Insert your admin user (replace YOUR_AUTH_USER_ID with the ID from step 4)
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
    'YOUR_AUTH_USER_ID',  -- Replace with the ID from step 4
    'anass-a@live.nl',
    'Anass',
    'Azzouz',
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

-- STEP 6: Verify your admin user exists
SELECT 
    id,
    auth_user_id,
    email,
    voornaam,
    achternaam,
    role,
    status
FROM public.users
WHERE role = 'admin';

-- STEP 7: Test auth check
SELECT 
    'Current user check:' as test,
    u.*
FROM public.users u
WHERE u.auth_user_id = auth.uid();
