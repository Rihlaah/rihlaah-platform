-- ============================================
-- Check what data exists for auth_user_id: 71e8977f-1ec5-4f58-ba36-d787af864508
-- ============================================

-- Check in public.users
SELECT 
    'public.users' AS table_name,
    id,
    email,
    voornaam,
    achternaam,
    role,
    organisatie_id,
    status,
    created_at
FROM public.users
WHERE auth_user_id = '71e8977f-1ec5-4f58-ba36-d787af864508';

-- Check in public.guides
SELECT 
    'public.guides' AS table_name,
    id,
    voornaam,
    achternaam,
    email,
    organisatie_id,
    status,
    profielfoto_url,
    created_at
FROM public.guides
WHERE auth_user_id = '71e8977f-1ec5-4f58-ba36-d787af864508';

-- Check in auth.users
SELECT 
    'auth.users' AS table_name,
    id,
    email,
    created_at,
    last_sign_in_at
FROM auth.users
WHERE id = '71e8977f-1ec5-4f58-ba36-d787af864508';

-- Check in public.pilgrims (just in case)
SELECT 
    'public.pilgrims' AS table_name,
    id,
    voornaam,
    achternaam,
    email,
    organisatie_id,
    created_at
FROM public.pilgrims
WHERE auth_user_id = '71e8977f-1ec5-4f58-ba36-d787af864508';

-- Check for any trip_pilgrims or group assignments
SELECT 
    'trip_pilgrims' AS table_name,
    tp.id,
    tp.trip_id,
    tp.pilgrim_id
FROM public.trip_pilgrims tp
JOIN public.pilgrims p ON tp.pilgrim_id = p.id
WHERE p.auth_user_id = '71e8977f-1ec5-4f58-ba36-d787af864508';

-- Check for any groups where this user is a guide
SELECT 
    'groups' AS table_name,
    g.id,
    g.trip_id,
    g.group_name,
    g.guide_id
FROM public.groups g
JOIN public.guides gu ON g.guide_id = gu.id
WHERE gu.auth_user_id = '71e8977f-1ec5-4f58-ba36-d787af864508';

-- Check for any trips that reference this guide as begeleider
SELECT 
    'trips' AS table_name,
    t.id,
    t.reisnaam,
    t.organisatie_id,
    t.begeleider_id,
    t.status
FROM public.trips t
JOIN public.guides gu ON t.begeleider_id = gu.id
WHERE gu.auth_user_id = '71e8977f-1ec5-4f58-ba36-d787af864508';

