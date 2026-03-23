-- ============================================
-- Complete Pilgrim Deletion Script
-- ============================================
-- This script removes ALL pilgrims from the database
-- including all related data and auth users

-- WARNING: This will permanently delete ALL pilgrim data!
-- Make sure you have a backup before running this script.

-- ============================================
-- 1. Safety Check - Uncomment to enable deletion
-- ============================================

-- Change this to TRUE to enable the deletion
-- IF FALSE THEN
--   RAISE EXCEPTION 'Safety check failed. Set to TRUE to enable deletion.';
-- END IF;

-- ============================================
-- 2. Delete from related tables first (foreign key constraints)
-- ============================================

-- Delete pilgrim documents
DELETE FROM public.pilgrim_documents 
WHERE pilgrim_id IN (
    SELECT id FROM public.pilgrims
);

-- Delete group pilgrim assignments
DELETE FROM public.group_pilgrims 
WHERE pilgrim_id IN (
    SELECT id FROM public.pilgrims
);

-- Delete trip pilgrim assignments
DELETE FROM public.trip_pilgrims 
WHERE pilgrim_id IN (
    SELECT id FROM public.pilgrims
);

-- ============================================
-- 3. Get all pilgrim auth_user_ids before deletion
-- ============================================

-- Create temporary table to store auth_user_ids
CREATE TEMP TABLE temp_pilgrim_auth_ids AS
SELECT DISTINCT auth_user_id 
FROM public.pilgrims 
WHERE auth_user_id IS NOT NULL;

-- ============================================
-- 4. Delete from public.pilgrims table
-- ============================================

DELETE FROM public.pilgrims;

-- ============================================
-- 5. Delete pilgrim users from public.users table
-- ============================================

DELETE FROM public.users 
WHERE role = 'pilgrim';

-- ============================================
-- 6. Delete auth users from auth.users table
-- ============================================

-- Note: This requires admin privileges and may need to be run separately
-- in the Supabase Dashboard or via the Admin API

-- For each auth_user_id, delete from auth.users
DO $$
DECLARE
    auth_id UUID;
BEGIN
    FOR auth_id IN SELECT auth_user_id FROM temp_pilgrim_auth_ids LOOP
        -- Delete from auth.users (requires admin privileges)
        -- This might need to be done via Supabase Dashboard or Admin API
        RAISE NOTICE 'Would delete auth user: %', auth_id;
    END LOOP;
END $$;

-- ============================================
-- 7. Clean up temporary table
-- ============================================

DROP TABLE temp_pilgrim_auth_ids;

-- ============================================
-- 8. Verification queries
-- ============================================

-- Check remaining pilgrims
SELECT 'Remaining pilgrims in public.pilgrims:' as info, COUNT(*) as count FROM public.pilgrims;

-- Check remaining pilgrim users
SELECT 'Remaining pilgrim users in public.users:' as info, COUNT(*) as count 
FROM public.users WHERE role = 'pilgrim';

-- Check remaining pilgrim documents
SELECT 'Remaining pilgrim documents:' as info, COUNT(*) as count FROM public.pilgrim_documents;

-- Check remaining group pilgrim assignments
SELECT 'Remaining group pilgrim assignments:' as info, COUNT(*) as count FROM public.group_pilgrims;

-- Check remaining trip pilgrim assignments
SELECT 'Remaining trip pilgrim assignments:' as info, COUNT(*) as count FROM public.trip_pilgrims;

-- ============================================
-- 9. Summary
-- ============================================

SELECT 'Pilgrim deletion completed!' as status;

-- ============================================
-- IMPORTANT NOTES:
-- ============================================
-- 1. The auth.users deletion requires admin privileges
-- 2. You may need to delete auth users manually via Supabase Dashboard
-- 3. Or use the Supabase Admin API with proper authentication
-- 4. Always backup your data before running this script
-- 5. Test on a development environment first
