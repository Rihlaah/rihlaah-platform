-- Check if there are any triggers on the bookings table
SELECT 
    trigger_name,
    event_manipulation,
    event_object_table,
    action_statement
FROM information_schema.triggers
WHERE event_object_table = 'bookings'
AND trigger_schema = 'public';
