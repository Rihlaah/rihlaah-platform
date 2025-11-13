-- ============================================
-- Fase C - Drop alle RLS Policies die 'role' kolom gebruiken
-- ============================================
-- Dit script verwijdert dynamisch alle policies die de role kolom gebruiken
-- Voer dit uit VOOR de database migratie

DO $$
DECLARE
    policy_record RECORD;
BEGIN
    -- Loop door alle policies die role gebruiken (public schema)
    FOR policy_record IN
        SELECT 
            schemaname,
            tablename,
            policyname
        FROM pg_policies
        WHERE schemaname = 'public'
          AND (
            qual::text LIKE '%role%' 
            OR qual::text LIKE '%"role"%'
            OR qual::text LIKE '%role =%'
            OR qual::text LIKE '%role !=%'
            OR qual::text LIKE '%role IN%'
            OR qual::text LIKE '%role.%'
            OR with_check::text LIKE '%role%'
            OR with_check::text LIKE '%"role"%'
            OR with_check::text LIKE '%role =%'
            OR with_check::text LIKE '%role !=%'
            OR with_check::text LIKE '%role IN%'
            OR with_check::text LIKE '%role.%'
          )
    LOOP
        -- Drop de policy
        EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', 
            policy_record.policyname, 
            policy_record.schemaname, 
            policy_record.tablename);
        
        RAISE NOTICE 'Dropped policy: % on %.%', 
            policy_record.policyname, 
            policy_record.schemaname, 
            policy_record.tablename;
    END LOOP;
    
    RAISE NOTICE 'All public schema policies using role column have been dropped';
    
    -- Loop door alle policies die role gebruiken (storage schema)
    FOR policy_record IN
        SELECT 
            schemaname,
            tablename,
            policyname
        FROM pg_policies
        WHERE schemaname = 'storage'
          AND (
            qual::text LIKE '%role%' 
            OR qual::text LIKE '%"role"%'
            OR qual::text LIKE '%role =%'
            OR qual::text LIKE '%role !=%'
            OR qual::text LIKE '%role IN%'
            OR qual::text LIKE '%role.%'
            OR with_check::text LIKE '%role%'
            OR with_check::text LIKE '%"role"%'
            OR with_check::text LIKE '%role =%'
            OR with_check::text LIKE '%role !=%'
            OR with_check::text LIKE '%role IN%'
            OR with_check::text LIKE '%role.%'
          )
    LOOP
        -- Drop de policy
        EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', 
            policy_record.policyname, 
            policy_record.schemaname, 
            policy_record.tablename);
        
        RAISE NOTICE 'Dropped storage policy: % on %.%', 
            policy_record.policyname, 
            policy_record.schemaname, 
            policy_record.tablename;
    END LOOP;
    
    RAISE NOTICE 'All storage policies using role column have been dropped';
END $$;

-- Verificatie: Check of er nog policies zijn die role gebruiken (public schema)
SELECT 
    schemaname,
    tablename,
    policyname
FROM pg_policies
WHERE schemaname = 'public'
  AND (
    qual::text LIKE '%role%' 
    OR qual::text LIKE '%"role"%'
    OR qual::text LIKE '%role =%'
    OR qual::text LIKE '%role !=%'
    OR qual::text LIKE '%role IN%'
    OR qual::text LIKE '%role.%'
    OR with_check::text LIKE '%role%'
    OR with_check::text LIKE '%"role"%'
    OR with_check::text LIKE '%role =%'
    OR with_check::text LIKE '%role !=%'
    OR with_check::text LIKE '%role IN%'
    OR with_check::text LIKE '%role.%'
  );
-- Moet 0 rows teruggeven

-- Verificatie: Check of er nog policies zijn die role gebruiken (storage schema)
SELECT 
    schemaname,
    tablename,
    policyname
FROM pg_policies
WHERE schemaname = 'storage'
  AND (
    qual::text LIKE '%role%' 
    OR qual::text LIKE '%"role"%'
    OR qual::text LIKE '%role =%'
    OR qual::text LIKE '%role !=%'
    OR qual::text LIKE '%role IN%'
    OR qual::text LIKE '%role.%'
    OR with_check::text LIKE '%role%'
    OR with_check::text LIKE '%"role"%'
    OR with_check::text LIKE '%role =%'
    OR with_check::text LIKE '%role !=%'
    OR with_check::text LIKE '%role IN%'
    OR with_check::text LIKE '%role.%'
  );
-- Moet 0 rows teruggeven

