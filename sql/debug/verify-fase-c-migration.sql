-- ============================================
-- Verificatie: Is Fase C Database Migratie Uitgevoerd?
-- ============================================

-- Check 1: Wat is het huidige datatype van de role kolom?
SELECT 
    column_name,
    data_type,
    udt_name,
    column_default,
    is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'users'
  AND column_name = 'role';

-- Check 2: Hebben bestaande rows array formaat?
SELECT 
    id,
    email,
    role,
    pg_typeof(role) as role_type,
    array_length(role, 1) as role_count
FROM public.users
LIMIT 5;

-- Check 3: Bestaat de nieuwe constraint?
SELECT 
    conname AS constraint_name,
    contype AS constraint_type,
    pg_get_constraintdef(oid) AS constraint_definition
FROM pg_constraint
WHERE conrelid = 'public.users'::regclass
  AND conname = 'users_role_check';

-- Check 4: Bestaat de GIN index?
SELECT 
    indexname,
    indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename = 'users'
  AND indexname = 'users_role_gin_idx';

-- Check 5: Test array query (moet werken als migratie succesvol is)
SELECT 
    COUNT(*) as users_with_guide_role
FROM public.users 
WHERE role && ARRAY['guide']::text[];

-- ============================================
-- Interpretatie
-- ============================================
-- Als data_type = 'ARRAY' en udt_name = '_text', dan is de migratie uitgevoerd
-- Als role waarden eruit zien als '{organisator}' (array formaat), dan is de migratie uitgevoerd
-- Als users_role_check constraint bestaat met array check, dan is de migratie uitgevoerd
-- Als users_role_gin_idx index bestaat, dan is de migratie uitgevoerd

