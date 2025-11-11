-- Check the default value and constraint for accountstatus column
SELECT 
    column_name,
    column_default,
    is_nullable,
    data_type
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'pilgrims'
  AND column_name = 'accountstatus';

-- Check the constraint
SELECT 
    constraint_name,
    constraint_type,
    check_clause
FROM information_schema.table_constraints tc
JOIN information_schema.check_constraints cc 
  ON tc.constraint_name = cc.constraint_name
WHERE tc.table_schema = 'public'
  AND tc.table_name = 'pilgrims'
  AND tc.constraint_name LIKE '%accountstatus%';

