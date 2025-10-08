-- ============================================
-- Delete orphaned pilgrim users from failed imports
-- ============================================
-- These users were created during failed imports and need to be cleaned up
-- They exist in auth.users and public.users but are not properly linked to trips

BEGIN;

-- List of auth_user_ids to delete
DO $$
DECLARE
    auth_ids UUID[] := ARRAY[
        '63e20f9a-d283-49c5-8d3b-a63ef62d256e',
        '4892cd8e-75bf-4da4-b481-819a4224a619',
        'b868bc79-01f3-4a19-9e90-54b567612139',
        '5c1a4586-23e8-45e2-8186-99d68a4b7550',
        '6f468e1c-85a7-4800-9121-86c303d5474e',
        '21c07004-a98c-4911-846a-e22b682aa3e3',
        '19612dbe-4479-4b45-8319-5631f540a8ed',
        '5775619c-2015-48d9-99f2-38975bd52e53',
        'de6f2cb4-c626-4b9e-a64c-0406835d5e9b',
        '1dfb6fcf-93f2-47e2-92ba-74512e447e17',
        '737e9b1f-b3a3-49b6-849c-3da4334644ad',
        'dad83b81-1029-409c-9932-21b7b139ff92'
    ];
    auth_id UUID;
BEGIN
    -- Delete from public.pilgrims first (foreign key constraint)
    RAISE NOTICE 'Deleting from public.pilgrims...';
    DELETE FROM public.pilgrims 
    WHERE auth_user_id = ANY(auth_ids);
    RAISE NOTICE 'Deleted % pilgrim records', FOUND;
    
    -- Delete from public.users
    RAISE NOTICE 'Deleting from public.users...';
    DELETE FROM public.users 
    WHERE auth_user_id = ANY(auth_ids);
    RAISE NOTICE 'Deleted % user records', FOUND;
    
    -- Delete from auth.users (one by one)
    RAISE NOTICE 'Deleting from auth.users...';
    FOREACH auth_id IN ARRAY auth_ids
    LOOP
        DELETE FROM auth.users WHERE id = auth_id;
        IF FOUND THEN
            RAISE NOTICE 'Deleted auth user: %', auth_id;
        END IF;
    END LOOP;
END $$;

-- Verify deletion
SELECT 
    'Verification: Remaining users with these auth_user_ids' as check_type,
    COUNT(*) as count
FROM public.users
WHERE auth_user_id IN (
    '63e20f9a-d283-49c5-8d3b-a63ef62d256e',
    '4892cd8e-75bf-4da4-b481-819a4224a619',
    'b868bc79-01f3-4a19-9e90-54b567612139',
    '5c1a4586-23e8-45e2-8186-99d68a4b7550',
    '6f468e1c-85a7-4800-9121-86c303d5474e',
    '21c07004-a98c-4911-846a-e22b682aa3e3',
    '19612dbe-4479-4b45-8319-5631f540a8ed',
    '5775619c-2015-48d9-99f2-38975bd52e53',
    'de6f2cb4-c626-4b9e-a64c-0406835d5e9b',
    '1dfb6fcf-93f2-47e2-92ba-74512e447e17',
    '737e9b1f-b3a3-49b6-849c-3da4334644ad',
    'dad83b81-1029-409c-9932-21b7b139ff92'
);

SELECT 
    'Verification: Remaining auth users' as check_type,
    COUNT(*) as count
FROM auth.users
WHERE id IN (
    '63e20f9a-d283-49c5-8d3b-a63ef62d256e',
    '4892cd8e-75bf-4da4-b481-819a4224a619',
    'b868bc79-01f3-4a19-9e90-54b567612139',
    '5c1a4586-23e8-45e2-8186-99d68a4b7550',
    '6f468e1c-85a7-4800-9121-86c303d5474e',
    '21c07004-a98c-4911-846a-e22b682aa3e3',
    '19612dbe-4479-4b45-8319-5631f540a8ed',
    '5775619c-2015-48d9-99f2-38975bd52e53',
    'de6f2cb4-c626-4b9e-a64c-0406835d5e9b',
    '1dfb6fcf-93f2-47e2-92ba-74512e447e17',
    '737e9b1f-b3a3-49b6-849c-3da4334644ad',
    'dad83b81-1029-409c-9932-21b7b139ff92'
);

COMMIT;

-- If you want to rollback instead of commit, replace COMMIT with:
-- ROLLBACK;
