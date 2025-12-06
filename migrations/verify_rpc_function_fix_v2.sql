-- Verify that the rpc_create_booking_with_pilgrims function has been fixed
-- This version returns rows so you can see the results

WITH function_check AS (
    SELECT 
        pg_get_functiondef(oid) as func_def
    FROM pg_proc 
    WHERE proname = 'rpc_create_booking_with_pilgrims'
    AND pronamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'public')
    LIMIT 1
)
SELECT 
    CASE 
        WHEN func_def IS NULL THEN 'FUNCTION NOT FOUND'
        WHEN func_def LIKE '%v_created_at TIMESTAMPTZ%' 
             AND func_def LIKE '%RETURNING%v_created_at%'
             AND func_def LIKE '%RETURN QUERY%v_created_at%'
             AND func_def NOT LIKE '%RETURN QUERY%SELECT%created_at,%'
        THEN '✓ FIXED: v_created_at is declared and used correctly'
        WHEN func_def LIKE '%v_created_at TIMESTAMPTZ%' 
             AND func_def LIKE '%RETURNING%v_created_at%'
             AND func_def LIKE '%RETURN QUERY%v_created_at%'
        THEN '✓ FIXED: v_created_at is declared and used correctly'
        WHEN func_def LIKE '%RETURN QUERY%SELECT%created_at,%' 
             AND func_def NOT LIKE '%v_created_at%'
        THEN '✗ NOT FIXED: RETURN QUERY still uses created_at (ambiguous)'
        WHEN func_def NOT LIKE '%v_created_at TIMESTAMPTZ%'
        THEN '✗ NOT FIXED: v_created_at is not declared'
        WHEN func_def NOT LIKE '%RETURNING%v_created_at%'
        THEN '✗ NOT FIXED: RETURNING clause does not use v_created_at'
        ELSE '? UNKNOWN: Could not determine status'
    END as fix_status,
    CASE 
        WHEN func_def LIKE '%v_created_at TIMESTAMPTZ%' THEN 'YES' 
        ELSE 'NO' 
    END as has_declaration,
    CASE 
        WHEN func_def LIKE '%RETURNING id, created_at INTO v_booking_id, v_created_at%' THEN 'YES' 
        ELSE 'NO' 
    END as has_returning_usage,
    CASE 
        WHEN func_def LIKE '%RETURN QUERY%SELECT%v_created_at%' THEN 'YES' 
        WHEN func_def LIKE '%RETURN QUERY%SELECT%created_at,%' THEN 'NO (uses created_at)' 
        ELSE 'UNKNOWN' 
    END as has_return_query_usage
FROM function_check;

