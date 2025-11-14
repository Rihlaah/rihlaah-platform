-- ============================================
-- Fix Cleanup Function Admin Check
-- ============================================
-- Probleem: Admin check gebruikt public.users die al is verwijderd
-- Oplossing: Check alleen op auth.users metadata en email pattern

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
    -- We checken alleen op auth.users metadata en email pattern
    -- omdat public.users al is verwijderd op dit punt
    SELECT 
        email,
        raw_user_meta_data
    INTO 
        auth_user_email,
        auth_user_metadata
    FROM auth.users 
    WHERE id = p_auth_user_id;
    
    -- Check admin status op basis van:
    -- 1. Email pattern (@admin. of admin@)
    -- 2. Metadata role field
    -- 3. Metadata admin flag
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

-- Test: Check of functie correct werkt
-- SELECT public.cleanup_specific_orphan_auth_user('test-auth-user-id'::UUID);

