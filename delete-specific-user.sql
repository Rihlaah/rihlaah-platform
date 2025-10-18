-- ============================================
-- Delete Specific User Script
-- ============================================
-- This script removes a specific user from both public.users and auth.users
-- User ID: 6c311aaf-0c22-4f72-a151-0bf53a67764b

-- ============================================
-- 1. Safety Check - Uncomment to enable deletion
-- ============================================

-- Change this to TRUE to enable the deletion
-- IF FALSE THEN
--   RAISE EXCEPTION 'Safety check failed. Set to TRUE to enable deletion.';
-- END IF;

-- ============================================
-- 2. Check if user exists in public.users
-- ============================================

SELECT 
    id,
    email,
    role,
    status,
    created_at
FROM public.users 
WHERE auth_user_id = '6c311aaf-0c22-4f72-a151-0bf53a67764b';

-- ============================================
-- 3. Check if user exists in auth.users
-- ============================================

-- Note: This query will only work if you have admin access to auth.users
-- You might need to use the Supabase Admin API instead
SELECT 
    id,
    email,
    created_at,
    last_sign_in_at
FROM auth.users 
WHERE id = '6c311aaf-0c22-4f72-a151-0bf53a67764b';

-- ============================================
-- 4. Delete from public.users
-- ============================================

DELETE FROM public.users 
WHERE auth_user_id = '6c311aaf-0c22-4f72-a151-0bf53a67764b';

-- ============================================
-- 5. Delete from auth.users (if you have admin access)
-- ============================================

-- WARNING: This might not work depending on your RLS policies
-- You might need to use the Supabase Admin API instead
DELETE FROM auth.users 
WHERE id = '6c311aaf-0c22-4f72-a151-0bf53a67764b';

-- ============================================
-- 6. Verify deletion
-- ============================================

-- Check public.users
SELECT COUNT(*) as remaining_in_public_users
FROM public.users 
WHERE auth_user_id = '6c311aaf-0c22-4f72-a151-0bf53a67764b';

-- Check auth.users
SELECT COUNT(*) as remaining_in_auth_users
FROM auth.users 
WHERE id = '6c311aaf-0c22-4f72-a151-0bf53a67764b';

-- ============================================
-- Alternative: Use Supabase Admin API
-- ============================================
-- If the direct SQL deletion doesn't work due to RLS policies,
-- you can use the Supabase Admin API instead:
--
-- POST /auth/v1/admin/users/{user_id}
-- DELETE method
-- Headers: Authorization: Bearer {service_role_key}
--
-- Or use the JavaScript/Node.js approach:
-- await supabaseAdmin.auth.admin.deleteUser('6c311aaf-0c22-4f72-a151-0bf53a67764b')
