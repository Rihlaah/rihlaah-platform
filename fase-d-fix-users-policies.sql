-- ============================================
-- Fase D - Fix Users Policies voor Multi-Org
-- ============================================
-- Dit script past de users policies aan voor multi-org isolatie
-- volgens Fase D.4 van het migratieplan

-- ============================================
-- Stap 1: Verwijder verkeerde/oude policies
-- ============================================

-- Verwijder policy die current_setting gebruikt (verkeerde methode)
DROP POLICY IF EXISTS "Organisators can view users in their organization" ON public.users;

-- Verwijder te brede policy die alle authenticated users toestaat
DROP POLICY IF EXISTS "Allow authenticated users to insert users" ON public.users;

-- Verwijder oude users_select_self als die bestaat (we maken een nieuwe)
DROP POLICY IF EXISTS "users_select_self" ON public.users;

-- Verwijder oude users_select_own_org als die bestaat (we maken een nieuwe)
DROP POLICY IF EXISTS "users_select_own_org" ON public.users;

-- Verwijder oude users_insert_own_org als die bestaat (we maken een nieuwe)
DROP POLICY IF EXISTS "users_insert_own_org" ON public.users;

-- Verwijder oude users_update_own_org als die bestaat (we maken een nieuwe)
DROP POLICY IF EXISTS "users_update_own_org" ON public.users;

-- Verwijder oude users_delete_own_org als die bestaat (we maken een nieuwe)
DROP POLICY IF EXISTS "users_delete_own_org" ON public.users;

-- ============================================
-- Stap 2: Maak nieuwe policies met organisatie_id checks
-- ============================================

-- Policy: Users kunnen alleen users van eigen organisatie zien
CREATE POLICY users_select_own_org
ON public.users
FOR SELECT
USING (
    organisatie_id IN (
        SELECT organisatie_id 
        FROM public.users 
        WHERE auth_user_id = auth.uid()
    )
);

-- Policy: Users kunnen eigen record zien (voor alle organisaties waar ze bij horen)
CREATE POLICY users_select_self
ON public.users
FOR SELECT
USING (auth_user_id = auth.uid());

-- Policy: Organisatoren/admins kunnen users in eigen org aanmaken
CREATE POLICY users_insert_own_org
ON public.users
FOR INSERT
WITH CHECK (
    organisatie_id IN (
        SELECT organisatie_id 
        FROM public.users 
        WHERE auth_user_id = auth.uid()
          AND role && ARRAY['organisator', 'admin']::text[]
    )
);

-- Policy: Organisatoren/admins kunnen users in eigen org bewerken
CREATE POLICY users_update_own_org
ON public.users
FOR UPDATE
USING (
    organisatie_id IN (
        SELECT organisatie_id 
        FROM public.users 
        WHERE auth_user_id = auth.uid()
          AND role && ARRAY['organisator', 'admin']::text[]
    )
)
WITH CHECK (
    organisatie_id IN (
        SELECT organisatie_id 
        FROM public.users 
        WHERE auth_user_id = auth.uid()
          AND role && ARRAY['organisator', 'admin']::text[]
    )
);

-- Policy: Organisatoren/admins kunnen users in eigen org verwijderen
CREATE POLICY users_delete_own_org
ON public.users
FOR DELETE
USING (
    organisatie_id IN (
        SELECT organisatie_id 
        FROM public.users 
        WHERE auth_user_id = auth.uid()
          AND role && ARRAY['organisator', 'admin']::text[]
    )
);

-- Policy: Users kunnen eigen record bewerken (voor alle organisaties waar ze bij horen)
-- Deze policy blijft bestaan naast users_update_own_org
-- (users kunnen hun eigen data updaten, organisatoren kunnen users in hun org updaten)

-- ============================================
-- Stap 3: Verificatie
-- ============================================

-- Check of alle nieuwe policies zijn aangemaakt
SELECT 
    'Verificatie: Users Policies' AS check_type,
    policyname,
    cmd,
    qual AS using_expression,
    with_check AS with_check_expression
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename = 'users'
ORDER BY policyname;

-- Check of policies organisatie_id checks bevatten
SELECT 
    'Policies with organisatie_id' AS check_type,
    policyname,
    cmd
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename = 'users'
  AND (
    qual::text ILIKE '%organisatie_id%'
    OR with_check::text ILIKE '%organisatie_id%'
  )
ORDER BY policyname;

-- Check of policies array role checks gebruiken
SELECT 
    'Policies with array role checks' AS check_type,
    policyname,
    cmd
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename = 'users'
  AND (
    qual::text ILIKE '%role && ARRAY%'
    OR with_check::text ILIKE '%role && ARRAY%'
  )
ORDER BY policyname;

