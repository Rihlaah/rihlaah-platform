-- Find users with role 'pilgrim' that don't have a record in public.pilgrims table

SELECT 
    u.id as user_id,
    u.auth_user_id,
    u.email,
    u.voornaam,
    u.achternaam,
    u.role,
    u.status,
    u.organisatie_id,
    u.created_at,
    o.bedrijfsnaam as organisatie_naam
FROM public.users u
LEFT JOIN public.pilgrims p ON u.auth_user_id = p.auth_user_id
LEFT JOIN public.organisaties o ON u.organisatie_id = o.id
WHERE u.role = 'pilgrim'
  AND p.id IS NULL  -- No matching record in pilgrims table
ORDER BY u.created_at DESC;

-- Count summary
SELECT 
    COUNT(*) as total_pilgrim_users,
    COUNT(p.id) as pilgrims_with_record,
    COUNT(*) - COUNT(p.id) as missing_pilgrim_records
FROM public.users u
LEFT JOIN public.pilgrims p ON u.auth_user_id = p.auth_user_id
WHERE u.role = 'pilgrim';
