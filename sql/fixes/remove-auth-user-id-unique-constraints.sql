-- Stap B.2: Verwijder Unique Constraints op auth_user_id
-- Dit script verwijdert dynamisch alle unique constraints op auth_user_id

-- Verwijder unique constraint op auth_user_id in public.users
DO $$
DECLARE
    constraint_name_var TEXT;
BEGIN
    -- Zoek constraint naam
    SELECT conname INTO constraint_name_var
    FROM pg_constraint c
    JOIN pg_class t ON c.conrelid = t.oid
    JOIN pg_namespace n ON t.relnamespace = n.oid
    JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY(c.conkey)
    WHERE n.nspname = 'public'
      AND t.relname = 'users'
      AND a.attname = 'auth_user_id'
      AND c.contype = 'u'
    LIMIT 1;
    
    IF constraint_name_var IS NOT NULL THEN
        EXECUTE format('ALTER TABLE public.users DROP CONSTRAINT IF EXISTS %I', constraint_name_var);
        RAISE NOTICE 'Dropped constraint: %', constraint_name_var;
    ELSE
        RAISE NOTICE 'No unique constraint found on users.auth_user_id';
    END IF;
END $$;

-- Verwijder unique constraint op auth_user_id in public.pilgrims (indien bestaat)
DO $$
DECLARE
    constraint_name_var TEXT;
BEGIN
    SELECT conname INTO constraint_name_var
    FROM pg_constraint c
    JOIN pg_class t ON c.conrelid = t.oid
    JOIN pg_namespace n ON t.relnamespace = n.oid
    JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY(c.conkey)
    WHERE n.nspname = 'public'
      AND t.relname = 'pilgrims'
      AND a.attname = 'auth_user_id'
      AND c.contype = 'u'
    LIMIT 1;
    
    IF constraint_name_var IS NOT NULL THEN
        EXECUTE format('ALTER TABLE public.pilgrims DROP CONSTRAINT IF EXISTS %I', constraint_name_var);
        RAISE NOTICE 'Dropped constraint: %', constraint_name_var;
    ELSE
        RAISE NOTICE 'No unique constraint found on pilgrims.auth_user_id';
    END IF;
END $$;

-- Verwijder unique constraint op auth_user_id in public.guides (indien bestaat)
DO $$
DECLARE
    constraint_name_var TEXT;
BEGIN
    SELECT conname INTO constraint_name_var
    FROM pg_constraint c
    JOIN pg_class t ON c.conrelid = t.oid
    JOIN pg_namespace n ON t.relnamespace = n.oid
    JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY(c.conkey)
    WHERE n.nspname = 'public'
      AND t.relname = 'guides'
      AND a.attname = 'auth_user_id'
      AND c.contype = 'u'
    LIMIT 1;
    
    IF constraint_name_var IS NOT NULL THEN
        EXECUTE format('ALTER TABLE public.guides DROP CONSTRAINT IF EXISTS %I', constraint_name_var);
        RAISE NOTICE 'Dropped constraint: %', constraint_name_var;
    ELSE
        RAISE NOTICE 'No unique constraint found on guides.auth_user_id';
    END IF;
END $$;

-- Verificatie: Check of constraints zijn verwijderd
SELECT 
    conname AS constraint_name,
    contype AS constraint_type,
    a.attname AS column_name,
    t.relname AS table_name
FROM pg_constraint c
JOIN pg_class t ON c.conrelid = t.oid
JOIN pg_namespace n ON t.relnamespace = n.oid
JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY(c.conkey)
WHERE n.nspname = 'public'
  AND t.relname IN ('users', 'pilgrims', 'guides')
  AND a.attname = 'auth_user_id'
  AND c.contype = 'u';
-- Deze query moet 0 rows teruggeven na uitvoering

