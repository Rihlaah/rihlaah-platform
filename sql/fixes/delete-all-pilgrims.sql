-- ============================================
-- DELETE ALL PILGRIMS SCRIPT
-- ============================================
-- ⚠️  WAARSCHUWING: Dit script verwijdert ALLE pelgrims uit de database!
-- ⚠️  Dit is een onomkeerbare operatie!
-- 
-- Dit script verwijdert:
-- 1. Alle pelgrims uit de pilgrims tabel
-- 2. Alle gebruikers met rol 'pilgrim' uit de users tabel  
-- 3. Alle auth gebruikers die pelgrims waren
-- 4. Alle koppelingen tussen pelgrims en trips
-- 5. Alle koppelingen tussen pelgrims en groepen
--
-- Gebruik dit script ALLEEN als je zeker weet dat je alle pelgrims wilt verwijderen!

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

SELECT 
    'Group-pilgrim koppelingen' as tabel,
    COUNT(*) as aantal
FROM public.group_pilgrims;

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
        -- 4. VERWIJDER ALLE PILGRIMS (ALLEEN ALS BEVESTIGD)
        -- ============================================
        
        RAISE NOTICE 'Beginnen met verwijderen van alle pelgrims...';
        
        -- Stap 1: Verwijder group-pilgrim koppelingen
        RAISE NOTICE 'Verwijderen van group-pilgrim koppelingen...';
        DELETE FROM public.group_pilgrims;
        RAISE NOTICE 'Group-pilgrim koppelingen verwijderd.';
        
        -- Stap 2: Verwijder trip-pilgrim koppelingen  
        RAISE NOTICE 'Verwijderen van trip-pilgrim koppelingen...';
        DELETE FROM public.trip_pilgrims;
        RAISE NOTICE 'Trip-pilgrim koppelingen verwijderd.';
        
        -- Stap 3: Verwijder pilgrims records
        RAISE NOTICE 'Verwijderen van pilgrims records...';
        DELETE FROM public.pilgrims;
        RAISE NOTICE 'Pilgrims records verwijderd.';
        
        -- Stap 4: Verwijder users met rol 'pilgrim'
        RAISE NOTICE 'Verwijderen van users met rol pilgrim...';
        DELETE FROM public.users WHERE role = 'pilgrim';
        RAISE NOTICE 'Users met rol pilgrim verwijderd.';
        
        -- Stap 5: Verwijder auth users (dit moet via de API, niet direct via SQL)
        RAISE NOTICE 'WAARSCHUWING: Auth users moeten handmatig worden verwijderd via de applicatie!';
        RAISE NOTICE 'Gebruik de delete-user API endpoint voor elke auth user.';
        
        RAISE NOTICE '✅ Alle pelgrims succesvol verwijderd uit de database!';
        RAISE NOTICE '⚠️  Vergeet niet om auth users te verwijderen via de applicatie!';
        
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

SELECT 
    'Group-pilgrim koppelingen' as tabel,
    COUNT(*) as aantal
FROM public.group_pilgrims;

-- ============================================
-- 6. INSTRUCTIES VOOR AUTH USERS
-- ============================================

SELECT 'INSTRUCTIES VOOR AUTH USERS:' as info;
SELECT 'Auth users kunnen niet direct via SQL worden verwijderd.' as info;
SELECT 'Gebruik de delete-user API endpoint of Supabase Dashboard.' as info;
SELECT 'Of gebruik de delete-orphaned-pilgrims.sql script.' as info;
