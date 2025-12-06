-- Check if there are any other uses of created_at (without v_) in the function
SELECT 
    CASE 
        WHEN pg_get_functiondef(oid) LIKE '%created_at%' AND pg_get_functiondef(oid) NOT LIKE '%v_created_at%' 
        THEN 'FOUND: created_at used without v_ prefix'
        WHEN pg_get_functiondef(oid) LIKE '%created_at%' AND pg_get_functiondef(oid) LIKE '%v_created_at%'
             AND pg_get_functiondef(oid) NOT LIKE '%RETURNING id, created_at INTO%'
        THEN 'FOUND: created_at used somewhere (check RETURNING clause)'
        ELSE 'OK: Only v_created_at is used'
    END as status_check
FROM pg_proc 
WHERE proname = 'rpc_create_booking_with_pilgrims'
AND pronamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'public')
LIMIT 1;
