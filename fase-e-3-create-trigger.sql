-- ============================================
-- Fase E - Stap E.3: Maak Trigger voor Automatische Per-User Cleanup
-- ============================================
-- Trigger die cleanup aanroept voor alleen de specifieke auth_user_id van de verwijderde user

-- Maak trigger functie
CREATE OR REPLACE FUNCTION public.trigger_cleanup_specific_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    -- Roep cleanup aan voor ALLEEN deze specifieke auth_user_id
    IF OLD.auth_user_id IS NOT NULL THEN
        PERFORM public.cleanup_specific_orphan_auth_user(OLD.auth_user_id);
    END IF;
    RETURN OLD;
END;
$$;

-- Maak trigger op public.users
DROP TRIGGER IF EXISTS after_delete_cleanup_specific_auth_user ON public.users;

CREATE TRIGGER after_delete_cleanup_specific_auth_user
AFTER DELETE ON public.users
FOR EACH ROW
EXECUTE FUNCTION public.trigger_cleanup_specific_auth_user();

-- ============================================
-- Verificatie
-- ============================================

-- Check of trigger is aangemaakt
SELECT 
    trigger_name,
    event_manipulation,
    event_object_table,
    action_timing,
    action_statement
FROM information_schema.triggers
WHERE trigger_schema = 'public'
  AND trigger_name = 'after_delete_cleanup_specific_auth_user';

-- Check of trigger functie is aangemaakt
SELECT 
    proname AS function_name,
    pg_get_function_arguments(oid) AS arguments,
    pg_get_function_result(oid) AS return_type
FROM pg_proc
WHERE proname = 'trigger_cleanup_specific_auth_user';

