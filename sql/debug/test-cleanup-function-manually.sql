-- ============================================
-- Test cleanup function manually
-- Auth User ID: 71e8977f-1ec5-4f58-ba36-d787af864508
-- ============================================
-- Dit test de cleanup functie handmatig om te zien waarom deze niet heeft gefired

-- Step 1: Check if user is still in use (should be FALSE)
SELECT 
    'Still in use check' AS check_type,
    EXISTS(
        SELECT 1 FROM public.users WHERE auth_user_id = '71e8977f-1ec5-4f58-ba36-d787af864508'
        UNION ALL
        SELECT 1 FROM public.pilgrims WHERE auth_user_id = '71e8977f-1ec5-4f58-ba36-d787af864508'
        UNION ALL
        SELECT 1 FROM public.guides WHERE auth_user_id = '71e8977f-1ec5-4f58-ba36-d787af864508'
    ) AS still_in_use;

-- Step 2: Check if user is in admin whitelist
SELECT 
    'Admin whitelist check' AS check_type,
    EXISTS(
        SELECT 1 FROM public.admin_whitelist 
        WHERE auth_user_id = '71e8977f-1ec5-4f58-ba36-d787af864508'
    ) AS in_whitelist;

-- Step 3: Check auth.users metadata
SELECT 
    'Auth user metadata' AS check_type,
    id,
    email,
    raw_user_meta_data,
    CASE 
        WHEN email LIKE '%@admin.%' OR email LIKE 'admin@%' THEN 'Admin email pattern'
        WHEN raw_user_meta_data->>'role' = 'admin' THEN 'Admin in metadata'
        WHEN raw_user_meta_data->>'role' = '["admin"]' THEN 'Admin array in metadata'
        ELSE 'Not admin'
    END AS admin_check_result
FROM auth.users
WHERE id = '71e8977f-1ec5-4f58-ba36-d787af864508';

-- Step 4: Manually call cleanup function (this will actually delete if conditions are met)
-- ⚠️ WARNING: This will actually delete the auth.users record if conditions are met!
SELECT 
    'Manual cleanup result' AS check_type,
    public.cleanup_specific_orphan_auth_user('71e8977f-1ec5-4f58-ba36-d787af864508'::UUID) AS was_deleted;
-- TRUE = was deleted, FALSE = was not deleted (still in use or admin)

-- Step 5: Verify if user still exists after cleanup
SELECT 
    'Verification after cleanup' AS check_type,
    COUNT(*) AS still_exists
FROM auth.users
WHERE id = '71e8977f-1ec5-4f58-ba36-d787af864508';
-- Should be 0 if cleanup was successful

