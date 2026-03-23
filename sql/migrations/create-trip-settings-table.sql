-- ============================================
-- Create Trip Settings Table
-- ============================================
-- This script creates the trip_settings table for managing
-- default settings that apply to all trips.

-- ============================================
-- 1. Create trip_settings table
-- ============================================

CREATE TABLE IF NOT EXISTS public.trip_settings (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    organisatie_id UUID NOT NULL REFERENCES public.organisaties(id) ON DELETE CASCADE,
    
    -- Group settings
    max_groepsgrootte INTEGER DEFAULT 15 NOT NULL,
    
    -- Notification settings (for future use)
    pushbericht_reisschema_wijziging BOOLEAN DEFAULT true,
    
    -- Schedule settings (for future use)
    toon_reisschema_dagen_voor_vertrek INTEGER DEFAULT 7,
    
    -- Survey settings (for future use)
    stuur_survey_dagen_na_reis INTEGER DEFAULT 1,
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Ensure one settings record per organization
    UNIQUE(organisatie_id)
);

-- ============================================
-- 2. Add indexes for performance
-- ============================================

CREATE INDEX IF NOT EXISTS idx_trip_settings_organisatie_id ON public.trip_settings(organisatie_id);

-- ============================================
-- 3. Add RLS policies
-- ============================================

-- Enable RLS
ALTER TABLE public.trip_settings ENABLE ROW LEVEL SECURITY;

-- Organisator policies
CREATE POLICY "Organisators can view their trip settings" ON public.trip_settings
    FOR SELECT USING (
        organisatie_id IN (
            SELECT organisatie_id FROM public.users 
            WHERE auth_user_id = auth.uid() AND role = 'organisator'
        )
    );

CREATE POLICY "Organisators can create trip settings for their organization" ON public.trip_settings
    FOR INSERT WITH CHECK (
        organisatie_id IN (
            SELECT organisatie_id FROM public.users 
            WHERE auth_user_id = auth.uid() AND role = 'organisator'
        )
    );

CREATE POLICY "Organisators can update their trip settings" ON public.trip_settings
    FOR UPDATE USING (
        organisatie_id IN (
            SELECT organisatie_id FROM public.users 
            WHERE auth_user_id = auth.uid() AND role = 'organisator'
        )
    );

-- Admin policies
CREATE POLICY "Admins can manage all trip settings" ON public.trip_settings
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE auth_user_id = auth.uid() 
            AND role = 'admin'
        )
    );

-- ============================================
-- 4. Create updated_at trigger
-- ============================================

CREATE TRIGGER update_trip_settings_updated_at 
    BEFORE UPDATE ON public.trip_settings 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================
-- 5. Insert default settings for existing organizations
-- ============================================

INSERT INTO public.trip_settings (organisatie_id, max_groepsgrootte)
SELECT 
    id as organisatie_id,
    15 as max_groepsgrootte
FROM public.organisaties
WHERE id NOT IN (
    SELECT organisatie_id FROM public.trip_settings
)
ON CONFLICT (organisatie_id) DO NOTHING;

-- ============================================
-- 6. Verification queries
-- ============================================

-- Check if table was created
SELECT 'Trip settings table created' as status, COUNT(*) as count FROM information_schema.tables WHERE table_name = 'trip_settings';

-- Check RLS policies
SELECT 'Trip settings RLS policies' as status, COUNT(*) as count FROM pg_policies WHERE tablename = 'trip_settings';

-- Check default settings
SELECT 
    'Default settings created' as status,
    COUNT(*) as count
FROM public.trip_settings;
