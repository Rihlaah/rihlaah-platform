-- ============================================
-- Recovery Script: Herstel Admin User (Simple)
-- ============================================
-- Vervang de waarden hieronder met je admin gegevens

-- STAP 1: Vind je admin auth user (voer eerst deze query uit)
SELECT 
    id AS auth_user_id,
    email,
    created_at
FROM auth.users
WHERE email = 'VERVANG_MET_ADMIN_EMAIL' -- Vervang met je admin email
   OR email LIKE '%@admin.%'
   OR email LIKE 'admin@%'
ORDER BY created_at DESC
LIMIT 1;

-- STAP 2: Als je een auth user hebt gevonden, voer dit uit
-- (Vervang 'AUTH_USER_ID' met de id uit STAP 1)

INSERT INTO public.users (
    id,
    auth_user_id,
    email,
    voornaam,
    achternaam,
    role,
    status,
    organisatie_id,
    created_at,
    updated_at
) VALUES (
    gen_random_uuid(),
    'AUTH_USER_ID'::UUID, -- VERVANG MET AUTH USER ID UIT STAP 1
    'admin-email@example.com', -- VERVANG MET ADMIN EMAIL
    'Admin', -- VERVANG MET VOORNAAM
    'User', -- VERVANG MET ACHTERNAAM
    ARRAY['admin']::text[],
    'actief',
    NULL,
    NOW(),
    NOW()
)
ON CONFLICT DO NOTHING; -- Voorkom errors als user al bestaat

-- STAP 3: Verificatie
SELECT 
    u.id AS user_id,
    u.email,
    u.role,
    u.status,
    au.email AS auth_email
FROM public.users u
JOIN auth.users au ON au.id = u.auth_user_id
WHERE u.role && ARRAY['admin']::text[];

