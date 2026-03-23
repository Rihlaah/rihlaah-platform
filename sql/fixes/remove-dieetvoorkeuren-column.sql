-- Remove dieetvoorkeuren column from guides table
-- This script removes the dieetvoorkeuren column that is no longer used in the application

-- Drop the dieetvoorkeuren column from guides table
ALTER TABLE guides DROP COLUMN IF EXISTS dieetvoorkeuren;

-- Add comment to document the change
COMMENT ON TABLE guides IS 'Guides table - dieetvoorkeuren column removed as it was not essential for guide management';
