-- Stap B.1: Analyseer Huidige Constraints op auth_user_id
-- Voer deze queries uit in Supabase SQL Editor (selecteer "No limit" om syntax errors te voorkomen)

-- Query 1: Check unique constraints op auth_user_id in public.users
SELECT 
    conname AS constraint_name,
    contype AS constraint_type,
    a.attname AS column_name,
    'users' AS table_name
FROM pg_constraint c
JOIN pg_class t ON c.conrelid = t.oid
JOIN pg_namespace n ON t.relnamespace = n.oid
JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY(c.conkey)
WHERE n.nspname = 'public'
  AND t.relname = 'users'
  AND a.attname = 'auth_user_id'
  AND c.contype = 'u';

-- Query 2: Check unique constraints op auth_user_id in public.pilgrims
SELECT 
    conname AS constraint_name,
    contype AS constraint_type,
    a.attname AS column_name,
    'pilgrims' AS table_name
FROM pg_constraint c
JOIN pg_class t ON c.conrelid = t.oid
JOIN pg_namespace n ON t.relnamespace = n.oid
JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY(c.conkey)
WHERE n.nspname = 'public'
  AND t.relname = 'pilgrims'
  AND a.attname = 'auth_user_id'
  AND c.contype = 'u';

-- Query 3: Check unique constraints op auth_user_id in public.guides
SELECT 
    conname AS constraint_name,
    contype AS constraint_type,
    a.attname AS column_name,
    'guides' AS table_name
FROM pg_constraint c
JOIN pg_class t ON c.conrelid = t.oid
JOIN pg_namespace n ON t.relnamespace = n.oid
JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY(c.conkey)
WHERE n.nspname = 'public'
  AND t.relname = 'guides'
  AND a.attname = 'auth_user_id'
  AND c.contype = 'u';

