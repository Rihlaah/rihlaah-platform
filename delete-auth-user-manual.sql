-- ============================================
-- Manually delete auth.users record
-- Auth User ID: 71e8977f-1ec5-4f58-ba36-d787af864508
-- ============================================
-- ⚠️ BELANGRIJK: 
-- 1. Dit vereist admin privileges (service role key)
-- 2. Dit kan NIET via normale SQL - moet via Supabase Admin API
-- 3. Gebruik Supabase Dashboard of de API route
--
-- Opties:
-- 1. Via Supabase Dashboard:
--    - Ga naar Authentication > Users
--    - Zoek de user op email of ID
--    - Klik op "Delete user"
--
-- 2. Via Supabase CLI:
--    supabase auth admin delete-user 71e8977f-1ec5-4f58-ba36-d787af864508
--
-- 3. Via API (met service role key):
--    DELETE https://[project].supabase.co/auth/v1/admin/users/71e8977f-1ec5-4f58-ba36-d787af864508
--    Headers: Authorization: Bearer [SERVICE_ROLE_KEY]

-- Check if user still exists (verification)
SELECT 
    id,
    email,
    created_at,
    'STILL EXISTS - DELETE MANUALLY' AS action_required
FROM auth.users
WHERE id = '71e8977f-1ec5-4f58-ba36-d787af864508';

-- Note: Direct DELETE from auth.users is not allowed via SQL
-- You must use one of the methods above

