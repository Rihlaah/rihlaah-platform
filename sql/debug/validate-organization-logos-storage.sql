-- ============================================
-- Validate Organization Logos Storage Setup
-- ============================================
-- This script validates that the organization-logos storage bucket
-- and RLS policies are correctly configured

-- 1. Check if bucket exists
SELECT 
  CASE 
    WHEN EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'organization-logos') 
    THEN '✅ Bucket "organization-logos" exists'
    ELSE '❌ Bucket "organization-logos" does NOT exist'
  END AS bucket_check;

-- 2. Check bucket configuration
SELECT 
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types,
  CASE 
    WHEN public = true THEN '✅ Bucket is public'
    ELSE '❌ Bucket is NOT public'
  END AS public_check
FROM storage.buckets
WHERE id = 'organization-logos';

-- 3. Check if policies exist
SELECT 
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
FROM pg_policies
WHERE schemaname = 'storage' 
  AND tablename = 'objects'
  AND policyname LIKE '%organization logos%'
ORDER BY policyname;

-- 4. Count policies for organization-logos
SELECT 
  COUNT(*) AS policy_count,
  CASE 
    WHEN COUNT(*) >= 4 THEN '✅ All policies exist (expected: 4)'
    ELSE '❌ Missing policies (expected: 4, found: ' || COUNT(*) || ')'
  END AS policy_check
FROM pg_policies
WHERE schemaname = 'storage' 
  AND tablename = 'objects'
  AND policyname LIKE '%organization logos%';

-- 5. Detailed policy check
SELECT 
  policyname,
  cmd AS operation,
  CASE 
    WHEN cmd = 'INSERT' THEN '✅ Upload policy'
    WHEN cmd = 'UPDATE' THEN '✅ Update policy'
    WHEN cmd = 'DELETE' THEN '✅ Delete policy'
    WHEN cmd = 'SELECT' THEN '✅ View policy'
    ELSE '❓ Unknown operation'
  END AS policy_status
FROM pg_policies
WHERE schemaname = 'storage' 
  AND tablename = 'objects'
  AND policyname LIKE '%organization logos%'
ORDER BY 
  CASE cmd
    WHEN 'INSERT' THEN 1
    WHEN 'UPDATE' THEN 2
    WHEN 'DELETE' THEN 3
    WHEN 'SELECT' THEN 4
    ELSE 5
  END;

-- 6. Summary
SELECT 
  '=== VALIDATION SUMMARY ===' AS summary;

SELECT 
  (SELECT COUNT(*) FROM storage.buckets WHERE id = 'organization-logos') AS bucket_exists,
  (SELECT public FROM storage.buckets WHERE id = 'organization-logos') AS bucket_is_public,
  (SELECT COUNT(*) FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname LIKE '%organization logos%') AS policy_count;

-- 7. Final validation result
SELECT 
  CASE 
    WHEN (SELECT COUNT(*) FROM storage.buckets WHERE id = 'organization-logos') = 1
      AND (SELECT public FROM storage.buckets WHERE id = 'organization-logos') = true
      AND (SELECT COUNT(*) FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname LIKE '%organization logos%') >= 4
    THEN '✅ All checks passed! Organization logos storage is correctly configured.'
    ELSE '❌ Some checks failed. Please review the results above.'
  END AS final_result;

