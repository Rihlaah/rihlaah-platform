-- ============================================
-- Check why auth.users record still exists
-- Auth User ID: 71e8977f-1ec5-4f58-ba36-d787af864508
-- ============================================

-- Check if user is in admin whitelist
SELECT 
    'admin_whitelist' AS check_type,
    CASE 
        WHEN EXISTS (
            SELECT 1 FROM public.admin_whitelist 
            WHERE auth_user_id = '71e8977f-1ec5-4f58-ba36-d787af864508'
        ) THEN 'IN WHITELIST (protected from deletion)'
        ELSE 'NOT IN WHITELIST'
    END AS status;

-- Check if user still has any records in public.users (should be 0)
SELECT 
    'public.users check' AS check_type,
    COUNT(*) AS remaining_records
FROM public.users
WHERE auth_user_id = '71e8977f-1ec5-4f58-ba36-d787af864508';

-- Check if user still has any records in public.guides (should be 0)
SELECT 
    'public.guides check' AS check_type,
    COUNT(*) AS remaining_records
FROM public.guides
WHERE auth_user_id = '71e8977f-1ec5-4f58-ba36-d787af864508';

-- Check if user still has any records in public.pilgrims (should be 0)
SELECT 
    'public.pilgrims check' AS check_type,
    COUNT(*) AS remaining_records
FROM public.pilgrims
WHERE auth_user_id = '71e8977f-1ec5-4f58-ba36-d787af864508';

-- Check auth.users record details
SELECT 
    'auth.users details' AS check_type,
    id,
    email,
    created_at,
    last_sign_in_at,
    raw_user_meta_data
FROM auth.users
WHERE id = '71e8977f-1ec5-4f58-ba36-d787af864508';

-- Check if cleanup trigger exists and is enabled
SELECT 
    'trigger check' AS check_type,
    trigger_name,
    event_manipulation,
    event_object_table,
    action_timing,
    action_statement
FROM information_schema.triggers
WHERE trigger_name = 'trigger_cleanup_specific_auth_user'
   OR trigger_name LIKE '%cleanup%auth%user%';

