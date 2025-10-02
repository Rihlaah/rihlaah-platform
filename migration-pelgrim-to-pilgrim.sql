-- Migration script: Change 'pelgrim' to 'pilgrim' in database
-- Run this script in Supabase SQL Editor to update existing data

-- Step 1: Add missing columns to users table if they don't exist
ALTER TABLE public.users 
ADD COLUMN IF NOT EXISTS voornaam TEXT,
ADD COLUMN IF NOT EXISTS achternaam TEXT,
ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'actief',
ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS last_activity TIMESTAMP WITH TIME ZONE;

-- Step 2: Add status constraint if it doesn't exist
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'users_status_check'
    ) THEN
        ALTER TABLE public.users 
        ADD CONSTRAINT users_status_check 
        CHECK (status IN ('actief', 'inactief', 'pending'));
    END IF;
END $$;

-- Step 3: Update existing users with role 'pelgrim' to 'pilgrim'
UPDATE public.users 
SET role = 'pilgrim' 
WHERE role = 'pelgrim';

-- Step 4: Drop the old constraint
ALTER TABLE public.users 
DROP CONSTRAINT IF EXISTS users_role_check;

-- Step 5: Add the new constraint with 'pilgrim' instead of 'pelgrim'
ALTER TABLE public.users 
ADD CONSTRAINT users_role_check 
CHECK (role IN ('admin', 'organisator', 'guide', 'pilgrim'));

-- Step 6: Verify the changes
SELECT role, COUNT(*) as count 
FROM public.users 
GROUP BY role 
ORDER BY role;

-- This should show 'pilgrim' instead of 'pelgrim' in the results
