-- Find guides without auth_user_id (guides that don't have a user account)
-- These are guides in guides table that cannot be linked to auth.users
SELECT 
    id,
    voornaam,
    achternaam,
    email,
    organisatie_id,
    status,
    created_at,
    auth_user_id
FROM public.guides
WHERE auth_user_id IS NULL
ORDER BY created_at DESC;

-- Find guides with auth_user_id but without corresponding record in users table
-- These are guides that have an auth account but no user record in public.users
SELECT 
    g.id AS guide_id,
    g.voornaam AS guide_voornaam,
    g.achternaam AS guide_achternaam,
    g.email AS guide_email,
    g.organisatie_id,
    g.status AS guide_status,
    g.auth_user_id,
    g.created_at AS guide_created_at,
    CASE 
        WHEN u.id IS NULL THEN 'MISSING IN USERS TABLE'
        ELSE 'EXISTS IN USERS TABLE'
    END AS user_status
FROM public.guides g
LEFT JOIN public.users u ON g.auth_user_id = u.auth_user_id
WHERE g.auth_user_id IS NOT NULL
    AND u.id IS NULL
ORDER BY g.created_at DESC;

-- Find users with role 'guide' that don't have a corresponding record in guides table
-- These are orphaned user records that should be cleaned up
SELECT 
    u.id AS user_id,
    u.auth_user_id,
    u.voornaam AS user_voornaam,
    u.achternaam AS user_achternaam,
    u.email AS user_email,
    u.role,
    u.status AS user_status,
    u.organisatie_id,
    u.created_at AS user_created_at,
    u.last_login,
    CASE 
        WHEN g.id IS NULL THEN 'MISSING IN GUIDES TABLE'
        ELSE 'EXISTS IN GUIDES TABLE'
    END AS guide_status
FROM public.users u
LEFT JOIN public.guides g ON u.auth_user_id = g.auth_user_id
WHERE u.role = 'guide'
    AND g.id IS NULL
ORDER BY u.created_at DESC;

-- Combined query: Show all guides and their user account status
-- This gives a complete overview
SELECT 
    g.id AS guide_id,
    g.voornaam AS guide_voornaam,
    g.achternaam AS guide_achternaam,
    g.email AS guide_email,
    g.organisatie_id,
    g.status AS guide_status,
    g.auth_user_id,
    g.created_at AS guide_created_at,
    CASE 
        WHEN g.auth_user_id IS NULL THEN 'NO AUTH_USER_ID'
        WHEN u.id IS NULL THEN 'NO USER RECORD'
        WHEN u.role != 'guide' THEN 'WRONG ROLE IN USERS'
        ELSE 'OK'
    END AS issue_type,
    u.id AS user_id,
    u.role AS user_role,
    u.status AS user_status
FROM public.guides g
LEFT JOIN public.users u ON g.auth_user_id = u.auth_user_id
WHERE g.auth_user_id IS NULL 
    OR u.id IS NULL
    OR u.role != 'guide'
ORDER BY g.created_at DESC;

-- ============================================================================
-- DELETE QUERIES FOR ORPHANED GUIDES
-- ============================================================================
-- WARNING: These queries will permanently delete data!
-- Always run the verification query first to confirm what will be deleted.
-- ============================================================================

-- STEP 1: Verification query - Check what will be deleted
-- Run this first to confirm the records that will be deleted
SELECT 
    u.id AS user_id,
    u.auth_user_id,
    u.voornaam,
    u.achternaam,
    u.email,
    u.role,
    u.status,
    u.organisatie_id,
    u.created_at,
    'WILL BE DELETED' AS action
FROM public.users u
LEFT JOIN public.guides g ON u.auth_user_id = g.auth_user_id
WHERE u.role = 'guide'
    AND g.id IS NULL
    AND u.auth_user_id IN (
        '8e1a9f26-331a-4126-acd0-0ac1303ae6ad',
        'c75941d3-ec31-44ec-8f0f-1757c9c3eabb',
        '1c9689a0-2259-4b9a-a1ad-8b78d105d4aa'
    )
ORDER BY u.created_at DESC;

-- STEP 2: Delete from public.users first
-- This will remove the user records from public.users
DELETE FROM public.users
WHERE role = 'guide'
    AND auth_user_id IN (
        '8e1a9f26-331a-4126-acd0-0ac1303ae6ad',
        'c75941d3-ec31-44ec-8f0f-1757c9c3eabb',
        '1c9689a0-2259-4b9a-a1ad-8b78d105d4aa'
    )
    AND NOT EXISTS (
        SELECT 1 FROM public.guides g 
        WHERE g.auth_user_id = users.auth_user_id
    );

-- STEP 3: Delete from auth.users
-- This will remove the authentication accounts
-- Note: Due to CASCADE, this should also clean up any remaining references
DELETE FROM auth.users
WHERE id IN (
    '8e1a9f26-331a-4126-acd0-0ac1303ae6ad',
    'c75941d3-ec31-44ec-8f0f-1757c9c3eabb',
    '1c9689a0-2259-4b9a-a1ad-8b78d105d4aa'
);

-- ALTERNATIVE: Single transaction approach (safer)
-- Run this in a transaction to ensure atomicity
BEGIN;

-- Delete from public.users
DELETE FROM public.users
WHERE role = 'guide'
    AND auth_user_id IN (
        '8e1a9f26-331a-4126-acd0-0ac1303ae6ad',
        'c75941d3-ec31-44ec-8f0f-1757c9c3eabb',
        '1c9689a0-2259-4b9a-a1ad-8b78d105d4aa'
    )
    AND NOT EXISTS (
        SELECT 1 FROM public.guides g 
        WHERE g.auth_user_id = users.auth_user_id
    );

-- Delete from auth.users
DELETE FROM auth.users
WHERE id IN (
    '8e1a9f26-331a-4126-acd0-0ac1303ae6ad',
    'c75941d3-ec31-44ec-8f0f-1757c9c3eabb',
    '1c9689a0-2259-4b9a-a1ad-8b78d105d4aa'
);

-- Verify deletion (should return 0 rows)
SELECT 
    u.id AS user_id,
    u.auth_user_id,
    u.email,
    'STILL EXISTS' AS status
FROM public.users u
WHERE u.auth_user_id IN (
    '8e1a9f26-331a-4126-acd0-0ac1303ae6ad',
    'c75941d3-ec31-44ec-8f0f-1757c9c3eabb',
    '1c9689a0-2259-4b9a-a1ad-8b78d105d4aa'
);

-- If verification shows 0 rows, commit the transaction
-- If not, rollback to undo changes
COMMIT;
-- ROLLBACK; -- Uncomment this if you need to undo the changes

