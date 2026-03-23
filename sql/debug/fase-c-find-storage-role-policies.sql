-- ============================================
-- Find all Storage Policies that use the 'role' column
-- ============================================

SELECT 
    schemaname,
    tablename,
    policyname,
    permissive,
    roles,
    cmd,
    qual AS policy_definition
FROM pg_policies
WHERE schemaname = 'storage'
  AND (
    qual::text LIKE '%role%' 
    OR qual::text LIKE '%"role"%'
    OR qual::text LIKE '%role =%'
    OR qual::text LIKE '%role !=%'
    OR qual::text LIKE '%role IN%'
    OR qual::text LIKE '%role.%'
  )
ORDER BY tablename, policyname;

-- Also check with_checks
SELECT 
    schemaname,
    tablename,
    policyname,
    permissive,
    roles,
    cmd,
    with_check AS policy_definition
FROM pg_policies
WHERE schemaname = 'storage'
  AND (
    with_check::text LIKE '%role%' 
    OR with_check::text LIKE '%"role"%'
    OR with_check::text LIKE '%role =%'
    OR with_check::text LIKE '%role !=%'
    OR with_check::text LIKE '%role IN%'
    OR with_check::text LIKE '%role.%'
  )
ORDER BY tablename, policyname;

