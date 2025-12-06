-- Force recreate the function to clear any caching issues
-- This explicitly drops with CASCADE and recreates

-- Drop with CASCADE to remove any dependencies
DROP FUNCTION IF EXISTS public.rpc_create_booking_with_pilgrims(
    UUID, UUID, TEXT, JSONB, JSONB, INTEGER, TEXT, JSONB, JSONB
) CASCADE;

-- Now recreate with the fix
-- (The fix_created_at_simple.sql content should be pasted here)
