-- ============================================
-- Check if auth.users table has a 'status' column
-- ============================================

SELECT 
    table_schema,
    table_name,
    column_name,
    data_type,
    character_maximum_length,
    is_nullable,
    column_default
FROM 
    information_schema.columns
WHERE 
    table_schema = 'auth'
    AND table_name = 'users'
    AND column_name = 'status';

