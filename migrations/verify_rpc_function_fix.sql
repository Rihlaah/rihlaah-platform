-- Verify that the rpc_create_booking_with_pilgrims function has been fixed
-- This script checks if v_created_at is declared and used correctly

DO $$
DECLARE
    v_func_def TEXT;
    v_has_declaration BOOLEAN := false;
    v_has_usage BOOLEAN := false;
    v_has_ambiguous BOOLEAN := false;
BEGIN
    -- Get current function definition
    SELECT pg_get_functiondef(oid) INTO v_func_def
    FROM pg_proc 
    WHERE proname = 'rpc_create_booking_with_pilgrims'
    AND pronamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'public')
    LIMIT 1;
    
    IF v_func_def IS NULL THEN
        RAISE EXCEPTION 'Function rpc_create_booking_with_pilgrims not found!';
    END IF;
    
    -- Check if v_created_at is declared
    IF v_func_def LIKE '%v_created_at TIMESTAMPTZ%' THEN
        v_has_declaration := true;
        RAISE NOTICE '✓ v_created_at is declared';
    ELSE
        RAISE NOTICE '✗ v_created_at is NOT declared';
    END IF;
    
    -- Check if RETURNING uses v_created_at
    IF v_func_def LIKE '%RETURNING id, created_at INTO v_booking_id, v_created_at%' THEN
        v_has_usage := true;
        RAISE NOTICE '✓ RETURNING clause uses v_created_at';
    ELSE
        RAISE NOTICE '✗ RETURNING clause does NOT use v_created_at';
    END IF;
    
    -- Check if RETURN QUERY uses v_created_at (not created_at)
    IF v_func_def LIKE '%RETURN QUERY%SELECT%v_created_at%' THEN
        RAISE NOTICE '✓ RETURN QUERY uses v_created_at';
    ELSIF v_func_def LIKE '%RETURN QUERY%SELECT%created_at%' AND v_func_def NOT LIKE '%v_created_at%' THEN
        v_has_ambiguous := true;
        RAISE NOTICE '✗ RETURN QUERY uses created_at (ambiguous!)';
    ELSE
        RAISE NOTICE '? Could not determine RETURN QUERY usage';
    END IF;
    
    -- Final verdict
    IF v_has_declaration AND v_has_usage AND NOT v_has_ambiguous THEN
        RAISE NOTICE '';
        RAISE NOTICE '========================================';
        RAISE NOTICE '✓ FUNCTION IS FIXED CORRECTLY';
        RAISE NOTICE '========================================';
    ELSE
        RAISE NOTICE '';
        RAISE NOTICE '========================================';
        RAISE NOTICE '✗ FUNCTION IS NOT FIXED';
        RAISE NOTICE '========================================';
        RAISE NOTICE '';
        RAISE NOTICE 'Please run: migrations/fix_created_at_direct.sql';
    END IF;
    
    -- Show relevant parts of function definition
    RAISE NOTICE '';
    RAISE NOTICE 'Function definition excerpt (DECLARE section):';
    RAISE NOTICE '%', substring(v_func_def from position('DECLARE' in v_func_def) for 500);
    
    RAISE NOTICE '';
    RAISE NOTICE 'Function definition excerpt (RETURN QUERY section):';
    RAISE NOTICE '%', substring(v_func_def from position('RETURN QUERY' in v_func_def) for 200);
END $$;

