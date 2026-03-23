-- ============================================
-- Fase C - Stap C.1: Analyseer Huidige Role Kolom
-- ============================================

-- Check huidige datatype van role kolom
SELECT 
    column_name,
    data_type,
    column_default,
    is_nullable,
    character_maximum_length
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'users'
  AND column_name = 'role';

-- Check unieke waarden in role kolom
SELECT DISTINCT role, COUNT(*) as count
FROM public.users
GROUP BY role
ORDER BY count DESC;

-- Check constraints op role kolom
SELECT 
    conname AS constraint_name,
    contype AS constraint_type,
    pg_get_constraintdef(oid) AS constraint_definition
FROM pg_constraint
WHERE conrelid = 'public.users'::regclass
  AND conname LIKE '%role%';

-- Check indexes op role kolom
SELECT 
    indexname,
    indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename = 'users'
  AND indexdef LIKE '%role%';

