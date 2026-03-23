-- ============================================
-- DELETE EXISTING PILGRIMS SCRIPT
-- ============================================
-- This script removes existing pilgrims that were created before
-- the groups functionality was implemented.
-- 
-- This script removes:
-- 1. All pilgrims from the pilgrims table
-- 2. All users with role 'pilgrim' from the users table  
-- 3. All auth users who were pilgrims
-- 4. All trip-pilgrim links
-- 5. Skips group-pilgrim links (since they don't exist yet)
--
-- ⚠️  WAARSCHUWING: Dit script verwijdert ALLE bestaande pelgrims!

-- ============================================
-- 1. VERIFICATIE: Toon huidige aantallen
-- ============================================

SELECT 'VERIFICATIE - Huidige aantallen:' as info;

SELECT 
    'Pilgrims in pilgrims tabel' as tabel,
    COUNT(*) as aantal
FROM public.pilgrims;

SELECT 
    'Users met rol pilgrim' as tabel,
    COUNT(*) as aantal
FROM public.users 
WHERE role = 'pilgrim';

SELECT 
    'Trip-pilgrim koppelingen' as tabel,
    COUNT(*) as aantal
FROM public.trip_pilgrims;

-- ============================================
-- 2. VERIFICATIE: Toon voorbeelden van data
-- ============================================

SELECT 'VERIFICATIE - Voorbeelden van pelgrims:' as info;

SELECT 
    p.id,
    p.voornaam,
    p.achternaam,
    p.email,
    u.role,
    u.status
FROM public.pilgrims p
LEFT JOIN public.users u ON p.auth_user_id = u.auth_user_id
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
BEGIN
    -- ⚠️  VERANDER DEZE WAARDE NAAR TRUE OM HET SCRIPT UIT TE VOEREN ⚠️
    IF FALSE THEN  -- <-- VERANDER FALSE NAAR TRUE
    
        -- ============================================
        -- 4. VERWIJDER BESTAANDE PILGRIMS (ALLEEN ALS BEVESTIGD)
        -- ============================================
        
        RAISE NOTICE 'Beginnen met verwijderen van bestaande pelgrims...';
        
        -- Stap 1: Verwijder trip-pilgrim koppelingen (deze bestaan wel)
        RAISE NOTICE 'Verwijderen van trip-pilgrim koppelingen...';
        DELETE FROM public.trip_pilgrims;
        RAISE NOTICE 'Trip-pilgrim koppelingen verwijderd.';
        
        -- Stap 2: Verwijder pilgrims records
        RAISE NOTICE 'Verwijderen van pilgrims records...';
        DELETE FROM public.pilgrims;
        RAISE NOTICE 'Pilgrims records verwijderd.';
        
        -- Stap 3: Verwijder users met rol 'pilgrim'
        RAISE NOTICE 'Verwijderen van users met rol pilgrim...';
        DELETE FROM public.users WHERE role = 'pilgrim';
        RAISE NOTICE 'Users met rol pilgrim verwijderd.';
        
        -- Stap 4: Verwijder auth users (dit moet via de API, niet direct via SQL)
        RAISE NOTICE 'WAARSCHUWING: Auth users moeten handmatig worden verwijderd via de applicatie!';
        RAISE NOTICE 'Gebruik de delete-user API endpoint voor elke auth user.';
        
        RAISE NOTICE '✅ Alle bestaande pelgrims succesvol verwijderd uit de database!';
        RAISE NOTICE '⚠️  Vergeet niet om auth users te verwijderen via de applicatie!';
        RAISE NOTICE '🎯 Je kunt nu pelgrims opnieuw importeren en groepen worden automatisch aangemaakt!';
        
    ELSE
        RAISE NOTICE '❌ Script niet uitgevoerd. Verander FALSE naar TRUE om te bevestigen.';
        RAISE NOTICE '⚠️  Dit voorkomt per ongeluk verwijderen van alle pelgrims!';
    END IF;
END $$;

-- ============================================
-- 5. FINALE VERIFICATIE
-- ============================================

SELECT 'FINALE VERIFICATIE - Aantallen na verwijdering:' as info;

SELECT 
    'Pilgrims in pilgrims tabel' as tabel,
    COUNT(*) as aantal
FROM public.pilgrims;

SELECT 
    'Users met rol pilgrim' as tabel,
    COUNT(*) as aantal
FROM public.users 
WHERE role = 'pilgrim';

SELECT 
    'Trip-pilgrim koppelingen' as tabel,
    COUNT(*) as aantal
FROM public.trip_pilgrims;

-- ============================================
-- 6. INSTRUCTIES VOOR AUTH USERS
-- ============================================

SELECT 'INSTRUCTIES VOOR AUTH USERS:' as info;
SELECT 'Auth users kunnen niet direct via SQL worden verwijderd.' as info;
SELECT 'Gebruik de delete-user API endpoint of Supabase Dashboard.' as info;
SELECT 'Of gebruik de delete-orphaned-pilgrims.sql script.' as info;

-- ============================================
-- 7. VOLGENDE STAPPEN
-- ============================================

SELECT 'VOLGENDE STAPPEN:' as info;
SELECT '1. Verwijder auth users via delete-orphaned-pilgrims.sql' as info;
SELECT '2. Importeer pelgrims opnieuw via de applicatie' as info;
SELECT '3. Groepen worden automatisch aangemaakt bij import' as info;
