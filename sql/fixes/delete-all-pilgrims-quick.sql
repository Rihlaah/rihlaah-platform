-- ============================================
-- Quick Delete All Pilgrims Script
-- ============================================
-- This script removes ALL pilgrims from the system for testing purposes
-- Use with caution - this will delete ALL pilgrim data!

-- IMPORTANT: Change this to TRUE to execute the deletion
-- Set to FALSE to just preview what would be deleted
DO $$
DECLARE
    should_delete BOOLEAN := FALSE; -- CHANGE TO TRUE TO EXECUTE
    deleted_count INTEGER := 0;
BEGIN
    IF should_delete THEN
        RAISE NOTICE 'Starting deletion of all pilgrims...';
        
        -- 1. Delete from group_pilgrims (junction table)
        DELETE FROM public.group_pilgrims;
        GET DIAGNOSTICS deleted_count = ROW_COUNT;
        RAISE NOTICE 'Deleted % records from group_pilgrims', deleted_count;
        
        -- 2. Delete from trip_pilgrims (junction table)
        DELETE FROM public.trip_pilgrims;
        GET DIAGNOSTICS deleted_count = ROW_COUNT;
        RAISE NOTICE 'Deleted % records from trip_pilgrims', deleted_count;
        
        -- 3. Delete from pilgrims table
        DELETE FROM public.pilgrims;
        GET DIAGNOSTICS deleted_count = ROW_COUNT;
        RAISE NOTICE 'Deleted % records from pilgrims', deleted_count;
        
        -- 4. Delete from users table (pilgrims only)
        DELETE FROM public.users WHERE role = 'pilgrim';
        GET DIAGNOSTICS deleted_count = ROW_COUNT;
        RAISE NOTICE 'Deleted % records from users (pilgrims)', deleted_count;
        
        -- 5. Delete from auth.users (pilgrims only)
        -- Note: This requires admin privileges and might need to be done via Supabase Dashboard
        -- or through the application's admin functions
        
        RAISE NOTICE 'Pilgrim deletion completed!';
        RAISE NOTICE 'Note: You may need to manually delete from auth.users via Supabase Dashboard';
        
    ELSE
        RAISE NOTICE 'PREVIEW MODE - No deletions performed';
        RAISE NOTICE 'To execute deletions, change should_delete to TRUE';
        
        -- Show what would be deleted
        RAISE NOTICE 'Would delete:';
        RAISE NOTICE '- % records from group_pilgrims', (SELECT COUNT(*) FROM public.group_pilgrims);
        RAISE NOTICE '- % records from trip_pilgrims', (SELECT COUNT(*) FROM public.trip_pilgrims);
        RAISE NOTICE '- % records from pilgrims', (SELECT COUNT(*) FROM public.pilgrims);
        RAISE NOTICE '- % records from users (pilgrims)', (SELECT COUNT(*) FROM public.users WHERE role = 'pilgrim');
        
    END IF;
END $$;

-- Alternative: If you want to delete auth.users as well, use this separate query
-- (Run this AFTER the main script if needed)
-- WARNING: This requires admin privileges and should be done carefully

/*
-- Delete from auth.users (pilgrims only)
-- This might need to be done via Supabase Dashboard or admin API
DELETE FROM auth.users 
WHERE id IN (
    SELECT auth_user_id 
    FROM public.users 
    WHERE role = 'pilgrim'
);
*/
