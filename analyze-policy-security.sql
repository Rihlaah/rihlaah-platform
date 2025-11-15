-- ============================================
-- Analyseer Policy Security - Check of policies veilig zijn
-- ============================================
-- Dit script analyseert policies die GEEN directe organisatie_id check hebben
-- maar mogelijk wel indirect veilig zijn

-- ============================================
-- Stap 1: Haal volledige policy definities op
-- ============================================

-- Guides policies
SELECT 
    'guides' AS table_name,
    policyname,
    cmd,
    qual AS policy_definition,
    with_check AS with_check_definition
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename = 'guides'
  AND policyname IN (
    'Guides can view their own data',
    'Guides can update their own data',
    'Organisators can create guides in their organisation',
    'Organisators can insert their guides'
  )
ORDER BY policyname;

-- Pilgrims policies
SELECT 
    'pilgrims' AS table_name,
    policyname,
    cmd,
    qual AS policy_definition,
    with_check AS with_check_definition
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename = 'pilgrims'
  AND policyname IN (
    'Pilgrims can view their own data',
    'Pilgrims can update their own data',
    'Organisators can create pilgrims for their organisation'
  )
ORDER BY policyname;

-- Users policies (self-access)
SELECT 
    'users' AS table_name,
    policyname,
    cmd,
    qual AS policy_definition,
    with_check AS with_check_definition
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename = 'users'
  AND policyname IN (
    'Users can view their own data',
    'Users can view their own record',
    'Users can update their own data',
    'users_select_self'
  )
ORDER BY policyname;

-- ============================================
-- Stap 2: Analyseer of policies indirect veilig zijn
-- ============================================

-- Check guides "own data" policies
-- Deze checken waarschijnlijk: auth_user_id = auth.uid()
-- Dit is veilig omdat guides.auth_user_id uniek is per guide
-- EN guides.organisatie_id is altijd consistent met de guide's organisatie
SELECT 
    'Security Analysis: Guides own data policies' AS analysis_type,
    CASE 
        WHEN qual::text LIKE '%auth_user_id%' AND qual::text LIKE '%auth.uid()%' THEN 
            '✅ Veilig: Checkt auth_user_id (guide kan alleen eigen record zien)'
        WHEN qual::text LIKE '%organisatie_id%' THEN 
            '✅ Veilig: Checkt organisatie_id direct'
        ELSE 
            '⚠️ Onbekend: Controleer handmatig'
    END AS security_status,
    policyname,
    qual::text AS policy_logic
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename = 'guides'
  AND policyname IN (
    'Guides can view their own data',
    'Guides can update their own data'
  );

-- Check pilgrims "own data" policies
SELECT 
    'Security Analysis: Pilgrims own data policies' AS analysis_type,
    CASE 
        WHEN qual::text LIKE '%auth_user_id%' AND qual::text LIKE '%auth.uid()%' THEN 
            '✅ Veilig: Checkt auth_user_id (pilgrim kan alleen eigen record zien)'
        WHEN qual::text LIKE '%organisatie_id%' THEN 
            '✅ Veilig: Checkt organisatie_id direct'
        ELSE 
            '⚠️ Onbekend: Controleer handmatig'
    END AS security_status,
    policyname,
    qual::text AS policy_logic
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename = 'pilgrims'
  AND policyname IN (
    'Pilgrims can view their own data',
    'Pilgrims can update their own data'
  );

-- Check organisator create policies
-- Deze zijn KRITIEK - moeten organisatie_id checken
SELECT 
    'Security Analysis: Organisator create policies' AS analysis_type,
    CASE 
        WHEN qual::text LIKE '%organisatie_id%' OR with_check::text LIKE '%organisatie_id%' THEN 
            '✅ Veilig: Checkt organisatie_id'
        WHEN qual::text LIKE '%users%' AND (qual::text LIKE '%organisatie_id%' OR qual::text LIKE '%EXISTS%') THEN 
            '✅ Waarschijnlijk veilig: Checkt organisatie_id via users tabel'
        ELSE 
            '❌ MOGELIJK PROBLEEM: Geen organisatie_id check gevonden'
    END AS security_status,
    policyname,
    cmd,
    qual::text AS policy_logic,
    with_check::text AS with_check_logic
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('guides', 'pilgrims')
  AND policyname LIKE '%create%' OR policyname LIKE '%insert%'
ORDER BY tablename, policyname;

-- Check users "own data" policies
SELECT 
    'Security Analysis: Users own data policies' AS analysis_type,
    CASE 
        WHEN qual::text LIKE '%auth_user_id%' AND qual::text LIKE '%auth.uid()%' THEN 
            '✅ Veilig: Checkt auth_user_id (user kan alleen eigen record zien)'
        WHEN qual::text LIKE '%organisatie_id%' THEN 
            '✅ Veilig: Checkt organisatie_id direct'
        ELSE 
            '⚠️ Onbekend: Controleer handmatig'
    END AS security_status,
    policyname,
    qual::text AS policy_logic
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename = 'users'
  AND policyname IN (
    'Users can view their own data',
    'Users can view their own record',
    'Users can update their own data',
    'users_select_self'
  );

-- ============================================
-- Stap 3: Test of policies daadwerkelijk isolatie bieden
-- ============================================

-- Simuleer: Kan een guide van org A een guide van org B zien?
-- (Dit vereist admin privileges om RLS te omzeilen voor test)
-- In werkelijkheid zou RLS dit moeten blokkeren

-- Check of guides.auth_user_id uniek is per organisatie
-- (Als dit zo is, dan is auth_user_id check voldoende)
SELECT 
    'Data Integrity Check: Guide auth_user_id per organisatie' AS check_type,
    COUNT(*) AS total_guides,
    COUNT(DISTINCT auth_user_id) AS unique_auth_user_ids,
    COUNT(DISTINCT organisatie_id) AS unique_organisaties,
    CASE 
        WHEN COUNT(*) = COUNT(DISTINCT auth_user_id) THEN 
            '✅ auth_user_id is uniek - auth_user_id check is voldoende'
        ELSE 
            '⚠️ auth_user_id is NIET uniek - organisatie_id check is nodig'
    END AS security_implication
FROM public.guides
WHERE auth_user_id IS NOT NULL;

-- Check of pilgrims.auth_user_id uniek is per organisatie
SELECT 
    'Data Integrity Check: Pilgrim auth_user_id per organisatie' AS check_type,
    COUNT(*) AS total_pilgrims,
    COUNT(DISTINCT auth_user_id) AS unique_auth_user_ids,
    COUNT(DISTINCT organisatie_id) AS unique_organisaties,
    CASE 
        WHEN COUNT(*) = COUNT(DISTINCT auth_user_id) THEN 
            '✅ auth_user_id is uniek - auth_user_id check is voldoende'
        ELSE 
            '⚠️ auth_user_id is NIET uniek - organisatie_id check is nodig'
    END AS security_implication
FROM public.pilgrims
WHERE auth_user_id IS NOT NULL;

-- Check of er guides/pilgrims zijn met zelfde auth_user_id maar verschillende organisaties
-- (Dit zou een probleem zijn in multi-org model)
SELECT 
    'Multi-Org Check: Guides met zelfde auth_user_id in verschillende orgs' AS check_type,
    auth_user_id,
    COUNT(DISTINCT organisatie_id) AS organisatie_count,
    STRING_AGG(DISTINCT organisatie_id::text, ', ') AS organisatie_ids
FROM public.guides
WHERE auth_user_id IS NOT NULL
GROUP BY auth_user_id
HAVING COUNT(DISTINCT organisatie_id) > 1;

SELECT 
    'Multi-Org Check: Pilgrims met zelfde auth_user_id in verschillende orgs' AS check_type,
    auth_user_id,
    COUNT(DISTINCT organisatie_id) AS organisatie_count,
    STRING_AGG(DISTINCT organisatie_id::text, ', ') AS organisatie_ids
FROM public.pilgrims
WHERE auth_user_id IS NOT NULL
GROUP BY auth_user_id
HAVING COUNT(DISTINCT organisatie_id) > 1;

