-- ============================================
-- Fase D - Finale Verificatie
-- ============================================
-- Dit script verifieert dat alle Fase D requirements zijn voldaan

-- ============================================
-- Check 1: Users Policies met organisatie_id
-- ============================================
SELECT 
    'Users Policies met organisatie_id' AS check_type,
    policyname,
    cmd,
    qual AS using_expression,
    with_check AS with_check_expression
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename = 'users'
  AND (
    qual::text ILIKE '%organisatie_id%'
    OR with_check::text ILIKE '%organisatie_id%'
  )
ORDER BY cmd, policyname;
-- Verwachting: 4 policies (SELECT, INSERT, UPDATE, DELETE)

-- ============================================
-- Check 2: Users Policies met array role checks
-- ============================================
SELECT 
    'Users Policies met array role checks' AS check_type,
    policyname,
    cmd
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename = 'users'
  AND (
    qual::text ILIKE '%role && ARRAY%'
    OR with_check::text ILIKE '%role && ARRAY%'
  )
ORDER BY cmd, policyname;
-- Verwachting: 3 policies (INSERT, UPDATE, DELETE)

-- ============================================
-- Check 3: Alle tabellen hebben policies met organisatie_id
-- ============================================
SELECT 
    'Tabel Policies met organisatie_id' AS check_type,
    tablename,
    COUNT(*) AS policies_count
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('users', 'pilgrims', 'guides', 'trips', 'trip_pilgrims')
  AND (
    qual::text ILIKE '%organisatie_id%'
    OR with_check::text ILIKE '%organisatie_id%'
  )
GROUP BY tablename
ORDER BY tablename;
-- Verwachting: Alle 5 tabellen moeten policies hebben

-- ============================================
-- Check 4: Alle tabellen hebben policies met array role checks
-- ============================================
SELECT 
    'Tabel Policies met array role checks' AS check_type,
    tablename,
    COUNT(*) AS policies_count
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('users', 'pilgrims', 'guides', 'trips', 'trip_pilgrims')
  AND (
    qual::text ILIKE '%role && ARRAY%'
    OR with_check::text ILIKE '%role && ARRAY%'
  )
GROUP BY tablename
ORDER BY tablename;
-- Verwachting: Alle 5 tabellen moeten policies hebben

-- ============================================
-- Check 5: Samenvatting - Totaal aantal policies per tabel
-- ============================================
SELECT 
    'Totaal Policies per Tabel' AS check_type,
    tablename,
    COUNT(*) AS total_policies
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('users', 'pilgrims', 'guides', 'trips', 'trip_pilgrims')
GROUP BY tablename
ORDER BY tablename;

-- ============================================
-- Check 6: Admin Policies (moeten bestaan voor volledige toegang)
-- ============================================
SELECT 
    'Admin Policies' AS check_type,
    tablename,
    COUNT(*) AS admin_policies_count
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('users', 'pilgrims', 'guides', 'trips', 'trip_pilgrims')
  AND (
    qual::text ILIKE '%admin%'
    OR with_check::text ILIKE '%admin%'
    OR policyname ILIKE '%admin%'
  )
GROUP BY tablename
ORDER BY tablename;
-- Verwachting: Alle 5 tabellen moeten admin policies hebben

