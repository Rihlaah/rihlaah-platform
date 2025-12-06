-- Check all places where created_at is used in the function
WITH func_def AS (
    SELECT pg_get_functiondef(oid) as def
    FROM pg_proc 
    WHERE proname = 'rpc_create_booking_with_pilgrims'
    AND pronamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'public')
    LIMIT 1
)
SELECT 
    'RETURNING clause' as location,
    CASE 
        WHEN def LIKE '%RETURNING id, created_at INTO v_booking_id, v_created_at%' THEN '✓ CORRECT: Uses created_at (column) INTO v_created_at (variable)'
        WHEN def LIKE '%RETURNING%created_at%' THEN 'CHECK: Uses created_at in RETURNING'
        ELSE 'NOT FOUND'
    END as status
FROM func_def

UNION ALL

SELECT 
    'RETURN QUERY' as location,
    CASE 
        WHEN def LIKE '%RETURN QUERY%SELECT%v_created_at%' THEN '✓ CORRECT: Uses v_created_at'
        WHEN def LIKE '%RETURN QUERY%SELECT%created_at%' THEN '✗ ERROR: Uses created_at (ambiguous)'
        ELSE 'NOT FOUND'
    END as status
FROM func_def

UNION ALL

SELECT 
    'DECLARE section' as location,
    CASE 
        WHEN def LIKE '%v_created_at TIMESTAMPTZ%' THEN '✓ CORRECT: v_created_at declared'
        ELSE '✗ ERROR: v_created_at not declared'
    END as status
FROM func_def;

