-- Find all tables that contain the 'auth_user_id' column
-- This query searches through all tables in the public schema

SELECT 
    table_schema,
    table_name,
    column_name,
    data_type,
    is_nullable,
    column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND column_name = 'auth_user_id'
ORDER BY table_name;

-- Summary: Count of tables with auth_user_id column
SELECT 
    COUNT(DISTINCT table_name) as tables_with_auth_user_id
FROM information_schema.columns
WHERE table_schema = 'public'
  AND column_name = 'auth_user_id';

