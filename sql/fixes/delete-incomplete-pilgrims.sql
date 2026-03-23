-- ============================================
-- Delete incomplete pilgrim users
-- These users have role 'pilgrim' but no record in public.pilgrims table
-- ============================================

-- IMPORTANT: Review these users before deleting!
-- Users to be deleted:
-- 1. tim@rihmail.com (e35942b3-6865-4fe4-a8de-1a5638d88616)
-- 2. wern@rihmail.com (25437605-e908-4f26-85f4-3c4862ea7664)
-- 3. werr@rihmail.com (a7cb3f3a-d725-457e-9490-db733f1e585c)

BEGIN;

-- Step 1: Delete from public.users table
DELETE FROM public.users 
WHERE auth_user_id IN (
    'e35942b3-6865-4fe4-a8de-1a5638d88616',
    '25437605-e908-4f26-85f4-3c4862ea7664',
    'a7cb3f3a-d725-457e-9490-db733f1e585c'
);

-- Step 2: Delete from auth.users table (Supabase Auth)
-- Note: This requires admin/service role privileges
DELETE FROM auth.users 
WHERE id IN (
    'e35942b3-6865-4fe4-a8de-1a5638d88616',
    '25437605-e908-4f26-85f4-3c4862ea7664',
    'a7cb3f3a-d725-457e-9490-db733f1e585c'
);

-- Verify deletion
SELECT 
    'Remaining pilgrim users in public.users' as check_type,
    COUNT(*) as count
FROM public.users
WHERE role = 'pilgrim';

SELECT 
    'Remaining auth users' as check_type,
    COUNT(*) as count
FROM auth.users
WHERE id IN (
    'e35942b3-6865-4fe4-a8de-1a5638d88616',
    '25437605-e908-4f26-85f4-3c4862ea7664',
    'a7cb3f3a-d725-457e-9490-db733f1e585c'
);

COMMIT;

-- If you want to rollback instead of commit, replace COMMIT with:
-- ROLLBACK;
