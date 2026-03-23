-- Delete Orphaned Auth Users (Direct SQL Approach)
-- 
-- WARNING: This script may NOT work because auth.users is protected in Supabase.
-- Supabase typically blocks direct DELETE statements on auth.users for security reasons.
-- 
-- If this fails with a permission error, you MUST use the JavaScript script instead:
--   node delete-orphaned-auth-users.js
--
-- Or use the Supabase Admin API via HTTP requests.
--
-- List of orphaned auth user IDs to delete:
-- - ada73353-2b02-4c24-9a80-3994d67d10f3
-- - 5aef6512-5bb1-4995-b304-edd59998740d
-- - 8166d986-1365-4563-9abe-56bf84209665
-- - 4c83dbd9-79bd-415c-b628-34304c0f9a93
-- - c314e658-e437-4178-a9c0-5540ffb3829f
-- - 95a0a7ec-4ee6-424c-8e07-d5889916fd24
-- - 443fe1d3-0e7c-4e61-a657-61bf0accb6ae
-- - c84bc321-b388-43ed-b988-944f93484ba3
-- - b3bc7ca9-1166-4306-9e05-4eba976c98ee
-- - 1c4f4587-352c-4a60-b54f-1c773570307e
-- - 10e0b9a9-6ea6-43e6-8971-c388a34db187

BEGIN;

-- Step 1: Verify these users are orphaned (not in public.users)
-- Run this FIRST to confirm they should be deleted
SELECT 
  au.id as auth_user_id,
  au.email,
  au.created_at,
  pu.id as public_user_id,
  CASE 
    WHEN pu.id IS NULL THEN '✅ Orphaned - Safe to delete'
    ELSE '❌ NOT orphaned - Has public.users record!'
  END as status
FROM auth.users au
LEFT JOIN public.users pu ON au.id = pu.auth_user_id
WHERE au.id IN (
  'ada73353-2b02-4c24-9a80-3994d67d10f3',
  '5aef6512-5bb1-4995-b304-edd59998740d',
  '8166d986-1365-4563-9abe-56bf84209665',
  '4c83dbd9-79bd-415c-b628-34304c0f9a93',
  'c314e658-e437-4178-a9c0-5540ffb3829f',
  '95a0a7ec-4ee6-424c-8e07-d5889916fd24',
  '443fe1d3-0e7c-4e61-a657-61bf0accb6ae',
  'c84bc321-b388-43ed-b988-944f93484ba3',
  'b3bc7ca9-1166-4306-9e05-4eba976c98ee',
  '1c4f4587-352c-4a60-b54f-1c773570307e',
  '10e0b9a9-6ea6-43e6-8971-c388a34db187'
)
ORDER BY au.created_at DESC;

-- Step 2: Attempt to delete from auth.users
-- NOTE: This will likely FAIL with a permission error like:
--   "permission denied for table users" 
--   or "cannot delete from auth.users"
--
-- If it fails, use the JavaScript script or Supabase Admin API instead
DELETE FROM auth.users 
WHERE id IN (
  'ada73353-2b02-4c24-9a80-3994d67d10f3',
  '5aef6512-5bb1-4995-b304-edd59998740d',
  '8166d986-1365-4563-9abe-56bf84209665',
  '4c83dbd9-79bd-415c-b628-34304c0f9a93',
  'c314e658-e437-4178-a9c0-5540ffb3829f',
  '95a0a7ec-4ee6-424c-8e07-d5889916fd24',
  '443fe1d3-0e7c-4e61-a657-61bf0accb6ae',
  'c84bc321-b388-43ed-b988-944f93484ba3',
  'b3bc7ca9-1166-4306-9e05-4eba976c98ee',
  '1c4f4587-352c-4a60-b54f-1c773570307e',
  '10e0b9a9-6ea6-43e6-8971-c388a34db187'
);

-- Step 3: Verify deletion
SELECT 
  COUNT(*) as remaining_orphaned_users,
  'If this is 0, deletion was successful' as note
FROM auth.users
WHERE id IN (
  'ada73353-2b02-4c24-9a80-3994d67d10f3',
  '5aef6512-5bb1-4995-b304-edd59998740d',
  '8166d986-1365-4563-9abe-56bf84209665',
  '4c83dbd9-79bd-415c-b628-34304c0f9a93',
  'c314e658-e437-4178-a9c0-5540ffb3829f',
  '95a0a7ec-4ee6-424c-8e07-d5889916fd24',
  '443fe1d3-0e7c-4e61-a657-61bf0accb6ae',
  'c84bc321-b388-43ed-b988-944f93484ba3',
  'b3bc7ca9-1166-4306-9e05-4eba976c98ee',
  '1c4f4587-352c-4a60-b54f-1c773570307e',
  '10e0b9a9-6ea6-43e6-8971-c388a34db187'
);

-- If deletion failed, ROLLBACK instead of COMMIT
-- ROLLBACK;

-- If deletion succeeded, COMMIT
COMMIT;

