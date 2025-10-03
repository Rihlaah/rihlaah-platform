-- Add mobiel column to users table
-- This is needed since we now store organisator data in the users table
-- but the users table is missing the mobiel field

-- Add mobiel column to users table
ALTER TABLE public.users 
ADD COLUMN IF NOT EXISTS mobiel TEXT;

-- Add index for mobiel column for better performance
CREATE INDEX IF NOT EXISTS idx_users_mobiel ON public.users(mobiel);

-- Verify the column was added
SELECT 
    column_name,
    data_type,
    is_nullable
FROM information_schema.columns 
WHERE table_schema = 'public' 
AND table_name = 'users' 
AND column_name = 'mobiel';

-- Show current users table structure
SELECT 
    column_name,
    data_type,
    is_nullable,
    column_default
FROM information_schema.columns 
WHERE table_schema = 'public' 
AND table_name = 'users' 
ORDER BY ordinal_position;
