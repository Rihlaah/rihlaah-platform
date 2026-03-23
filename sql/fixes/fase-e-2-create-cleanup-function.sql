-- ============================================
-- Fase E - Stap E.2: Maak Per-User Cleanup Functie
-- ============================================
-- Functie die voor één specifieke auth_user_id checkt of deze nog ergens wordt gebruikt,
-- en alleen dan verwijdert (als het geen admin account is)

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
    
    -- Check of het geen admin account is (admin accounts behouden)
    SELECT EXISTS(
        SELECT 1 FROM auth.users 
        WHERE id = p_auth_user_id 
        AND (
            raw_user_meta_data->>'role' = 'admin' 
            OR email LIKE '%@admin.%'
            OR EXISTS(
                SELECT 1 FROM public.users 
                WHERE auth_user_id = p_auth_user_id 
                AND role && ARRAY['admin']::text[]
            )
        )
    ) INTO is_admin;
    
    -- Alleen verwijderen als niet in gebruik EN geen admin
    IF NOT is_admin THEN
        DELETE FROM auth.users WHERE id = p_auth_user_id;
        RETURN TRUE; -- Verwijderd
    END IF;
    
    RETURN FALSE; -- Niet verwijderd (admin account)
END;
$$;

-- ============================================
-- Verificatie
-- ============================================

-- Check of functie is aangemaakt
SELECT 
    proname AS function_name,
    pg_get_function_arguments(oid) AS arguments,
    pg_get_function_result(oid) AS return_type
FROM pg_proc
WHERE proname = 'cleanup_specific_orphan_auth_user';

-- Test functie (met dummy UUID - zal FALSE teruggeven als niet orphaned)
-- SELECT public.cleanup_specific_orphan_auth_user('00000000-0000-0000-0000-000000000000'::UUID);

