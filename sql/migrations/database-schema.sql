-- Rihlaah Database Schema
-- Run this SQL in your Supabase SQL editor

-- Enable Row Level Security
ALTER TABLE IF EXISTS public.organisaties ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.organisators ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.users ENABLE ROW LEVEL SECURITY;

-- Create organisaties table
CREATE TABLE IF NOT EXISTS public.organisaties (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    bedrijfsnaam TEXT NOT NULL,
    adres TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    postcode TEXT NOT NULL,
    telefoon TEXT,
    plaats TEXT NOT NULL,
    mobiel TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('actief', 'inactief', 'pending')),
    
    -- Contactpersoon
    contact_voornaam TEXT NOT NULL,
    contact_achternaam TEXT NOT NULL,
    contact_mobiel TEXT,
    contact_email TEXT,
    
    -- Facturatiegegevens
    iban TEXT,
    btw_nummer TEXT,
    facturatie_email TEXT,
    kvk_nummer TEXT,
    
    -- Abonnementsplan
    abonnementsplan TEXT NOT NULL DEFAULT 'basic' CHECK (abonnementsplan IN ('basic', 'premium', 'enterprise')),
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create organisators table
CREATE TABLE IF NOT EXISTS public.organisators (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    organisatie_id UUID NOT NULL REFERENCES public.organisaties(id) ON DELETE CASCADE,
    voornaam TEXT NOT NULL,
    achternaam TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    mobiel TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('actief', 'inactief', 'pending')),
    
    -- Link to auth.users (optional, for when organisator gets login access)
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create users table (for role management)
CREATE TABLE IF NOT EXISTS public.users (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    auth_user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL UNIQUE,
    voornaam TEXT,
    achternaam TEXT,
    role TEXT NOT NULL CHECK (role IN ('admin', 'organisator', 'guide', 'pilgrim')),
    organisatie_id UUID REFERENCES public.organisaties(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'actief' CHECK (status IN ('actief', 'inactief', 'pending')),
    created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    last_activity TIMESTAMP WITH TIME ZONE,
    last_login TIMESTAMP WITH TIME ZONE,
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_organisaties_email ON public.organisaties(email);
CREATE INDEX IF NOT EXISTS idx_organisaties_status ON public.organisaties(status);
CREATE INDEX IF NOT EXISTS idx_organisators_organisatie_id ON public.organisators(organisatie_id);
CREATE INDEX IF NOT EXISTS idx_organisators_email ON public.organisators(email);
CREATE INDEX IF NOT EXISTS idx_users_auth_user_id ON public.users(auth_user_id);
CREATE INDEX IF NOT EXISTS idx_users_organisatie_id ON public.users(organisatie_id);
CREATE INDEX IF NOT EXISTS idx_users_email ON public.users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON public.users(role);
CREATE INDEX IF NOT EXISTS idx_users_status ON public.users(status);
CREATE INDEX IF NOT EXISTS idx_users_created_by ON public.users(created_by);
CREATE INDEX IF NOT EXISTS idx_users_last_login ON public.users(last_login);

-- Create updated_at trigger function
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Create triggers for updated_at (drop first if they exist)
DROP TRIGGER IF EXISTS update_organisaties_updated_at ON public.organisaties;
DROP TRIGGER IF EXISTS update_organisators_updated_at ON public.organisators;
DROP TRIGGER IF EXISTS update_users_updated_at ON public.users;

CREATE TRIGGER update_organisaties_updated_at 
    BEFORE UPDATE ON public.organisaties 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_organisators_updated_at 
    BEFORE UPDATE ON public.organisators 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_users_updated_at 
    BEFORE UPDATE ON public.users 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Row Level Security Policies

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Admins can view all organisaties" ON public.organisaties;
DROP POLICY IF EXISTS "Admins can insert organisaties" ON public.organisaties;
DROP POLICY IF EXISTS "Admins can update organisaties" ON public.organisaties;
DROP POLICY IF EXISTS "Admins can delete organisaties" ON public.organisaties;
DROP POLICY IF EXISTS "Admins can view all organisators" ON public.organisators;
DROP POLICY IF EXISTS "Admins can insert organisators" ON public.organisators;
DROP POLICY IF EXISTS "Admins can update organisators" ON public.organisators;
DROP POLICY IF EXISTS "Admins can delete organisators" ON public.organisators;
DROP POLICY IF EXISTS "Admins can view all users" ON public.users;
DROP POLICY IF EXISTS "Users can view their own record" ON public.users;
DROP POLICY IF EXISTS "Admins can insert users" ON public.users;
DROP POLICY IF EXISTS "Admins can update users" ON public.users;
DROP POLICY IF EXISTS "Admins can delete users" ON public.users;

-- Organisaties policies
CREATE POLICY "Admins can view all organisaties" ON public.organisaties
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE auth_user_id = auth.uid() 
            AND role = 'admin'
        )
    );

CREATE POLICY "Admins can insert organisaties" ON public.organisaties
    FOR INSERT WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE auth_user_id = auth.uid() 
            AND role = 'admin'
        )
    );

CREATE POLICY "Admins can update organisaties" ON public.organisaties
    FOR UPDATE USING (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE auth_user_id = auth.uid() 
            AND role = 'admin'
        )
    );

CREATE POLICY "Admins can delete organisaties" ON public.organisaties
    FOR DELETE USING (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE auth_user_id = auth.uid() 
            AND role = 'admin'
        )
    );

-- Organisators policies
CREATE POLICY "Admins can view all organisators" ON public.organisators
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE auth_user_id = auth.uid() 
            AND role = 'admin'
        )
    );

CREATE POLICY "Admins can insert organisators" ON public.organisators
    FOR INSERT WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE auth_user_id = auth.uid() 
            AND role = 'admin'
        )
    );

CREATE POLICY "Admins can update organisators" ON public.organisators
    FOR UPDATE USING (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE auth_user_id = auth.uid() 
            AND role = 'admin'
        )
    );

CREATE POLICY "Admins can delete organisators" ON public.organisators
    FOR DELETE USING (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE auth_user_id = auth.uid() 
            AND role = 'admin'
        )
    );

-- Users policies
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

-- Insert default admin user (you'll need to replace the auth_user_id with actual admin user ID)
-- This should be done after creating the admin user in Supabase Auth
-- INSERT INTO public.users (auth_user_id, email, role) 
-- VALUES ('YOUR_ADMIN_AUTH_USER_ID', 'admin@rihlaah.com', 'admin');
