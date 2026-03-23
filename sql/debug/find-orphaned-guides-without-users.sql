-- ============================================
-- Find guides that exist in public.guides and auth.users
-- but are missing from public.users
-- ============================================

-- Find guides without corresponding users record
SELECT 
    g.id AS guide_id,
    g.auth_user_id,
    g.organisatie_id,
    g.voornaam,
    g.achternaam,
    g.email,
    g.mobiel,
    g.status AS guide_status,
    g.created_at AS guide_created_at,
    -- Check if user exists in public.users
    CASE 
        WHEN u.id IS NOT NULL THEN 'EXISTS in users'
        ELSE 'MISSING from users'
    END AS users_table_status,
    u.id AS user_id,
    u.role AS user_role,
    u.status AS user_status,
    -- Check if auth user exists
    CASE 
        WHEN au.id IS NOT NULL THEN 'EXISTS in auth.users'
        ELSE 'MISSING from auth.users'
    END AS auth_users_status
FROM public.guides g
LEFT JOIN public.users u ON u.auth_user_id = g.auth_user_id AND u.organisatie_id = g.organisatie_id
LEFT JOIN auth.users au ON au.id = g.auth_user_id
WHERE u.id IS NULL  -- Only show guides without users record
ORDER BY g.created_at DESC;

-- Count orphaned guides
SELECT 
    COUNT(*) AS orphaned_guides_count
FROM public.guides g
LEFT JOIN public.users u ON u.auth_user_id = g.auth_user_id AND u.organisatie_id = g.organisatie_id
WHERE u.id IS NULL;

