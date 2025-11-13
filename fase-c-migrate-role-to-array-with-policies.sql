-- ============================================
-- Fase C - Stap C.2: Migreer Role naar Text Array (MET POLICY HANDLING)
-- ============================================
-- ⚠️ BELANGRIJK: Voer dit ALLEEN uit nadat alle code is aangepast voor array support!
-- Dit is een breaking change - zorg dat je een backup hebt gemaakt.

-- ============================================
-- STAP 0: Backup en verificatie
-- ============================================
-- Zorg dat je een backup hebt gemaakt voordat je dit script uitvoert!

-- ============================================
-- STAP 1: Verwijder RLS Policies die 'role' kolom gebruiken
-- ============================================
-- We moeten eerst alle policies verwijderen die de role kolom gebruiken
-- Daarna kunnen we de kolom migreren, en dan de policies opnieuw aanmaken

-- Drop policies op guides tabel (als die de role kolom gebruiken)
DROP POLICY IF EXISTS "Organisators can view their own guides" ON public.guides;
DROP POLICY IF EXISTS "Organisators can update their own guides" ON public.guides;
DROP POLICY IF EXISTS "Organisators can insert their own guides" ON public.guides;
DROP POLICY IF EXISTS "Organisators can delete their own guides" ON public.guides;

-- Drop policies op users tabel (als die de role kolom gebruiken)
-- Pas de policy namen aan op basis van de output van fase-c-find-role-policies.sql
DROP POLICY IF EXISTS "Users can view their own data" ON public.users;
DROP POLICY IF EXISTS "Organisators can view users in their organisation" ON public.users;
DROP POLICY IF EXISTS "Guides can view users in their organisation" ON public.users;
DROP POLICY IF EXISTS "Pilgrims can view users in their organisation" ON public.users;

-- Drop policies op pilgrims tabel (als die de role kolom gebruiken)
DROP POLICY IF EXISTS "Organisators can view pilgrims in their organisation" ON public.pilgrims;
DROP POLICY IF EXISTS "Organisators can update pilgrims in their organisation" ON public.pilgrims;
DROP POLICY IF EXISTS "Organisators can insert pilgrims in their organisation" ON public.pilgrims;
DROP POLICY IF EXISTS "Organisators can delete pilgrims in their organisation" ON public.pilgrims;

-- ============================================
-- STAP 2: Drop oude constraint en index
-- ============================================
ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_role_check;
DROP INDEX IF EXISTS public.idx_users_role;

-- ============================================
-- STAP 3: Migreer role kolom naar text array
-- ============================================
-- Dit converteert bestaande waarden naar array formaat: 'organisator' wordt '{organisator}'
ALTER TABLE public.users 
ALTER COLUMN role TYPE text[] 
USING array[role]::text[];

-- ============================================
-- STAP 4: Voeg nieuwe constraint toe
-- ============================================
ALTER TABLE public.users
ADD CONSTRAINT users_role_check 
CHECK (role <@ ARRAY['admin', 'organisator', 'guide', 'pilgrim']::text[]);

-- ============================================
-- STAP 5: Maak GIN index voor array queries
-- ============================================
CREATE INDEX IF NOT EXISTS users_role_gin_idx 
ON public.users USING gin(role);

-- ============================================
-- STAP 6: Herstel RLS Policies (aangepast voor array support)
-- ============================================
-- ⚠️ BELANGRIJK: Pas deze policies aan op basis van je bestaande policies!
-- De policies moeten nu array checks gebruiken: role && ARRAY['organisator']::text[]

-- Voorbeeld: Organisators can view their own guides
-- OUD: ... AND (SELECT role FROM public.users WHERE auth_user_id = auth.uid()) = 'organisator'
-- NIEUW: ... AND (SELECT role FROM public.users WHERE auth_user_id = auth.uid()) && ARRAY['organisator']::text[]

-- ⚠️ VOEG HIER JE BESTAANDE POLICIES TOE, AANGEPAST VOOR ARRAY SUPPORT
-- Gebruik de output van fase-c-find-role-policies.sql om te zien welke policies je moet herstellen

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

-- ============================================
-- Rollback Script (indien nodig)
-- ============================================
-- ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_role_check;
-- DROP INDEX IF EXISTS public.users_role_gin_idx;
-- ALTER TABLE public.users ALTER COLUMN role TYPE text USING role[1];
-- ALTER TABLE public.users ADD CONSTRAINT users_role_check CHECK (role IN ('admin', 'organisator', 'guide', 'pilgrim'));
-- -- Herstel policies (pas aan op basis van je originele policies)

