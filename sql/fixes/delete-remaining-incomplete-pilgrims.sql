-- ============================================
-- Delete remaining 2 incomplete pilgrim users
-- ============================================

-- Users to be deleted:
-- 1. werr@rihmail.com (a7cb3f3a-d725-457e-9490-db733f1e585c)
-- 2. tim@rihmail.com (e35942b3-6065-4fe4-abde-1a5c3d2d0616)

BEGIN;

-- Step 1: Delete from public.users table
DELETE FROM public.users 
WHERE auth_user_id IN (
    'a7cb3f3a-d725-457e-9490-db733f1e585c',
    'e35942b3-6065-4fe4-abde-1a5c3d2d0616'
);

-- Step 2: Delete from auth.users table (Supabase Auth)
DELETE FROM auth.users 
WHERE id IN (
    'a7cb3f3a-d725-457e-9490-db733f1e585c',
    'e35942b3-6065-4fe4-abde-1a5c3d2d0616'
);

-- Verify deletion
SELECT 
    'Deleted users check' as check_type,
    COUNT(*) as remaining_count
FROM public.users
WHERE auth_user_id IN (
    'a7cb3f3a-d725-457e-9490-db733f1e585c',
    'e35942b3-6065-4fe4-abde-1a5c3d2d0616'
);

SELECT 
    'Total remaining pilgrim users' as check_type,
    COUNT(*) as count
FROM public.users
WHERE role = 'pilgrim';

COMMIT;

-- If you want to rollback instead of commit, replace COMMIT with:
-- ROLLBACK;
