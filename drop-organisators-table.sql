-- Drop organisators table completely
-- This table is no longer needed since we only use the users table for organisator data

-- First, let's verify the table is empty
SELECT COUNT(*) as remaining_organisators FROM public.organisators;

-- Drop the organisators table completely
DROP TABLE IF EXISTS public.organisators CASCADE;

-- Verify the table is gone
SELECT 
    table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name = 'organisators';

-- Show remaining tables for reference
SELECT 
    table_name,
    table_type
FROM information_schema.tables 
WHERE table_schema = 'public' 
ORDER BY table_name;
