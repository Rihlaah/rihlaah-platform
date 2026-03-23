-- Quick Add Admin User Script
-- Run this to quickly add your admin user

-- First, find your auth user ID
SELECT 
    id as auth_user_id,
    email,
    'Use this ID in the INSERT below' as instruction
FROM auth.users
WHERE email = 'anass-a@live.nl'  -- Replace with your actual email
LIMIT 1;

-- Then run this INSERT with your actual auth_user_id from above
-- (Copy the auth_user_id from the query result above and replace 'YOUR_AUTH_USER_ID')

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
    'YOUR_AUTH_USER_ID',  -- Replace with the ID from the query above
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

-- Verify it worked
SELECT 'Admin user added successfully!' as status;
SELECT * FROM public.users WHERE role = 'admin';
