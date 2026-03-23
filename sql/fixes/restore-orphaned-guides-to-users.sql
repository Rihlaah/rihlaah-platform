-- ============================================
-- Restore orphaned guides to public.users table
-- This script creates missing public.users records for guides
-- that exist in public.guides and auth.users but not in public.users
-- ============================================
-- ⚠️ BELANGRIJK: Maak eerst een backup voordat je dit script uitvoert!

-- Step 1: Show what will be restored (preview)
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
    'WILL BE CREATED' AS action
FROM public.guides g
LEFT JOIN public.users u ON u.auth_user_id = g.auth_user_id AND u.organisatie_id = g.organisatie_id
WHERE u.id IS NULL  -- Only guides without users record
ORDER BY g.created_at DESC;

-- Step 2: Create missing users records for orphaned guides
-- Note: We use COALESCE to handle NULL values and set defaults
INSERT INTO public.users (
    auth_user_id,
    email,
    voornaam,
    achternaam,
    mobiel,
    role,
    organisatie_id,
    status,
    created_at,
    updated_at
)
SELECT 
    g.auth_user_id,
    COALESCE(g.email, 'unknown@example.com') AS email,
    COALESCE(g.voornaam, '') AS voornaam,
    COALESCE(g.achternaam, '') AS achternaam,
    g.mobiel,
    ARRAY['guide']::text[] AS role,  -- Set role to ['guide']
    g.organisatie_id,
    COALESCE(g.status, 'actief') AS status,  -- Use guide status or default to 'actief'
    COALESCE(g.created_at, NOW()) AS created_at,
    NOW() AS updated_at
FROM public.guides g
LEFT JOIN public.users u ON u.auth_user_id = g.auth_user_id AND u.organisatie_id = g.organisatie_id
WHERE u.id IS NULL  -- Only guides without users record
  AND g.auth_user_id IS NOT NULL  -- Only guides with auth_user_id
ON CONFLICT DO NOTHING;  -- Skip if somehow a conflict occurs

-- Step 3: Verify restoration
SELECT 
    g.id AS guide_id,
    g.auth_user_id,
    g.organisatie_id,
    g.email,
    CASE 
        WHEN u.id IS NOT NULL THEN 'RESTORED ✓'
        ELSE 'STILL MISSING ✗'
    END AS restoration_status,
    u.id AS user_id,
    u.role AS user_role,
    u.status AS user_status
FROM public.guides g
LEFT JOIN public.users u ON u.auth_user_id = g.auth_user_id AND u.organisatie_id = g.organisatie_id
WHERE g.auth_user_id IS NOT NULL
ORDER BY g.created_at DESC;

-- Step 4: Count remaining orphaned guides (should be 0)
SELECT 
    COUNT(*) AS remaining_orphaned_guides
FROM public.guides g
LEFT JOIN public.users u ON u.auth_user_id = g.auth_user_id AND u.organisatie_id = g.organisatie_id
WHERE u.id IS NULL;

