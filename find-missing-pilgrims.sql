-- ============================================
-- 1. ALL PILGRIM USERS (from public.users)
-- ============================================
SELECT 
    'TOTAL PILGRIMS' as category,
    u.auth_user_id,
    u.email,
    COALESCE(u.voornaam, 'Geen voornaam') as voornaam,
    COALESCE(u.achternaam, 'Geen achternaam') as achternaam,
    u.status,
    o.bedrijfsnaam as organisatie_naam,
    CASE WHEN p.id IS NOT NULL THEN 'Ja' ELSE 'Nee' END as heeft_pilgrim_record
FROM public.users u
LEFT JOIN public.pilgrims p ON u.auth_user_id = p.auth_user_id
LEFT JOIN public.organisaties o ON u.organisatie_id = o.id
WHERE u.role = 'pilgrim'
ORDER BY u.achternaam, u.voornaam;

-- ============================================
-- 2. PILGRIMS WITH RECORD (in both tables)
-- ============================================
SELECT 
    'PILGRIMS WITH RECORD' as category,
    u.auth_user_id,
    u.email,
    COALESCE(p.voornaam, u.voornaam, 'Geen voornaam') as voornaam,
    COALESCE(p.achternaam, u.achternaam, 'Geen achternaam') as achternaam,
    u.status as user_status,
    p.accountstatus as pilgrim_status,
    o.bedrijfsnaam as organisatie_naam
FROM public.users u
INNER JOIN public.pilgrims p ON u.auth_user_id = p.auth_user_id
LEFT JOIN public.organisaties o ON u.organisatie_id = o.id
WHERE u.role = 'pilgrim'
ORDER BY p.achternaam, p.voornaam;

-- ============================================
-- 3. MISSING PILGRIMS (only in users, not in pilgrims)
-- ============================================
SELECT 
    'MISSING PILGRIMS' as category,
    u.auth_user_id,
    u.email,
    COALESCE(u.voornaam, 'Geen voornaam') as voornaam,
    COALESCE(u.achternaam, 'Geen achternaam') as achternaam,
    u.status,
    u.organisatie_id,
    o.bedrijfsnaam as organisatie_naam,
    u.created_at
FROM public.users u
LEFT JOIN public.pilgrims p ON u.auth_user_id = p.auth_user_id
LEFT JOIN public.organisaties o ON u.organisatie_id = o.id
WHERE u.role = 'pilgrim'
  AND p.id IS NULL  -- No matching record in pilgrims table
ORDER BY u.created_at DESC;

-- ============================================
-- 4. SUMMARY COUNTS
-- ============================================
SELECT 
    COUNT(*) as total_pilgrim_users,
    COUNT(p.id) as pilgrims_with_record,
    COUNT(*) - COUNT(p.id) as missing_pilgrim_records
FROM public.users u
LEFT JOIN public.pilgrims p ON u.auth_user_id = p.auth_user_id
WHERE u.role = 'pilgrim';
