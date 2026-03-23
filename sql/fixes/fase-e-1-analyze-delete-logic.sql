-- ============================================
-- Fase E - Stap E.1: Analyseer Huidige Delete Logica
-- ============================================
-- Dit script controleert waar auth.users wordt verwijderd

-- Check of er triggers zijn die auth.users verwijderen
SELECT 
    trigger_name,
    event_manipulation,
    event_object_table,
    action_statement
FROM information_schema.triggers
WHERE trigger_schema = 'public'
  AND action_statement LIKE '%auth.users%'
  OR action_statement LIKE '%deleteUser%';

-- Check of er functies zijn die auth.users verwijderen
SELECT 
    proname AS function_name,
    prosrc AS function_source
FROM pg_proc
WHERE prosrc LIKE '%auth.users%'
  OR prosrc LIKE '%deleteUser%';

-- ============================================
-- Resultaat Analyse
-- ============================================
-- Codebase analyse toont dat auth.users wordt verwijderd in:
-- 1. app/api/users/[id]/route.ts (regel 319)
-- 2. app/api/pilgrims/[id]/route.ts (regel 272)
-- 3. app/api/guides/[id]/route.ts (regel 179)
-- 4. app/api/organisatoren/[id]/route.ts (regel 78)
-- 5. app/api/organisaties/[id]/route.ts (regel 71)
-- 6. lib/database.ts (regel 1047, 1832)
-- 7. app/api/auth/create-admin/route.ts (regel 75 - rollback)
-- 8. app/api/import/pilgrims/route.ts (regel 960 - rollback)
-- 9. app/api/auth/delete-user/route.ts (regel 35, 83)
--
-- Deze moeten allemaal worden aangepast om NIET direct auth.users te verwijderen,
-- maar alleen public.users/public.pilgrims/public.guides.
-- De database trigger zal dan automatisch cleanup doen.

