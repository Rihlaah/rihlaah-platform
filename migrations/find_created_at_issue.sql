-- Find where created_at (without v_) is used in the function
-- This will help identify the exact location of the ambiguity

SELECT 
    'Full function check' as check_type,
    CASE 
        -- Check if there's a variable named just "created_at" (without v_)
        WHEN pg_get_functiondef(oid) ~ 'DECLARE[^;]*\s+created_at\s+TIMESTAMPTZ' 
        THEN '✗ FOUND: Variable "created_at" declared (should be v_created_at)'
        
        -- Check if created_at is used in a SELECT without table prefix
        WHEN pg_get_functiondef(oid) ~ 'SELECT[^;]*\bcreated_at\b' 
             AND pg_get_functiondef(oid) NOT LIKE '%bookings.created_at%'
             AND pg_get_functiondef(oid) NOT LIKE '%public.bookings.created_at%'
        THEN '✗ FOUND: created_at used in SELECT without table prefix'
        
        -- Check RETURNING clause
        WHEN pg_get_functiondef(oid) LIKE '%RETURNING%created_at%' 
             AND pg_get_functiondef(oid) NOT LIKE '%RETURNING id, created_at INTO v_booking_id, v_created_at%'
        THEN '✗ FOUND: created_at in RETURNING but not correct format'
        
        ELSE 'OK: No obvious issues found'
    END as issue_found
FROM pg_proc 
WHERE proname = 'rpc_create_booking_with_pilgrims'
AND pronamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'public')
LIMIT 1;

-- Also extract the DECLARE section to see all variables
SELECT 
    'DECLARE variables' as section,
    substring(
        pg_get_functiondef(oid) 
        from position('DECLARE' in pg_get_functiondef(oid)) 
        for position('BEGIN' in substring(pg_get_functiondef(oid) from position('DECLARE' in pg_get_functiondef(oid)))) - 1
    ) as declare_section
FROM pg_proc 
WHERE proname = 'rpc_create_booking_with_pilgrims'
AND pronamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'public')
LIMIT 1;

