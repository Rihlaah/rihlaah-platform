-- ============================================
-- Find all RLS policies that use the 'role' column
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
WHERE schemaname = 'public'
  AND (
    qual::text LIKE '%role%' 
    OR qual::text LIKE '%"role"%'
    OR qual::text LIKE '%role =%'
    OR qual::text LIKE '%role !=%'
    OR qual::text LIKE '%role IN%'
    OR qual::text LIKE '%role.%'
  )
ORDER BY tablename, policyname;

-- Also check with_checks (for INSERT/UPDATE policies)
SELECT 
    schemaname,
    tablename,
    policyname,
    permissive,
    roles,
    cmd,
    with_check AS policy_definition
FROM pg_policies
WHERE schemaname = 'public'
  AND (
    with_check::text LIKE '%role%' 
    OR with_check::text LIKE '%"role"%'
    OR with_check::text LIKE '%role =%'
    OR with_check::text LIKE '%role !=%'
    OR with_check::text LIKE '%role IN%'
    OR with_check::text LIKE '%role.%'
  )
ORDER BY tablename, policyname;

