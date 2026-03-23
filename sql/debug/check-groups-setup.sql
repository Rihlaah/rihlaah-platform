-- ============================================
-- GROUPS SETUP DIAGNOSTIC SCRIPT
-- ============================================
-- This script checks what parts of the groups setup are working

-- ============================================
-- 1. Check if tables exist
-- ============================================

SELECT 'TABLE CHECK:' as info;

SELECT 
    table_name,
    CASE 
        WHEN table_name = 'groups' THEN '✅ Groups table exists'
        WHEN table_name = 'group_pilgrims' THEN '✅ Group pilgrims table exists'
        ELSE '❌ Table not found'
    END as status
FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name IN ('groups', 'group_pilgrims')
ORDER BY table_name;

-- ============================================
-- 2. Check table structure
-- ============================================

SELECT 'TABLE STRUCTURE CHECK:' as info;

-- Check groups table columns
SELECT 
    'groups' as table_name,
    column_name,
    data_type,
    is_nullable
FROM information_schema.columns 
WHERE table_schema = 'public' 
AND table_name = 'groups'
ORDER BY ordinal_position;

-- Check group_pilgrims table columns
SELECT 
    'group_pilgrims' as table_name,
    column_name,
    data_type,
    is_nullable
FROM information_schema.columns 
WHERE table_schema = 'public' 
AND table_name = 'group_pilgrims'
ORDER BY ordinal_position;

-- ============================================
-- 3. Check RLS status
-- ============================================

SELECT 'RLS STATUS CHECK:' as info;

SELECT 
    schemaname,
    tablename,
    rowsecurity as rls_enabled,
    CASE 
        WHEN rowsecurity THEN '✅ RLS enabled'
        ELSE '❌ RLS disabled'
    END as status
FROM pg_tables 
WHERE schemaname = 'public' 
AND tablename IN ('groups', 'group_pilgrims')
ORDER BY tablename;

-- ============================================
-- 4. Check RLS policies
-- ============================================

SELECT 'RLS POLICIES CHECK:' as info;

SELECT 
    tablename,
    policyname,
    permissive,
    roles,
    cmd,
    qual,
    with_check
FROM pg_policies 
WHERE schemaname = 'public' 
AND tablename IN ('groups', 'group_pilgrims')
ORDER BY tablename, policyname;

-- ============================================
-- 5. Check indexes
-- ============================================

SELECT 'INDEXES CHECK:' as info;

SELECT 
    schemaname,
    tablename,
    indexname,
    indexdef
FROM pg_indexes 
WHERE schemaname = 'public' 
AND tablename IN ('groups', 'group_pilgrims')
ORDER BY tablename, indexname;

-- ============================================
-- 6. Check triggers
-- ============================================

SELECT 'TRIGGERS CHECK:' as info;

SELECT 
    trigger_name,
    event_manipulation,
    event_object_table,
    action_statement
FROM information_schema.triggers 
WHERE trigger_schema = 'public' 
AND event_object_table IN ('groups', 'group_pilgrims')
ORDER BY event_object_table, trigger_name;

-- ============================================
-- 7. Test basic operations (if tables exist)
-- ============================================

SELECT 'BASIC OPERATIONS TEST:' as info;

-- Test if we can select from groups table
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'groups' AND table_schema = 'public') THEN
        RAISE NOTICE '✅ Groups table exists - can perform SELECT';
        PERFORM COUNT(*) FROM public.groups;
        RAISE NOTICE '✅ Groups table is accessible';
    ELSE
        RAISE NOTICE '❌ Groups table does not exist';
    END IF;
    
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'group_pilgrims' AND table_schema = 'public') THEN
        RAISE NOTICE '✅ Group pilgrims table exists - can perform SELECT';
        PERFORM COUNT(*) FROM public.group_pilgrims;
        RAISE NOTICE '✅ Group pilgrims table is accessible';
    ELSE
        RAISE NOTICE '❌ Group pilgrims table does not exist';
    END IF;
EXCEPTION
    WHEN OTHERS THEN
        RAISE NOTICE '❌ Error accessing tables: %', SQLERRM;
END $$;
