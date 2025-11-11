-- ============================================
-- Find all tables and columns containing "status" in column name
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
    column_name ILIKE '%status%'
    AND table_schema = 'public'
ORDER BY 
    table_name,
    column_name;

