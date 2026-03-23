-- Fix abonnementsplan constraint in organisaties table
-- This script removes the old CHECK constraint and allows UUID values or NULL

-- First, let's see what the current constraint looks like
-- SELECT conname, consrc FROM pg_constraint WHERE conrelid = 'public.organisaties'::regclass AND conname LIKE '%abonnementsplan%';

-- Drop the existing CHECK constraint
ALTER TABLE public.organisaties DROP CONSTRAINT IF EXISTS organisaties_abonnementsplan_check;

-- Update the column to allow UUID values or NULL
-- Since we're now using the organization_subscriptions table, we can either:
-- 1. Remove the column entirely, or
-- 2. Keep it but allow UUID values

-- Option 1: Remove the column entirely (recommended)
-- ALTER TABLE public.organisaties DROP COLUMN IF EXISTS abonnementsplan;

-- Option 2: Keep the column but allow UUID values
-- First, let's check if there are any existing values that need to be preserved
-- SELECT DISTINCT abonnementsplan FROM public.organisaties;

-- For now, let's keep the column but remove the constraint
-- This allows us to store UUID values or NULL
ALTER TABLE public.organisaties ALTER COLUMN abonnementsplan DROP NOT NULL;

-- Add a comment to clarify the new purpose
COMMENT ON COLUMN public.organisaties.abonnementsplan IS 'Legacy field - use organization_subscriptions table instead';

-- Verify the changes
SELECT column_name, data_type, is_nullable, column_default 
FROM information_schema.columns 
WHERE table_name = 'organisaties' AND column_name = 'abonnementsplan';
