-- ============================================
-- Reset Room Management Data
-- ============================================
-- This script removes all room management data to allow for fresh testing
-- WARNING: This will delete ALL room assignments, rooms, and room type counts

-- ============================================
-- 1. Delete all room assignments first (due to foreign key constraints)
-- ============================================

DELETE FROM public.room_assignments;

-- ============================================
-- 2. Delete all room availability records
-- ============================================

DELETE FROM public.room_availability;

-- ============================================
-- 3. Delete all room type counts
-- ============================================

DELETE FROM public.room_type_counts;

-- ============================================
-- 4. Verification queries (optional - to check if deletion was successful)
-- ============================================

-- Check if all data is removed
SELECT 'room_assignments' as table_name, COUNT(*) as remaining_records FROM public.room_assignments
UNION ALL
SELECT 'room_availability' as table_name, COUNT(*) as remaining_records FROM public.room_availability
UNION ALL
SELECT 'room_type_counts' as table_name, COUNT(*) as remaining_records FROM public.room_type_counts;

-- ============================================
-- 5. Success message
-- ============================================

-- If all counts are 0, the reset was successful
SELECT 'Room management data has been successfully reset. You can now test the room management functionality from scratch.' as status;
