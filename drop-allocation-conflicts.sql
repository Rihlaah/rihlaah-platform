-- Drop allocation_conflicts table and related objects
-- This removes the booking group conflict functionality completely

-- Drop the table if it exists
DROP TABLE IF EXISTS allocation_conflicts CASCADE;

-- Note: This will remove all conflict data permanently
-- The booking group functionality has been reverted to the original simple version
