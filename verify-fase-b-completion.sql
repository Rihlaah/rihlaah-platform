-- ============================================
-- Verificatie Script: Fase B Compleet
-- ============================================
-- Dit script controleert of alle stappen van Fase B correct zijn uitgevoerd
-- Voer dit uit in Supabase SQL Editor na voltooiing van Fase B

-- ============================================
-- Check 1: Unique Constraints op auth_user_id VERWIJDERD
-- ============================================
SELECT 
    'Check 1: Unique constraints op auth_user_id' AS check_name,
    CASE 
        WHEN COUNT(*) = 0 THEN '✅ PASS: Geen unique constraints op auth_user_id'
        ELSE '❌ FAIL: Er zijn nog unique constraints op auth_user_id'
    END AS result,
    COUNT(*) AS constraint_count,
    STRING_AGG(conname, ', ') AS constraint_names
FROM pg_constraint c
JOIN pg_class t ON c.conrelid = t.oid
JOIN pg_namespace n ON t.relnamespace = n.oid
JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY(c.conkey)
WHERE n.nspname = 'public'
  AND t.relname IN ('users', 'pilgrims', 'guides')
  AND a.attname = 'auth_user_id'
  AND c.contype = 'u';

-- ============================================
-- Check 2: Unique Email Indexes per Organisatie AANGEMAAKT
-- ============================================
SELECT 
    'Check 2: Unique email indexes per organisatie' AS check_name,
    CASE 
        WHEN COUNT(*) = 3 THEN '✅ PASS: Alle 3 unique email indexes bestaan'
        ELSE '❌ FAIL: Niet alle unique email indexes bestaan'
    END AS result,
    COUNT(*) AS index_count,
    STRING_AGG(indexname, ', ') AS index_names
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename IN ('users', 'pilgrims', 'guides')
  AND indexname IN (
    'unique_user_email_per_org',
    'unique_pilgrim_email_per_org',
    'unique_guide_email_per_org'
  );

-- ============================================
-- Check 3: Globale Email Unique Constraints VERWIJDERD
-- ============================================
SELECT 
    'Check 3: Globale email unique constraints verwijderd' AS check_name,
    CASE 
        WHEN COUNT(*) = 0 THEN '✅ PASS: Geen globale email unique constraints'
        ELSE '❌ FAIL: Er zijn nog globale email unique constraints'
    END AS result,
    COUNT(*) AS constraint_count,
    STRING_AGG(conname, ', ') AS constraint_names
FROM pg_constraint c
JOIN pg_class t ON c.conrelid = t.oid
JOIN pg_namespace n ON t.relnamespace = n.oid
WHERE n.nspname = 'public'
  AND t.relname IN ('users', 'pilgrims', 'guides')
  AND conname IN ('users_email_key', 'pilgrims_email_key', 'guides_email_key')
  AND contype = 'u';

-- ============================================
-- Check 4: Performance Indexes AANGEMAAKT
-- ============================================
SELECT 
    'Check 4: Performance indexes' AS check_name,
    CASE 
        WHEN COUNT(*) >= 9 THEN '✅ PASS: Alle performance indexes bestaan'
        ELSE '❌ FAIL: Niet alle performance indexes bestaan'
    END AS result,
    COUNT(*) AS index_count,
    STRING_AGG(indexname, ', ' ORDER BY tablename, indexname) AS index_names
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename IN ('users', 'pilgrims', 'guides')
  AND (
    indexname LIKE 'idx_%_organisatie_id' OR
    indexname LIKE 'idx_%_auth_user_id' OR
    indexname LIKE 'idx_%_org_auth'
  );

-- ============================================
-- Check 5: Database Triggers - Multi-Org Support
-- ============================================
SELECT 
    'Check 5: Database triggers (multi-org support)' AS check_name,
    CASE 
        WHEN 
            prosrc LIKE '%organisatie_id = NEW.organisatie_id%' AND
            proname = 'sync_pilgrim_names_to_users'
        THEN '✅ PASS: sync_pilgrim_names_to_users heeft organisatie_id filter'
        WHEN proname = 'sync_pilgrim_names_to_users' THEN '❌ FAIL: sync_pilgrim_names_to_users mist organisatie_id filter'
        ELSE '⚠️ WARNING: sync_pilgrim_names_to_users functie niet gevonden'
    END AS pilgrim_trigger_result
FROM pg_proc
WHERE proname = 'sync_pilgrim_names_to_users'
LIMIT 1;

SELECT 
    'Check 5: Database triggers (multi-org support)' AS check_name,
    CASE 
        WHEN 
            prosrc LIKE '%organisatie_id = NEW.organisatie_id%' AND
            proname = 'sync_guide_names_to_users'
        THEN '✅ PASS: sync_guide_names_to_users heeft organisatie_id filter'
        WHEN proname = 'sync_guide_names_to_users' THEN '❌ FAIL: sync_guide_names_to_users mist organisatie_id filter'
        ELSE '⚠️ WARNING: sync_guide_names_to_users functie niet gevonden'
    END AS guide_trigger_result
FROM pg_proc
WHERE proname = 'sync_guide_names_to_users'
LIMIT 1;

-- ============================================
-- Check 6: Samenvatting - Alle Checks
-- ============================================
SELECT 
    '=== SAMENVATTING FASE B ===' AS summary,
    'Voer alle bovenstaande checks uit en controleer of alle resultaten ✅ PASS tonen' AS instruction;

-- ============================================
-- Optionele Check: Test Multi-Org Functionaliteit
-- ============================================
-- Deze check test of je daadwerkelijk meerdere users met dezelfde auth_user_id kunt hebben
-- (in verschillende organisaties)
SELECT 
    'Optionele Check: Multi-org test data' AS check_name,
    CASE 
        WHEN COUNT(DISTINCT auth_user_id) < COUNT(*) THEN 
            '✅ PASS: Er zijn users met dezelfde auth_user_id in verschillende organisaties'
        ELSE 
            'ℹ️ INFO: Nog geen test data met meerdere users per auth_user_id'
    END AS result,
    COUNT(*) AS total_users,
    COUNT(DISTINCT auth_user_id) AS unique_auth_user_ids,
    COUNT(*) - COUNT(DISTINCT auth_user_id) AS duplicate_auth_user_ids
FROM public.users
WHERE auth_user_id IS NOT NULL;

