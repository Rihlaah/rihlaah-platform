-- ============================================
-- Fase C - Stap C.2: Migreer Role naar Text Array
-- ============================================
-- ⚠️ BELANGRIJK: 
-- 1. Voer eerst fase-c-drop-role-policies.sql uit om alle policies te verwijderen
-- 2. Voer dan dit script uit voor de migratie
-- 3. Voer daarna fase-c-restore-role-policies.sql uit om policies te herstellen
-- Dit is een breaking change - zorg dat je een backup hebt gemaakt!

-- Stap 1: Drop oude constraint (indien bestaat)
ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_role_check;

-- Stap 2: Drop oude index (indien bestaat)
DROP INDEX IF EXISTS public.idx_users_role;

-- Stap 3: Migreer role kolom naar text array
-- Dit converteert bestaande waarden naar array formaat: 'organisator' wordt '{organisator}'
ALTER TABLE public.users 
ALTER COLUMN role TYPE text[] 
USING array[role]::text[];

-- Stap 4: Voeg nieuwe constraint toe voor geldige rollen (array check)
ALTER TABLE public.users
ADD CONSTRAINT users_role_check 
CHECK (role <@ ARRAY['admin', 'organisator', 'guide', 'pilgrim']::text[]);

-- Stap 5: Maak GIN index voor array queries (efficiënt voor array contains queries)
CREATE INDEX IF NOT EXISTS users_role_gin_idx 
ON public.users USING gin(role);

-- ============================================
-- Verificatie Queries
-- ============================================

-- Verifieer dat bestaande rows array formaat hebben
SELECT 
    id, 
    email,
    role, 
    pg_typeof(role) as role_type,
    array_length(role, 1) as role_count
FROM public.users
LIMIT 10;
-- role moet type 'text[]' zijn en waarden zoals '{organisator}' tonen

-- Test array queries - zoek users met specifieke rol
SELECT 
    id,
    email,
    role
FROM public.users 
WHERE role && ARRAY['guide']::text[];
-- Moet alle users met 'guide' rol teruggeven (ook als ze meerdere rollen hebben)

-- Test: zoek users met meerdere rollen (bijvoorbeeld organisator EN guide)
SELECT 
    id,
    email,
    role
FROM public.users 
WHERE role && ARRAY['organisator', 'guide']::text[];
-- Moet users teruggeven die organisator OF guide zijn (of beide)

-- Test: zoek users die ALLEEN een specifieke rol hebben (geen andere rollen)
SELECT 
    id,
    email,
    role
FROM public.users 
WHERE role = ARRAY['admin']::text[];
-- Moet alleen users teruggeven die ALLEEN admin zijn

-- ============================================
-- Rollback Script (indien nodig)
-- ============================================
-- ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_role_check;
-- DROP INDEX IF EXISTS public.users_role_gin_idx;
-- ALTER TABLE public.users ALTER COLUMN role TYPE text USING role[1];
-- ALTER TABLE public.users ADD CONSTRAINT users_role_check CHECK (role IN ('admin', 'organisator', 'guide', 'pilgrim'));

