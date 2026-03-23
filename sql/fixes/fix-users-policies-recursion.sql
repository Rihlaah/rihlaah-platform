-- ============================================
-- Fix Users Policies - Infinite Recursion
-- ============================================
-- Het probleem: users_select_own_org policy leest uit users tabel,
-- wat dezelfde policy opnieuw triggert (infinite recursion)
-- 
-- Oplossing: Maak een SECURITY DEFINER functie die de recursion voorkomt

-- ============================================
-- Stap 1: Maak helper functies (niet recursief)
-- ============================================

-- Functie om organisatie IDs te krijgen voor een auth_user_id
CREATE OR REPLACE FUNCTION public.get_user_organisatie_ids(auth_uid uuid)
RETURNS uuid[]
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT ARRAY_AGG(DISTINCT organisatie_id)
  FROM public.users
  WHERE auth_user_id = auth_uid;
$$;

-- Functie om te checken of user organisator/admin is voor een specifieke organisatie
CREATE OR REPLACE FUNCTION public.user_has_role_for_org(auth_uid uuid, org_id uuid, required_roles text[])
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.users
    WHERE auth_user_id = auth_uid
      AND organisatie_id = org_id
      AND role && required_roles
  );
$$;

-- ============================================
-- Stap 2: Drop oude recursieve policies
-- ============================================

DROP POLICY IF EXISTS users_select_own_org ON public.users;
DROP POLICY IF EXISTS users_insert_own_org ON public.users;
DROP POLICY IF EXISTS users_update_own_org ON public.users;
DROP POLICY IF EXISTS users_delete_own_org ON public.users;

-- ============================================
-- Stap 3: Maak nieuwe policies (niet recursief)
-- ============================================

-- Policy: Users kunnen alleen users van eigen organisatie zien
-- Gebruikt helper functie om recursion te voorkomen
CREATE POLICY users_select_own_org
ON public.users
FOR SELECT
USING (
    organisatie_id = ANY(public.get_user_organisatie_ids(auth.uid()))
);

-- Policy: Organisatoren/admins kunnen users in eigen org aanmaken
-- Note: In WITH CHECK, gebruik je gewoon de kolom naam (organisatie_id verwijst naar de nieuwe row)
CREATE POLICY users_insert_own_org
ON public.users
FOR INSERT
WITH CHECK (
    organisatie_id = ANY(public.get_user_organisatie_ids(auth.uid()))
    AND public.user_has_role_for_org(auth.uid(), organisatie_id, ARRAY['organisator', 'admin']::text[])
);

-- Policy: Organisatoren/admins kunnen users in eigen org bewerken
CREATE POLICY users_update_own_org
ON public.users
FOR UPDATE
USING (
    organisatie_id = ANY(public.get_user_organisatie_ids(auth.uid()))
    AND public.user_has_role_for_org(auth.uid(), organisatie_id, ARRAY['organisator', 'admin']::text[])
)
WITH CHECK (
    organisatie_id = ANY(public.get_user_organisatie_ids(auth.uid()))
    AND public.user_has_role_for_org(auth.uid(), organisatie_id, ARRAY['organisator', 'admin']::text[])
);

-- Policy: Organisatoren/admins kunnen users in eigen org verwijderen
CREATE POLICY users_delete_own_org
ON public.users
FOR DELETE
USING (
    organisatie_id = ANY(public.get_user_organisatie_ids(auth.uid()))
    AND public.user_has_role_for_org(auth.uid(), organisatie_id, ARRAY['organisator', 'admin']::text[])
);

-- ============================================
-- Stap 4: Verificatie
-- ============================================

-- Check of policies zijn aangemaakt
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

-- Check of helper functies bestaan
SELECT 
    'Helper Functies' AS check_type,
    proname AS function_name,
    prosrc AS function_source
FROM pg_proc
WHERE proname IN ('get_user_organisatie_ids', 'user_has_role_for_org')
  AND pronamespace = 'public'::regnamespace
ORDER BY proname;

