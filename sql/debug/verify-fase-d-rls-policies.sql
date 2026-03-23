-- ============================================
-- Verificatie Fase D: RLS/Policies
-- ============================================
-- Dit script controleert of RLS policies correct zijn ingesteld voor multi-org isolatie

-- ============================================
-- Check 1: RLS Status
-- ============================================
SELECT 
    'RLS Status Check' AS check_type,
    tablename,
    rowsecurity AS rls_enabled
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN ('users', 'pilgrims', 'guides', 'trips', 'trip_pilgrims')
ORDER BY tablename;
-- Verwachting: Alle tabellen moeten rowsecurity = 't' (true) hebben

-- ============================================
-- Check 2: Bestaande Policies voor public.users
-- ============================================
SELECT 
    'Users Policies' AS check_type,
    policyname,
    cmd,
    permissive,
    qual AS using_expression,
    with_check AS with_check_expression
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename = 'users'
ORDER BY policyname;
-- Verwachting: Policies moeten organisatie_id checks bevatten

-- ============================================
-- Check 3: Bestaande Policies voor public.pilgrims
-- ============================================
SELECT 
    'Pilgrims Policies' AS check_type,
    policyname,
    cmd,
    permissive,
    qual AS using_expression,
    with_check AS with_check_expression
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename = 'pilgrims'
ORDER BY policyname;
-- Verwachting: Policies moeten organisatie_id checks bevatten

-- ============================================
-- Check 4: Bestaande Policies voor public.guides
-- ============================================
SELECT 
    'Guides Policies' AS check_type,
    policyname,
    cmd,
    permissive,
    qual AS using_expression,
    with_check AS with_check_expression
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename = 'guides'
ORDER BY policyname;
-- Verwachting: Policies moeten organisatie_id checks bevatten

-- ============================================
-- Check 5: Bestaande Policies voor public.trips
-- ============================================
SELECT 
    'Trips Policies' AS check_type,
    policyname,
    cmd,
    permissive,
    qual AS using_expression,
    with_check AS with_check_expression
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename = 'trips'
ORDER BY policyname;
-- Verwachting: Policies moeten organisatie_id checks bevatten

-- ============================================
-- Check 6: Bestaande Policies voor public.trip_pilgrims
-- ============================================
SELECT 
    'Trip Pilgrims Policies' AS check_type,
    policyname,
    cmd,
    permissive,
    qual AS using_expression,
    with_check AS with_check_expression
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename = 'trip_pilgrims'
ORDER BY policyname;
-- Verwachting: Policies moeten organisatie_id checks bevatten

-- ============================================
-- Check 7: Policies met organisatie_id checks
-- ============================================
SELECT 
    'Policies with organisatie_id' AS check_type,
    tablename,
    policyname,
    cmd
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('users', 'pilgrims', 'guides', 'trips', 'trip_pilgrims')
  AND (
    qual::text ILIKE '%organisatie_id%'
    OR with_check::text ILIKE '%organisatie_id%'
  )
ORDER BY tablename, policyname;
-- Verwachting: Alle relevante policies moeten organisatie_id checks bevatten

-- ============================================
-- Check 8: Policies met array role checks
-- ============================================
SELECT 
    'Policies with array role checks' AS check_type,
    tablename,
    policyname,
    cmd
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('users', 'pilgrims', 'guides', 'trips', 'trip_pilgrims')
  AND (
    qual::text ILIKE '%role && ARRAY%'
    OR with_check::text ILIKE '%role && ARRAY%'
  )
ORDER BY tablename, policyname;
-- Verwachting: Policies moeten array-based role checks gebruiken (Fase C)

-- ============================================
-- Check 9: Totaal aantal policies per tabel
-- ============================================
SELECT 
    'Policy Count' AS check_type,
    tablename,
    COUNT(*) AS policy_count
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('users', 'pilgrims', 'guides', 'trips', 'trip_pilgrims')
GROUP BY tablename
ORDER BY tablename;
-- Verwachting: Elke tabel moet minimaal SELECT policies hebben

-- ============================================
-- Check 10: Admin policies (admin moet alles kunnen zien)
-- ============================================
SELECT 
    'Admin Policies' AS check_type,
    tablename,
    policyname,
    cmd
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('users', 'pilgrims', 'guides', 'trips', 'trip_pilgrims')
  AND (
    qual::text ILIKE '%admin%'
    OR with_check::text ILIKE '%admin%'
    OR policyname ILIKE '%admin%'
  )
ORDER BY tablename, policyname;
-- Verwachting: Admin policies moeten bestaan voor volledige toegang

-- ============================================
-- Samenvatting
-- ============================================
SELECT 
    'Summary' AS check_type,
    COUNT(DISTINCT tablename) AS tables_with_policies,
    COUNT(*) AS total_policies
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('users', 'pilgrims', 'guides', 'trips', 'trip_pilgrims');

