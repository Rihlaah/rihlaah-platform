-- Debug: Show the exact RETURN QUERY section to see if created_at or v_created_at is used
SELECT 
    substring(
        pg_get_functiondef(oid) 
        from greatest(1, position('RETURN QUERY' in pg_get_functiondef(oid)) - 50)
        for 300
    ) as return_query_section
FROM pg_proc 
WHERE proname = 'rpc_create_booking_with_pilgrims'
AND pronamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'public')
LIMIT 1;

