-- Add auth_user_id column to guides table
-- This links guides to their authentication accounts

-- Add the auth_user_id column to guides table
ALTER TABLE public.guides 
ADD COLUMN IF NOT EXISTS auth_user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;

-- Create index for better performance
CREATE INDEX IF NOT EXISTS idx_guides_auth_user_id ON public.guides(auth_user_id);

-- Update RLS policies to include auth_user_id
-- Policy for guides to view their own data
DROP POLICY IF EXISTS "Guides can view their own data" ON public.guides;
CREATE POLICY "Guides can view their own data" ON public.guides
    FOR SELECT USING (
        auth_user_id = auth.uid()
    );

-- Policy for guides to update their own data
DROP POLICY IF EXISTS "Guides can update their own data" ON public.guides;
CREATE POLICY "Guides can update their own data" ON public.guides
    FOR UPDATE USING (
        auth_user_id = auth.uid()
    );

-- Add comment to document the change
COMMENT ON COLUMN public.guides.auth_user_id IS 'Links guide to their authentication account in auth.users table';
