-- ============================================
-- Cleanup Orphaned User Records
-- ============================================
-- Dit script verwijdert de orphaned user records die zijn ontstaan
-- door het testen voordat de fix was geïmplementeerd

-- User ID en auth_user_id van de orphaned records
-- public.users id: de3914c0-eafe-4b9c-b355-dcb696667ba6
-- auth_user_id: a8f091d1-8295-425c-821b-667997a71adb

-- ============================================
-- Stap 1: Verifieer dat records orphaned zijn
-- ============================================

-- Check of pelgrim nog bestaat
SELECT 
    'Pilgrim check' AS check_type,
    id,
    email,
    auth_user_id
FROM pilgrims
WHERE auth_user_id = 'a8f091d1-8295-425c-821b-667997a71adb';
-- Moet 0 rows teruggeven (orphaned)

-- Check of user nog bestaat
SELECT 
    'User check' AS check_type,
    id,
    email,
    auth_user_id,
    organisatie_id
FROM users
WHERE id = 'de3914c0-eafe-4b9c-b355-dcb696667ba6';
-- Moet 1 row teruggeven (orphaned)

-- Check of auth user nog bestaat
SELECT 
    'Auth user check' AS check_type,
    id,
    email
FROM auth.users
WHERE id = 'a8f091d1-8295-425c-821b-667997a71adb';
-- Moet 1 row teruggeven (orphaned)

-- ============================================
-- Stap 2: Verwijder user record (trigger zal auth.users opruimen)
-- ============================================

DELETE FROM public.users 
WHERE id = 'de3914c0-eafe-4b9c-b355-dcb696667ba6';

-- ============================================
-- Stap 3: Verifieer cleanup
-- ============================================

-- Check of user is verwijderd
SELECT 
    'User deleted check' AS check_type,
    COUNT(*) AS remaining_count
FROM users
WHERE id = 'de3914c0-eafe-4b9c-b355-dcb696667ba6';
-- Moet 0 teruggeven

-- Check of auth user is verwijderd (via trigger)
SELECT 
    'Auth user deleted check' AS check_type,
    COUNT(*) AS remaining_count
FROM auth.users
WHERE id = 'a8f091d1-8295-425c-821b-667997a71adb';
-- Moet 0 teruggeven (trigger heeft cleanup gedaan)

-- ============================================
-- Stap 4: (Fallback) Als trigger niet heeft gewerkt, verwijder handmatig
-- ============================================
-- Als de trigger niet heeft gewerkt, kun je dit handmatig uitvoeren:
-- DELETE FROM auth.users WHERE id = 'a8f091d1-8295-425c-821b-667997a71adb';

