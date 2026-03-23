-- ============================================
-- Test Script Fase D: RLS Policies
-- ============================================
-- Dit script bevat verificatie queries voor RLS policies
-- Pas de variabelen aan naar echte IDs uit je database

-- ============================================
-- Stap 0: Setup Test Data IDs
-- ============================================
-- Vervang deze met echte IDs uit je database:

-- Organisatie A
-- SELECT id INTO @org_a_id FROM public.organisaties WHERE bedrijfsnaam = 'Organisatie A' LIMIT 1;
-- SELECT auth_user_id INTO @org_a_organisator_auth_id FROM public.users WHERE role && ARRAY['organisator']::text[] AND organisatie_id = @org_a_id LIMIT 1;
-- SELECT auth_user_id INTO @org_a_pilgrim_auth_id FROM public.users WHERE role && ARRAY['pilgrim']::text[] AND organisatie_id = @org_a_id LIMIT 1;
-- SELECT auth_user_id INTO @org_a_guide_auth_id FROM public.users WHERE role && ARRAY['guide']::text[] AND organisatie_id = @org_a_id LIMIT 1;
-- SELECT id INTO @org_a_trip_id FROM public.trips WHERE organisatie_id = @org_a_id LIMIT 1;

-- Organisatie B
-- SELECT id INTO @org_b_id FROM public.organisaties WHERE bedrijfsnaam = 'Organisatie B' LIMIT 1;
-- SELECT auth_user_id INTO @org_b_organisator_auth_id FROM public.users WHERE role && ARRAY['organisator']::text[] AND organisatie_id = @org_b_id LIMIT 1;
-- SELECT auth_user_id INTO @org_b_pilgrim_auth_id FROM public.users WHERE role && ARRAY['pilgrim']::text[] AND organisatie_id = @org_b_id LIMIT 1;
-- SELECT auth_user_id INTO @org_b_guide_auth_id FROM public.users WHERE role && ARRAY['guide']::text[] AND organisatie_id = @org_b_id LIMIT 1;
-- SELECT id INTO @org_b_trip_id FROM public.trips WHERE organisatie_id = @org_b_id LIMIT 1;

-- Admin
-- SELECT auth_user_id INTO @admin_auth_id FROM public.users WHERE role && ARRAY['admin']::text[] LIMIT 1;

-- ============================================
-- Test 1: Verificatie Test Data
-- ============================================

-- Check organisaties
SELECT 
    'Organisaties' AS test_type,
    id,
    bedrijfsnaam
FROM public.organisaties
ORDER BY bedrijfsnaam;

-- Check users per organisatie
SELECT 
    'Users per Organisatie' AS test_type,
    u.id,
    u.email,
    u.role,
    u.organisatie_id,
    o.bedrijfsnaam
FROM public.users u
JOIN public.organisaties o ON u.organisatie_id = o.id
ORDER BY o.bedrijfsnaam, u.email;

-- Check pilgrims per organisatie
SELECT 
    'Pilgrims per Organisatie' AS test_type,
    p.id,
    p.voornaam,
    p.achternaam,
    p.organisatie_id,
    o.bedrijfsnaam
FROM public.pilgrims p
JOIN public.organisaties o ON p.organisatie_id = o.id
ORDER BY o.bedrijfsnaam, p.achternaam, p.voornaam;

-- Check guides per organisatie
SELECT 
    'Guides per Organisatie' AS test_type,
    g.id,
    g.voornaam,
    g.achternaam,
    g.organisatie_id,
    o.bedrijfsnaam
FROM public.guides g
JOIN public.organisaties o ON g.organisatie_id = o.id
ORDER BY o.bedrijfsnaam, g.achternaam, g.voornaam;

-- Check trips per organisatie
SELECT 
    'Trips per Organisatie' AS test_type,
    t.id,
    t.reisnaam,
    t.organisatie_id,
    o.bedrijfsnaam
FROM public.trips t
JOIN public.organisaties o ON t.organisatie_id = o.id
ORDER BY o.bedrijfsnaam, t.reisnaam;

-- ============================================
-- Test 2: Users Policies - Organisator Isolatie
-- ============================================

-- Test 2.1: Check hoeveel users per organisatie (zonder RLS context)
-- Vervang 'org-a-id' met echte organisatie ID
SELECT 
    'Users Count per Org' AS test_type,
    o.bedrijfsnaam,
    COUNT(u.id) AS user_count
FROM public.organisaties o
LEFT JOIN public.users u ON u.organisatie_id = o.id
GROUP BY o.id, o.bedrijfsnaam
ORDER BY o.bedrijfsnaam;

-- Test 2.2: Check users met organisatie_id in policies
-- (Dit toont welke users zichtbaar zouden zijn voor een organisator)
-- Vervang 'organisator-auth-id' met echte auth_user_id van een organisator
SELECT 
    'Users zichtbaar voor Organisator' AS test_type,
    u.id,
    u.email,
    u.role,
    u.organisatie_id,
    o.bedrijfsnaam
FROM public.users u
JOIN public.organisaties o ON u.organisatie_id = o.id
WHERE u.organisatie_id IN (
    SELECT organisatie_id 
    FROM public.users 
    WHERE auth_user_id = 'VERVANG_MET_ORGANISATOR_AUTH_ID'  -- Pas aan!
    LIMIT 1
)
ORDER BY u.email;

-- ============================================
-- Test 3: Pilgrims Policies - Organisator Isolatie
-- ============================================

-- Test 3.1: Check hoeveel pilgrims per organisatie
SELECT 
    'Pilgrims Count per Org' AS test_type,
    o.bedrijfsnaam,
    COUNT(p.id) AS pilgrim_count
FROM public.organisaties o
LEFT JOIN public.pilgrims p ON p.organisatie_id = o.id
GROUP BY o.id, o.bedrijfsnaam
ORDER BY o.bedrijfsnaam;

-- Test 3.2: Check pilgrims zichtbaar voor organisator
-- Vervang 'organisator-auth-id' met echte auth_user_id
SELECT 
    'Pilgrims zichtbaar voor Organisator' AS test_type,
    p.id,
    p.voornaam,
    p.achternaam,
    p.organisatie_id,
    o.bedrijfsnaam
FROM public.pilgrims p
JOIN public.organisaties o ON p.organisatie_id = o.id
WHERE p.organisatie_id IN (
    SELECT organisatie_id 
    FROM public.users 
    WHERE auth_user_id = 'VERVANG_MET_ORGANISATOR_AUTH_ID'  -- Pas aan!
    LIMIT 1
)
ORDER BY p.achternaam, p.voornaam;

-- ============================================
-- Test 4: Guides Policies - Organisator Isolatie
-- ============================================

-- Test 4.1: Check hoeveel guides per organisatie
SELECT 
    'Guides Count per Org' AS test_type,
    o.bedrijfsnaam,
    COUNT(g.id) AS guide_count
FROM public.organisaties o
LEFT JOIN public.guides g ON g.organisatie_id = o.id
GROUP BY o.id, o.bedrijfsnaam
ORDER BY o.bedrijfsnaam;

-- Test 4.2: Check guides zichtbaar voor organisator
-- Vervang 'organisator-auth-id' met echte auth_user_id
SELECT 
    'Guides zichtbaar voor Organisator' AS test_type,
    g.id,
    g.voornaam,
    g.achternaam,
    g.organisatie_id,
    o.bedrijfsnaam
FROM public.guides g
JOIN public.organisaties o ON g.organisatie_id = o.id
WHERE g.organisatie_id IN (
    SELECT organisatie_id 
    FROM public.users 
    WHERE auth_user_id = 'VERVANG_MET_ORGANISATOR_AUTH_ID'  -- Pas aan!
    LIMIT 1
)
ORDER BY g.achternaam, g.voornaam;

-- ============================================
-- Test 5: Trips Policies - Organisator Isolatie
-- ============================================

-- Test 5.1: Check hoeveel trips per organisatie
SELECT 
    'Trips Count per Org' AS test_type,
    o.bedrijfsnaam,
    COUNT(t.id) AS trip_count
FROM public.organisaties o
LEFT JOIN public.trips t ON t.organisatie_id = o.id
GROUP BY o.id, o.bedrijfsnaam
ORDER BY o.bedrijfsnaam;

-- Test 5.2: Check trips zichtbaar voor organisator
-- Vervang 'organisator-auth-id' met echte auth_user_id
SELECT 
    'Trips zichtbaar voor Organisator' AS test_type,
    t.id,
    t.reisnaam,
    t.organisatie_id,
    o.bedrijfsnaam
FROM public.trips t
JOIN public.organisaties o ON t.organisatie_id = o.id
WHERE t.organisatie_id IN (
    SELECT organisatie_id 
    FROM public.users 
    WHERE auth_user_id = 'VERVANG_MET_ORGANISATOR_AUTH_ID'  -- Pas aan!
    LIMIT 1
)
ORDER BY t.reisnaam;

-- ============================================
-- Test 6: Admin Policies - Volledige Toegang
-- ============================================

-- Test 6.1: Check of admin users bestaan
SELECT 
    'Admin Users' AS test_type,
    u.id,
    u.email,
    u.role,
    u.organisatie_id
FROM public.users u
WHERE u.role && ARRAY['admin']::text[]
ORDER BY u.email;

-- Test 6.2: Check totaal aantal records (admin zou alles moeten zien)
SELECT 
    'Totaal Records (Admin View)' AS test_type,
    'users' AS tabel,
    COUNT(*) AS total_count
FROM public.users
UNION ALL
SELECT 
    'Totaal Records (Admin View)' AS test_type,
    'pilgrims' AS tabel,
    COUNT(*) AS total_count
FROM public.pilgrims
UNION ALL
SELECT 
    'Totaal Records (Admin View)' AS test_type,
    'guides' AS tabel,
    COUNT(*) AS total_count
FROM public.guides
UNION ALL
SELECT 
    'Totaal Records (Admin View)' AS test_type,
    'trips' AS tabel,
    COUNT(*) AS total_count
FROM public.trips;

-- ============================================
-- Test 7: Array Role Checks
-- ============================================

-- Test 7.1: Check users met meerdere rollen
SELECT 
    'Users met Meerdere Rollen' AS test_type,
    u.id,
    u.email,
    u.role,
    array_length(u.role, 1) AS role_count,
    u.organisatie_id
FROM public.users u
WHERE array_length(u.role, 1) > 1
ORDER BY array_length(u.role, 1) DESC, u.email;

-- Test 7.2: Check users met specifieke rol (array check)
SELECT 
    'Users met Organisator Rol' AS test_type,
    u.id,
    u.email,
    u.role,
    u.organisatie_id
FROM public.users u
WHERE u.role && ARRAY['organisator']::text[]
ORDER BY u.email;

-- ============================================
-- Test 8: Policy Verificatie Queries
-- ============================================

-- Test 8.1: Check of alle tabellen policies hebben met organisatie_id
SELECT 
    'Policies met organisatie_id per Tabel' AS test_type,
    tablename,
    COUNT(*) AS policy_count
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('users', 'pilgrims', 'guides', 'trips', 'trip_pilgrims')
  AND (
    qual::text ILIKE '%organisatie_id%'
    OR with_check::text ILIKE '%organisatie_id%'
  )
GROUP BY tablename
ORDER BY tablename;

-- Test 8.2: Check of alle tabellen policies hebben met array role checks
SELECT 
    'Policies met array role checks per Tabel' AS test_type,
    tablename,
    COUNT(*) AS policy_count
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('users', 'pilgrims', 'guides', 'trips', 'trip_pilgrims')
  AND (
    qual::text ILIKE '%role && ARRAY%'
    OR with_check::text ILIKE '%role && ARRAY%'
  )
GROUP BY tablename
ORDER BY tablename;

-- ============================================
-- Test 9: Performance Check
-- ============================================

-- Test 9.1: EXPLAIN ANALYZE voor organisatie_id query
-- Vervang 'organisator-auth-id' met echte auth_user_id
EXPLAIN ANALYZE
SELECT u.*
FROM public.users u
WHERE u.organisatie_id IN (
    SELECT organisatie_id 
    FROM public.users 
    WHERE auth_user_id = 'VERVANG_MET_ORGANISATOR_AUTH_ID'  -- Pas aan!
    LIMIT 1
);

-- ============================================
-- Test 10: Samenvatting
-- ============================================

SELECT 
    'Samenvatting' AS test_type,
    'Totaal Organisaties' AS metric,
    COUNT(*)::text AS value
FROM public.organisaties
UNION ALL
SELECT 
    'Samenvatting' AS test_type,
    'Totaal Users' AS metric,
    COUNT(*)::text AS value
FROM public.users
UNION ALL
SELECT 
    'Samenvatting' AS test_type,
    'Totaal Pilgrims' AS metric,
    COUNT(*)::text AS value
FROM public.pilgrims
UNION ALL
SELECT 
    'Samenvatting' AS test_type,
    'Totaal Guides' AS metric,
    COUNT(*)::text AS value
FROM public.guides
UNION ALL
SELECT 
    'Samenvatting' AS test_type,
    'Totaal Trips' AS metric,
    COUNT(*)::text AS value
FROM public.trips;

