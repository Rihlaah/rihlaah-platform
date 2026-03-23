-- Reset password for pilgrim with id 90e519aa-d731-4cbb-9520-eb67f3c9ec03
-- First, find the auth_user_id from the pilgrims table

-- Run this query first to get the auth_user_id:
-- SELECT auth_user_id FROM public.pilgrims WHERE id = '90e519aa-d731-4cbb-9520-eb67f3c9ec03';

-- Then use Supabase Dashboard > Authentication > Users to manually reset the password
-- Or use the following SQL to find the email:
SELECT p.email, p.auth_user_id, u.email as user_email
FROM public.pilgrims p
LEFT JOIN public.users u ON p.auth_user_id = u.auth_user_id
WHERE p.id = '90e519aa-d731-4cbb-9520-eb67f3c9ec03';
