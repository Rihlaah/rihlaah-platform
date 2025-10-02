-- Complete Database Fix Script
-- This script fixes ALL database issues in one go

-- Step 1: Add all missing columns to users table
ALTER TABLE public.users 
ADD COLUMN IF NOT EXISTS voornaam TEXT,
ADD COLUMN IF NOT EXISTS achternaam TEXT,
ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'actief',
ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS last_activity TIMESTAMP WITH TIME ZONE;

-- Step 2: Add all missing constraints
DO $$ 
BEGIN
    -- Add role constraint if missing
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'users_role_check'
    ) THEN
        ALTER TABLE public.users 
        ADD CONSTRAINT users_role_check 
        CHECK (role IN ('admin', 'organisator', 'guide', 'pilgrim'));
    END IF;
    
    -- Add status constraint if missing
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'users_status_check'
    ) THEN
        ALTER TABLE public.users 
        ADD CONSTRAINT users_status_check 
        CHECK (status IN ('actief', 'inactief', 'pending'));
    END IF;
    
    -- Add unique constraint on auth_user_id if missing
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'users_auth_user_id_key'
    ) THEN
        ALTER TABLE public.users 
        ADD CONSTRAINT users_auth_user_id_key UNIQUE (auth_user_id);
    END IF;
END $$;

-- Step 3: Add all missing indexes
CREATE INDEX IF NOT EXISTS idx_users_auth_user_id ON public.users(auth_user_id);
CREATE INDEX IF NOT EXISTS idx_users_organisatie_id ON public.users(organisatie_id);
CREATE INDEX IF NOT EXISTS idx_users_email ON public.users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON public.users(role);
CREATE INDEX IF NOT EXISTS idx_users_status ON public.users(status);
CREATE INDEX IF NOT EXISTS idx_users_created_by ON public.users(created_by);

-- Step 4: Create updated_at trigger function if it doesn't exist
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Step 5: Add updated_at trigger if missing
DROP TRIGGER IF EXISTS update_users_updated_at ON public.users;
CREATE TRIGGER update_users_updated_at 
    BEFORE UPDATE ON public.users 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Step 6: Add all missing RLS policies
DROP POLICY IF EXISTS "Admins can view all users" ON public.users;
DROP POLICY IF EXISTS "Users can view their own record" ON public.users;
DROP POLICY IF EXISTS "Admins can insert users" ON public.users;
DROP POLICY IF EXISTS "Admins can update users" ON public.users;
DROP POLICY IF EXISTS "Admins can delete users" ON public.users;

CREATE POLICY "Admins can view all users" ON public.users
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE auth_user_id = auth.uid() 
            AND role = 'admin'
        )
    );

CREATE POLICY "Users can view their own record" ON public.users
    FOR SELECT USING (auth_user_id = auth.uid());

CREATE POLICY "Admins can insert users" ON public.users
    FOR INSERT WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE auth_user_id = auth.uid() 
            AND role = 'admin'
        )
    );

CREATE POLICY "Admins can update users" ON public.users
    FOR UPDATE USING (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE auth_user_id = auth.uid() 
            AND role = 'admin'
        )
    );

CREATE POLICY "Admins can delete users" ON public.users
    FOR DELETE USING (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE auth_user_id = auth.uid() 
            AND role = 'admin'
        )
    );

-- Step 7: Enable RLS on users table if not already enabled
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

-- Step 8: Find your auth user ID
SELECT 
    id as auth_user_id,
    email,
    'Copy this ID for the next step' as instruction
FROM auth.users
WHERE email = 'anass-a@live.nl'  -- Replace with your actual email
LIMIT 1;

-- Step 9: Add your admin user (replace YOUR_AUTH_USER_ID with the ID from step 8)
INSERT INTO public.users (
    auth_user_id,
    email,
    voornaam,
    achternaam,
    role,
    status,
    created_at,
    updated_at
) VALUES (
    'YOUR_AUTH_USER_ID',  -- Replace with the ID from step 8
    'anass-a@live.nl',    -- Your email
    'Anass',              -- Your first name
    'Azzouz',             -- Your last name
    'admin',
    'actief',
    NOW(),
    NOW()
) ON CONFLICT (auth_user_id) DO UPDATE SET
    email = EXCLUDED.email,
    voornaam = EXCLUDED.voornaam,
    achternaam = EXCLUDED.achternaam,
    role = EXCLUDED.role,
    status = EXCLUDED.status,
    updated_at = NOW();

-- Step 10: Final verification
SELECT 'Database setup completed successfully!' as status;

-- Verify your admin user
SELECT 
    id,
    auth_user_id,
    email,
    voornaam,
    achternaam,
    role,
    status,
    created_at
FROM public.users
WHERE role = 'admin';

-- Test the auth check
SELECT 
    'Auth check result:' as test,
    u.*
FROM public.users u
WHERE u.auth_user_id = auth.uid();
