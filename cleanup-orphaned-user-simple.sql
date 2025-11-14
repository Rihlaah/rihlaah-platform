-- ============================================
-- Cleanup Orphaned User Records - Simple Version
-- ============================================
-- Verwijdert de orphaned user records

-- Verwijder user record (trigger zal automatisch auth.users opruimen)
DELETE FROM public.users 
WHERE id = 'de3914c0-eafe-4b9c-b355-dcb696667ba6';

-- Verifieer dat beide records zijn verwijderd
SELECT 
    'Verificatie' AS check_type,
    (SELECT COUNT(*) FROM users WHERE id = 'de3914c0-eafe-4b9c-b355-dcb696667ba6') AS users_count,
    (SELECT COUNT(*) FROM auth.users WHERE id = 'a8f091d1-8295-425c-821b-667997a71adb') AS auth_users_count;
-- Beide moeten 0 zijn

