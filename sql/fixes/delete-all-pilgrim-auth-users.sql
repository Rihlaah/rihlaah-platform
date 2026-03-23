-- ============================================
-- DELETE ALL PILGRIM AUTH USERS SCRIPT
-- ============================================
-- ⚠️  WAARSCHUWING: Dit script verwijdert ALLE pelgrim auth users!
-- ⚠️  Dit is een onomkeerbare operatie!
-- 
-- Dit script verwijdert:
-- 1. Alle auth users die pelgrims waren
-- 2. Gebruikt de auth.users tabel (niet public.users)
-- 3. Verwijdert alleen users die geen public.users record hebben
--    (om te voorkomen dat actieve users worden verwijderd)
--
-- Gebruik dit script ALLEEN als je zeker weet dat je alle pelgrim auth users wilt verwijderen!

-- ============================================
-- 1. VERIFICATIE: Toon huidige aantallen
-- ============================================

SELECT 'VERIFICATIE - Huidige aantallen:' as info;

-- Totaal aantal auth users
SELECT 
    'Totaal auth users' as tabel,
    COUNT(*) as aantal
FROM auth.users;

-- Auth users die pelgrims waren (hebben public.users record)
SELECT 
    'Auth users met public.users record' as tabel,
    COUNT(*) as aantal
FROM auth.users au
INNER JOIN public.users pu ON au.id = pu.auth_user_id
WHERE pu.role = 'pilgrim';

-- Auth users zonder public.users record (orphaned)
SELECT 
    'Orphaned auth users (geen public.users)' as tabel,
    COUNT(*) as aantal
FROM auth.users au
LEFT JOIN public.users pu ON au.id = pu.auth_user_id
WHERE pu.auth_user_id IS NULL;

-- ============================================
-- 2. VERIFICATIE: Toon voorbeelden van data
-- ============================================

SELECT 'VERIFICATIE - Voorbeelden van pelgrim auth users:' as info;

-- Toon pelgrim auth users met public.users record
SELECT 
    au.id as auth_user_id,
    au.email as auth_email,
    au.created_at as auth_created,
    pu.role,
    pu.status,
    pu.voornaam,
    pu.achternaam
FROM auth.users au
INNER JOIN public.users pu ON au.id = pu.auth_user_id
WHERE pu.role = 'pilgrim'
LIMIT 5;

-- Toon orphaned auth users
SELECT 
    au.id as auth_user_id,
    au.email as auth_email,
    au.created_at as auth_created,
    'ORPHANED' as status
FROM auth.users au
LEFT JOIN public.users pu ON au.id = pu.auth_user_id
WHERE pu.auth_user_id IS NULL
LIMIT 5;

-- ============================================
-- 3. BEVESTIGING VEREIST
-- ============================================
-- 
-- Om dit script uit te voeren, moet je de onderstaande regel 
-- handmatig aanpassen van 'FALSE' naar 'TRUE'
-- 
-- Dit voorkomt per ongeluk uitvoeren van het script

DO $$
DECLARE
    deleted_count INTEGER := 0;
    total_count INTEGER := 0;
BEGIN
    -- ⚠️  VERANDER DEZE WAARDE NAAR TRUE OM HET SCRIPT UIT TE VOEREN ⚠️
    IF FALSE THEN  -- <-- VERANDER FALSE NAAR TRUE
    
        -- ============================================
        -- 4. VERWIJDER PILGRIM AUTH USERS (ALLEEN ALS BEVESTIGD)
        -- ============================================
        
        RAISE NOTICE 'Beginnen met verwijderen van pelgrim auth users...';
        
        -- Stap 1: Verwijder auth users die pelgrims waren
        RAISE NOTICE 'Verwijderen van auth users met pelgrim public.users record...';
        
        -- Eerst tellen hoeveel er zijn
        SELECT COUNT(*) INTO total_count
        FROM auth.users au
        INNER JOIN public.users pu ON au.id = pu.auth_user_id
        WHERE pu.role = 'pilgrim';
        
        RAISE NOTICE 'Gevonden % pelgrim auth users om te verwijderen', total_count;
        
        -- Verwijder de auth users
        DELETE FROM auth.users 
        WHERE id IN (
            SELECT au.id
            FROM auth.users au
            INNER JOIN public.users pu ON au.id = pu.auth_user_id
            WHERE pu.role = 'pilgrim'
        );
        
        GET DIAGNOSTICS deleted_count = ROW_COUNT;
        RAISE NOTICE '✅ % pelgrim auth users verwijderd', deleted_count;
        
        -- Stap 2: Verwijder orphaned auth users (geen public.users record)
        RAISE NOTICE 'Verwijderen van orphaned auth users...';
        
        -- Eerst tellen hoeveel orphaned users er zijn
        SELECT COUNT(*) INTO total_count
        FROM auth.users au
        LEFT JOIN public.users pu ON au.id = pu.auth_user_id
        WHERE pu.auth_user_id IS NULL;
        
        RAISE NOTICE 'Gevonden % orphaned auth users om te verwijderen', total_count;
        
        -- Verwijder orphaned auth users
        DELETE FROM auth.users 
        WHERE id NOT IN (
            SELECT DISTINCT auth_user_id 
            FROM public.users 
            WHERE auth_user_id IS NOT NULL
        );
        
        GET DIAGNOSTICS deleted_count = ROW_COUNT;
        RAISE NOTICE '✅ % orphaned auth users verwijderd', deleted_count;
        
        RAISE NOTICE '✅ Alle pelgrim auth users succesvol verwijderd!';
        RAISE NOTICE '🎯 Database is nu volledig schoon voor nieuwe import!';
        
    ELSE
        RAISE NOTICE '❌ Script niet uitgevoerd. Verander FALSE naar TRUE om te bevestigen.';
        RAISE NOTICE '⚠️  Dit voorkomt per ongeluk verwijderen van alle pelgrim auth users!';
    END IF;
END $$;

-- ============================================
-- 5. FINALE VERIFICATIE
-- ============================================

SELECT 'FINALE VERIFICATIE - Aantallen na verwijdering:' as info;

-- Totaal aantal auth users na verwijdering
SELECT 
    'Totaal auth users na verwijdering' as tabel,
    COUNT(*) as aantal
FROM auth.users;

-- Auth users die pelgrims waren (zouden 0 moeten zijn)
SELECT 
    'Auth users met pelgrim public.users record' as tabel,
    COUNT(*) as aantal
FROM auth.users au
INNER JOIN public.users pu ON au.id = pu.auth_user_id
WHERE pu.role = 'pilgrim';

-- Orphaned auth users (zouden 0 moeten zijn)
SELECT 
    'Orphaned auth users (geen public.users)' as tabel,
    COUNT(*) as aantal
FROM auth.users au
LEFT JOIN public.users pu ON au.id = pu.auth_user_id
WHERE pu.auth_user_id IS NULL;

-- ============================================
-- 6. VOLGENDE STAPPEN
-- ============================================

SELECT 'VOLGENDE STAPPEN:' as info;
SELECT '1. Database is nu volledig schoon' as info;
SELECT '2. Importeer pelgrims opnieuw via de applicatie' as info;
SELECT '3. Groepen worden automatisch aangemaakt bij import' as info;
SELECT '4. Auth users worden automatisch aangemaakt bij import' as info;
