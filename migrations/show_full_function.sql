-- Show the full function definition to find where created_at is used incorrectly
SELECT pg_get_functiondef(oid) as full_function_definition
FROM pg_proc 
WHERE proname = 'rpc_create_booking_with_pilgrims'
AND pronamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'public')
LIMIT 1;

