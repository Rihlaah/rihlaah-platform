-- Show relevant sections of the function to help debug
-- Run this separately if needed

SELECT 
    'DECLARE section' as section,
    substring(
        pg_get_functiondef(oid) 
        from position('DECLARE' in pg_get_functiondef(oid)) 
        for 600
    ) as content
FROM pg_proc 
WHERE proname = 'rpc_create_booking_with_pilgrims'
AND pronamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'public')
LIMIT 1;

SELECT 
    'RETURN QUERY section' as section,
    substring(
        pg_get_functiondef(oid) 
        from position('RETURN QUERY' in pg_get_functiondef(oid)) 
        for 200
    ) as content
FROM pg_proc 
WHERE proname = 'rpc_create_booking_with_pilgrims'
AND pronamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'public')
LIMIT 1;

