-- Script: Maak public.users record voor handmatig aangemaakte admin
-- 
-- Gebruik:
-- 1. Maak admin aan in Supabase Dashboard (Authentication > Users > Add User)
-- 2. Kopieer de User UID (auth_user_id) uit Supabase Dashboard
-- 3. Pas onderstaande waarden aan en voer het script uit in Supabase SQL Editor
--
-- Let op: Vervang alle 'YOUR_*' waarden met de juiste waarden

-- Check eerst of de user al bestaat
DO $$
DECLARE
    v_auth_user_id UUID := 'YOUR_AUTH_USER_ID_HERE';  -- Vervang met de User UID uit Supabase Dashboard
    v_email TEXT := 'admin@example.com';              -- Vervang met het email adres van de admin
    v_voornaam TEXT := 'Admin';                       -- Vervang met voornaam
    v_achternaam TEXT := 'User';                      -- Vervang met achternaam
    v_user_exists BOOLEAN;
BEGIN
    -- Check of admin user al bestaat (voor deze auth_user_id, met organisatie_id IS NULL)
    -- Admins hebben geen organisatie_id
    SELECT EXISTS(
        SELECT 1 
        FROM public.users 
        WHERE auth_user_id = v_auth_user_id
          AND organisatie_id IS NULL
    ) INTO v_user_exists;
    
    IF v_user_exists THEN
        -- Update bestaande admin user
        UPDATE public.users
        SET 
            email = v_email,
            voornaam = v_voornaam,
            achternaam = v_achternaam,
            role = ARRAY['admin']::text[],
            status = 'actief',
            updated_at = NOW()
        WHERE auth_user_id = v_auth_user_id
          AND organisatie_id IS NULL;
        
        RAISE NOTICE 'Admin user updated successfully';
    ELSE
        -- Insert nieuwe user
        INSERT INTO public.users (
            id,
            auth_user_id,
            email,
            voornaam,
            achternaam,
            role,
            status,
            organisatie_id,  -- NULL voor admin (admins hebben geen organisatie)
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
            NULL,  -- Admins hebben geen organisatie_id
            NOW(),
            NOW()
        );
        
        RAISE NOTICE 'Admin user created successfully';
    END IF;
END $$;

-- Verificatie: Check of de admin is aangemaakt
SELECT 
    id,
    auth_user_id,
    email,
    voornaam,
    achternaam,
    role,
    status,
    created_at
FROM public.users
WHERE auth_user_id = 'YOUR_AUTH_USER_ID_HERE';  -- Vervang met de User UID

-- Check totaal aantal admins
SELECT 
    COUNT(*) as totaal_admins,
    COUNT(*) FILTER (WHERE status = 'actief') as actieve_admins
FROM public.users
WHERE role && ARRAY['admin']::text[];

-- Optioneel: Voeg admin toe aan admin_whitelist (voor cleanup protection)
INSERT INTO public.admin_whitelist (auth_user_id, created_at)
VALUES ('YOUR_AUTH_USER_ID_HERE', NOW())  -- Vervang met de User UID
ON CONFLICT (auth_user_id) DO NOTHING;

-- Verificatie: Check admin_whitelist
SELECT 
    aw.auth_user_id,
    u.email,
    u.voornaam,
    u.achternaam,
    aw.created_at
FROM public.admin_whitelist aw
LEFT JOIN public.users u ON u.auth_user_id = aw.auth_user_id
WHERE aw.auth_user_id = 'YOUR_AUTH_USER_ID_HERE';  -- Vervang met de User UID

