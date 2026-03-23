-- Cleanup organisators table - remove all stale data
-- This script removes all organisators from the organisators table
-- since we now only use the users table for organisator data

-- First, let's see what's in the organisators table
SELECT 
    o.id,
    o.voornaam,
    o.achternaam,
    o.email,
    o.status,
    o.created_at,
    -- Check if this organisator exists in users table
    CASE 
        WHEN u.id IS NOT NULL THEN 'EXISTS in users table'
        ELSE 'NOT in users table'
    END as users_table_status
FROM public.organisators o
LEFT JOIN public.users u ON u.email = o.email AND u.role = 'organisator'
ORDER BY o.created_at DESC;

-- Delete all organisators from organisators table
-- (This is safe because we now only use the users table)
DELETE FROM public.organisators;

-- Verify the table is empty
SELECT COUNT(*) as remaining_organisators FROM public.organisators;

-- Show organisators in users table for comparison
SELECT 
    u.id,
    u.voornaam,
    u.achternaam,
    u.email,
    u.status,
    u.role,
    u.created_at
FROM public.users u
WHERE u.role = 'organisator'
ORDER BY u.created_at DESC;
