-- ============================================
-- Fix Cleanup Function Admin Check - V2
-- ============================================
-- Probleem: Admin check werkt niet omdat role metadata niet wordt opgeslagen
-- Oplossing: Maak een whitelist tabel voor admin users + verbeterde check

-- ============================================
-- STAP 1: Maak admin whitelist tabel
-- ============================================

CREATE TABLE IF NOT EXISTS public.admin_whitelist (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_user_id UUID NOT NULL UNIQUE,
    email TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
    created_by UUID REFERENCES public.users(id),
    notes TEXT
);

-- Index voor snelle lookups
CREATE INDEX IF NOT EXISTS idx_admin_whitelist_auth_user_id ON public.admin_whitelist(auth_user_id);
CREATE INDEX IF NOT EXISTS idx_admin_whitelist_email ON public.admin_whitelist(email);

-- Comment
COMMENT ON TABLE public.admin_whitelist IS 'Whitelist van admin users die nooit automatisch mogen worden verwijderd';

-- ============================================
-- STAP 2: Voeg bestaande admin users toe aan whitelist
-- ============================================

-- Voeg alle huidige admin users toe aan whitelist
INSERT INTO public.admin_whitelist (auth_user_id, email, notes)
SELECT DISTINCT
    u.auth_user_id,
    u.email,
    'Auto-added from existing admin users'
FROM public.users u
WHERE u.role && ARRAY['admin']::text[]
  AND u.auth_user_id IS NOT NULL
  AND NOT EXISTS (
      SELECT 1 FROM public.admin_whitelist aw 
      WHERE aw.auth_user_id = u.auth_user_id
  );

-- ============================================
-- STAP 3: Update cleanup functie met whitelist check
-- ============================================

CREATE OR REPLACE FUNCTION public.cleanup_specific_orphan_auth_user(
    p_auth_user_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    still_in_use BOOLEAN := FALSE;
    is_admin BOOLEAN := FALSE;
    auth_user_email TEXT;
    auth_user_metadata JSONB;
BEGIN
    -- Check of deze specifieke auth_user_id nog ergens wordt gebruikt
    SELECT EXISTS(
        SELECT 1 FROM public.users WHERE auth_user_id = p_auth_user_id
        UNION ALL
        SELECT 1 FROM public.pilgrims WHERE auth_user_id = p_auth_user_id
        UNION ALL
        SELECT 1 FROM public.guides WHERE auth_user_id = p_auth_user_id
    ) INTO still_in_use;
    
    -- Als nog in gebruik, niet verwijderen
    IF still_in_use THEN
        RETURN FALSE; -- Nog in gebruik, niet verwijderd
    END IF;
    
    -- Check of het een admin account is (admin accounts behouden)
    -- Check 1: Whitelist tabel (meest betrouwbaar)
    SELECT EXISTS(
        SELECT 1 FROM public.admin_whitelist 
        WHERE auth_user_id = p_auth_user_id
    ) INTO is_admin;
    
    -- Check 2: Email pattern (als backup)
    IF NOT is_admin THEN
        SELECT 
            email,
            raw_user_meta_data
        INTO 
            auth_user_email,
            auth_user_metadata
        FROM auth.users 
        WHERE id = p_auth_user_id;
        
        IF auth_user_email IS NOT NULL THEN
            IF auth_user_email LIKE '%@admin.%' 
               OR auth_user_email LIKE 'admin@%'
               OR (auth_user_metadata IS NOT NULL AND (
                   auth_user_metadata->>'role' = 'admin'
                   OR auth_user_metadata->>'role' = '["admin"]'
                   OR auth_user_metadata->>'admin' = 'true'
               )) THEN
                is_admin := TRUE;
            END IF;
        END IF;
    END IF;
    
    -- Alleen verwijderen als niet in gebruik EN geen admin
    IF NOT is_admin THEN
        DELETE FROM auth.users WHERE id = p_auth_user_id;
        RETURN TRUE; -- Verwijderd
    END IF;
    
    RETURN FALSE; -- Niet verwijderd (admin account)
END;
$$;

-- ============================================
-- STAP 4: Maak trigger om automatisch admin users toe te voegen aan whitelist
-- ============================================

CREATE OR REPLACE FUNCTION public.auto_add_admin_to_whitelist()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    -- Als nieuwe user admin role heeft, voeg toe aan whitelist
    IF NEW.role && ARRAY['admin']::text[] AND NEW.auth_user_id IS NOT NULL THEN
        INSERT INTO public.admin_whitelist (auth_user_id, email, notes)
        VALUES (NEW.auth_user_id, NEW.email, 'Auto-added when user was created with admin role')
        ON CONFLICT (auth_user_id) DO NOTHING;
    END IF;
    
    RETURN NEW;
END;
$$;

-- Maak trigger
DROP TRIGGER IF EXISTS trigger_auto_add_admin_to_whitelist ON public.users;

CREATE TRIGGER trigger_auto_add_admin_to_whitelist
AFTER INSERT OR UPDATE OF role ON public.users
FOR EACH ROW
WHEN (NEW.role && ARRAY['admin']::text[])
EXECUTE FUNCTION public.auto_add_admin_to_whitelist();

-- ============================================
-- Verificatie
-- ============================================

-- Check of whitelist tabel bestaat
SELECT 
    table_name,
    column_name,
    data_type
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'admin_whitelist'
ORDER BY ordinal_position;

-- Check welke admin users in whitelist zitten
SELECT 
    aw.auth_user_id,
    aw.email,
    aw.created_at,
    u.id AS user_id,
    u.role AS user_role
FROM public.admin_whitelist aw
LEFT JOIN public.users u ON u.auth_user_id = aw.auth_user_id
ORDER BY aw.created_at DESC;

-- Check of cleanup functie is aangemaakt
SELECT 
    proname AS function_name,
    pg_get_function_arguments(oid) AS arguments
FROM pg_proc
WHERE proname = 'cleanup_specific_orphan_auth_user';

-- Check of trigger is aangemaakt
SELECT 
    trigger_name,
    event_manipulation,
    event_object_table
FROM information_schema.triggers
WHERE trigger_name = 'trigger_auto_add_admin_to_whitelist';

