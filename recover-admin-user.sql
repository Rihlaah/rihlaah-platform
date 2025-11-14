-- ============================================
-- Recovery Script: Herstel Admin User
-- ============================================
-- Dit script herstelt een verwijderde admin user
-- 
-- STAP 1: Check of er nog een auth user bestaat (via email of metadata)
-- STAP 2: Als auth user bestaat, maak public.users record aan
-- STAP 3: Als auth user niet bestaat, geef instructies voor handmatige aanmaak

-- ============================================
-- STAP 1: Check of er nog auth users zijn met admin metadata
-- ============================================

-- Vervang 'admin-email@example.com' met het email adres van je admin
-- OF gebruik de query hieronder om alle mogelijke admin users te vinden

-- Option A: Zoek admin users op basis van email pattern
SELECT 
    id AS auth_user_id,
    email,
    raw_user_meta_data,
    created_at
FROM auth.users
WHERE email LIKE '%@admin.%'
   OR email LIKE 'admin@%'
   OR raw_user_meta_data->>'role' = 'admin'
   OR raw_user_meta_data->>'role' = '["admin"]'
   OR raw_user_meta_data->>'admin' = 'true'
ORDER BY created_at DESC;

-- Option B: Zoek op specifiek email adres (vervang met je admin email)
-- SELECT 
--     id AS auth_user_id,
--     email,
--     raw_user_meta_data,
--     created_at
-- FROM auth.users
-- WHERE email = 'admin-email@example.com';

-- ============================================
-- STAP 2: Herstel public.users record voor bestaande auth user
-- ============================================
-- Vervang de waarden hieronder met de juiste gegevens van je admin

-- Als je een auth user hebt gevonden, voer dit uit:
-- (Vervang 'AUTH_USER_ID_HIER' met de id uit de query hierboven)

DO $$
DECLARE
    v_auth_user_id UUID := 'AUTH_USER_ID_HIER'::UUID; -- VERVANG MET JE AUTH USER ID
    v_email TEXT := 'admin-email@example.com'; -- VERVANG MET JE ADMIN EMAIL
    v_voornaam TEXT := 'Admin'; -- VERVANG MET VOORNAAM
    v_achternaam TEXT := 'User'; -- VERVANG MET ACHTERNAAM
    v_user_id UUID;
    auth_user_exists BOOLEAN;
    user_exists BOOLEAN;
BEGIN
    -- Check of auth user bestaat
    SELECT EXISTS(SELECT 1 FROM auth.users WHERE id = v_auth_user_id) INTO auth_user_exists;
    
    IF NOT auth_user_exists THEN
        RAISE EXCEPTION 'Auth user met id % bestaat niet. Maak eerst een auth user aan via Supabase Dashboard.', v_auth_user_id;
    END IF;
    
    -- Check of user al bestaat in public.users
    SELECT EXISTS(SELECT 1 FROM public.users WHERE auth_user_id = v_auth_user_id) INTO user_exists;
    
    IF user_exists THEN
        RAISE NOTICE 'User record bestaat al in public.users voor auth_user_id: %', v_auth_user_id;
        RETURN;
    END IF;
    
    -- Maak nieuwe user record aan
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
        v_auth_user_id,
        v_email,
        v_voornaam,
        v_achternaam,
        ARRAY['admin']::text[],
        'actief',
        NULL, -- Admin heeft geen organisatie_id
        NOW(),
        NOW()
    )
    RETURNING id INTO v_user_id;
    
    RAISE NOTICE 'Admin user succesvol hersteld!';
    RAISE NOTICE 'User ID: %', v_user_id;
    RAISE NOTICE 'Auth User ID: %', v_auth_user_id;
    RAISE NOTICE 'Email: %', v_email;
END $$;

-- ============================================
-- STAP 3: Verificatie
-- ============================================

-- Check of user is aangemaakt
SELECT 
    u.id AS user_id,
    u.auth_user_id,
    u.email,
    u.voornaam,
    u.achternaam,
    u.role,
    u.status,
    au.email AS auth_email,
    au.raw_user_meta_data
FROM public.users u
JOIN auth.users au ON au.id = u.auth_user_id
WHERE u.role && ARRAY['admin']::text[]
ORDER BY u.created_at DESC;

-- ============================================
-- ALTERNATIEF: Als auth user niet bestaat, maak alles opnieuw aan
-- ============================================
-- Als de auth user ook is verwijderd, moet je:
-- 1. Via Supabase Dashboard → Authentication → Add User een nieuwe auth user aanmaken
-- 2. Noteer de auth_user_id
-- 3. Voer dan STAP 2 hierboven uit met de nieuwe auth_user_id

-- OF gebruik de create-admin API route:
-- POST /api/auth/create-admin
-- Body: { "email": "admin@example.com", "password": "secure-password", "voornaam": "Admin", "achternaam": "User" }

