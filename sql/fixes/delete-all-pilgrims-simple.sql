-- ============================================
-- Simple Delete All Pilgrims Script
-- ============================================
-- Quick script to delete all pilgrims for testing
-- Just run this script - no configuration needed

-- Delete in correct order (respecting foreign key constraints)

-- 1. Remove pilgrims from groups
DELETE FROM public.group_pilgrims;

-- 2. Remove pilgrims from trips  
DELETE FROM public.trip_pilgrims;

-- 3. Delete pilgrim records
DELETE FROM public.pilgrims;

-- 4. Delete pilgrim users
DELETE FROM public.users WHERE role = 'pilgrim';

-- Show results
SELECT 'Pilgrims deleted successfully!' as message;
