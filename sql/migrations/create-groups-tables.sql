-- ============================================
-- Create Groups Tables
-- ============================================
-- This script creates the necessary tables for group management
-- in the Rihlaah application.

-- ============================================
-- 1. Create groups table
-- ============================================

CREATE TABLE IF NOT EXISTS public.groups (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    trip_id UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
    group_name VARCHAR(50) NOT NULL,
    guide_id UUID REFERENCES public.guides(id) ON DELETE SET NULL,
    max_pilgrims INTEGER DEFAULT 15 NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Ensure unique group names per trip
    UNIQUE(trip_id, group_name)
);

-- ============================================
-- 2. Create group_pilgrims junction table
-- ============================================

CREATE TABLE IF NOT EXISTS public.group_pilgrims (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    pilgrim_id UUID NOT NULL REFERENCES public.pilgrims(id) ON DELETE CASCADE,
    assigned_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Ensure a pilgrim can only be in one group per trip
    UNIQUE(pilgrim_id)
);

-- ============================================
-- 3. Add indexes for performance
-- ============================================

CREATE INDEX IF NOT EXISTS idx_groups_trip_id ON public.groups(trip_id);
CREATE INDEX IF NOT EXISTS idx_groups_guide_id ON public.groups(guide_id);
CREATE INDEX IF NOT EXISTS idx_group_pilgrims_group_id ON public.group_pilgrims(group_id);
CREATE INDEX IF NOT EXISTS idx_group_pilgrims_pilgrim_id ON public.group_pilgrims(pilgrim_id);

-- ============================================
-- 4. Add RLS policies
-- ============================================

-- Enable RLS
ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_pilgrims ENABLE ROW LEVEL SECURITY;

-- Groups policies
CREATE POLICY "Organisators can view groups for their trips" ON public.groups
    FOR SELECT USING (
        trip_id IN (
            SELECT id FROM public.trips 
            WHERE organisatie_id IN (
                SELECT organisatie_id FROM public.users 
                WHERE auth_user_id = auth.uid() AND role = 'organisator'
            )
        )
    );

CREATE POLICY "Organisators can create groups for their trips" ON public.groups
    FOR INSERT WITH CHECK (
        trip_id IN (
            SELECT id FROM public.trips 
            WHERE organisatie_id IN (
                SELECT organisatie_id FROM public.users 
                WHERE auth_user_id = auth.uid() AND role = 'organisator'
            )
        )
    );

CREATE POLICY "Organisators can update groups for their trips" ON public.groups
    FOR UPDATE USING (
        trip_id IN (
            SELECT id FROM public.trips 
            WHERE organisatie_id IN (
                SELECT organisatie_id FROM public.users 
                WHERE auth_user_id = auth.uid() AND role = 'organisator'
            )
        )
    );

CREATE POLICY "Organisators can delete groups for their trips" ON public.groups
    FOR DELETE USING (
        trip_id IN (
            SELECT id FROM public.trips 
            WHERE organisatie_id IN (
                SELECT organisatie_id FROM public.users 
                WHERE auth_user_id = auth.uid() AND role = 'organisator'
            )
        )
    );

-- Group pilgrims policies
CREATE POLICY "Organisators can view group pilgrims for their trips" ON public.group_pilgrims
    FOR SELECT USING (
        group_id IN (
            SELECT id FROM public.groups 
            WHERE trip_id IN (
                SELECT id FROM public.trips 
                WHERE organisatie_id IN (
                    SELECT organisatie_id FROM public.users 
                    WHERE auth_user_id = auth.uid() AND role = 'organisator'
                )
            )
        )
    );

CREATE POLICY "Organisators can create group pilgrim assignments" ON public.group_pilgrims
    FOR INSERT WITH CHECK (
        group_id IN (
            SELECT id FROM public.groups 
            WHERE trip_id IN (
                SELECT id FROM public.trips 
                WHERE organisatie_id IN (
                    SELECT organisatie_id FROM public.users 
                    WHERE auth_user_id = auth.uid() AND role = 'organisator'
                )
            )
        )
    );

CREATE POLICY "Organisators can update group pilgrim assignments" ON public.group_pilgrims
    FOR UPDATE USING (
        group_id IN (
            SELECT id FROM public.groups 
            WHERE trip_id IN (
                SELECT id FROM public.trips 
                WHERE organisatie_id IN (
                    SELECT organisatie_id FROM public.users 
                    WHERE auth_user_id = auth.uid() AND role = 'organisator'
                )
            )
        )
    );

CREATE POLICY "Organisators can delete group pilgrim assignments" ON public.group_pilgrims
    FOR DELETE USING (
        group_id IN (
            SELECT id FROM public.groups 
            WHERE trip_id IN (
                SELECT id FROM public.trips 
                WHERE organisatie_id IN (
                    SELECT organisatie_id FROM public.users 
                    WHERE auth_user_id = auth.uid() AND role = 'organisator'
                )
            )
        )
    );

-- ============================================
-- 5. Add admin policies
-- ============================================

-- Admin can do everything
CREATE POLICY "Admins can manage all groups" ON public.groups
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE auth_user_id = auth.uid() 
            AND role = 'admin'
        )
    );

CREATE POLICY "Admins can manage all group pilgrims" ON public.group_pilgrims
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE auth_user_id = auth.uid() 
            AND role = 'admin'
        )
    );

-- ============================================
-- 6. Create updated_at trigger
-- ============================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_groups_updated_at 
    BEFORE UPDATE ON public.groups 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================
-- 7. Verification queries
-- ============================================

-- Check if tables were created
SELECT 'Groups table created' as status, COUNT(*) as count FROM information_schema.tables WHERE table_name = 'groups';
SELECT 'Group pilgrims table created' as status, COUNT(*) as count FROM information_schema.tables WHERE table_name = 'group_pilgrims';

-- Check RLS policies
SELECT 'Groups RLS policies' as status, COUNT(*) as count FROM pg_policies WHERE tablename = 'groups';
SELECT 'Group pilgrims RLS policies' as status, COUNT(*) as count FROM pg_policies WHERE tablename = 'group_pilgrims';
