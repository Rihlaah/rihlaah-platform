-- Create pilgrim_relationships table to store relationships between pilgrims
CREATE TABLE IF NOT EXISTS public.pilgrim_relationships (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pilgrim_id UUID NOT NULL REFERENCES public.pilgrims(id) ON DELETE CASCADE,
    related_pilgrim_id UUID NOT NULL REFERENCES public.pilgrims(id) ON DELETE CASCADE,
    trip_id UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
    relationship_type TEXT NOT NULL DEFAULT 'mede-boeker',
    booking_number VARCHAR(50),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Ensure unique relationship per trip
    UNIQUE(pilgrim_id, related_pilgrim_id, trip_id)
);

-- Add comments for documentation
COMMENT ON TABLE public.pilgrim_relationships IS 'Table to store relationships between pilgrims on trips';
COMMENT ON COLUMN public.pilgrim_relationships.pilgrim_id IS 'The main pilgrim for whom this relationship is defined';
COMMENT ON COLUMN public.pilgrim_relationships.related_pilgrim_id IS 'The related pilgrim';
COMMENT ON COLUMN public.pilgrim_relationships.trip_id IS 'The trip where this relationship exists';
COMMENT ON COLUMN public.pilgrim_relationships.relationship_type IS 'Type of relationship (e.g., mede-boeker, partner, familie, etc.)';
COMMENT ON COLUMN public.pilgrim_relationships.booking_number IS 'The booking number that links these pilgrims';

-- Enable Row Level Security (RLS)
ALTER TABLE public.pilgrim_relationships ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
-- Organisators can view relationships for pilgrims in their organisation
CREATE POLICY "Organisators can view relationships for their pilgrims" ON public.pilgrim_relationships
    FOR SELECT USING (
        pilgrim_id IN (
            SELECT id FROM public.pilgrims 
            WHERE organisatie_id IN (
                SELECT organisatie_id FROM public.users 
                WHERE auth_user_id = auth.uid() 
                AND role = 'organisator'
            )
        )
    );

-- Organisators can insert relationships for pilgrims in their organisation
CREATE POLICY "Organisators can insert relationships for their pilgrims" ON public.pilgrim_relationships
    FOR INSERT WITH CHECK (
        pilgrim_id IN (
            SELECT id FROM public.pilgrims 
            WHERE organisatie_id IN (
                SELECT organisatie_id FROM public.users 
                WHERE auth_user_id = auth.uid() 
                AND role = 'organisator'
            )
        )
    );

-- Organisators can update relationships for pilgrims in their organisation
CREATE POLICY "Organisators can update relationships for their pilgrims" ON public.pilgrim_relationships
    FOR UPDATE USING (
        pilgrim_id IN (
            SELECT id FROM public.pilgrims 
            WHERE organisatie_id IN (
                SELECT organisatie_id FROM public.users 
                WHERE auth_user_id = auth.uid() 
                AND role = 'organisator'
            )
        )
    );

-- Organisators can delete relationships for pilgrims in their organisation
CREATE POLICY "Organisators can delete relationships for their pilgrims" ON public.pilgrim_relationships
    FOR DELETE USING (
        pilgrim_id IN (
            SELECT id FROM public.pilgrims 
            WHERE organisatie_id IN (
                SELECT organisatie_id FROM public.users 
                WHERE auth_user_id = auth.uid() 
                AND role = 'organisator'
            )
        )
    );

-- Admin users can view all relationships
CREATE POLICY "Admin users can view all relationships" ON public.pilgrim_relationships
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE auth_user_id = auth.uid() 
            AND role = 'admin'
        )
    );

-- Admin users can insert relationships for any pilgrim
CREATE POLICY "Admin users can insert relationships for any pilgrim" ON public.pilgrim_relationships
    FOR INSERT WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE auth_user_id = auth.uid() 
            AND role = 'admin'
        )
    );

-- Admin users can update relationships for any pilgrim
CREATE POLICY "Admin users can update relationships for any pilgrim" ON public.pilgrim_relationships
    FOR UPDATE USING (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE auth_user_id = auth.uid() 
            AND role = 'admin'
        )
    );

-- Admin users can delete relationships for any pilgrim
CREATE POLICY "Admin users can delete relationships for any pilgrim" ON public.pilgrim_relationships
    FOR DELETE USING (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE auth_user_id = auth.uid() 
            AND role = 'admin'
        )
    );

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_pilgrim_relationships_pilgrim_id ON public.pilgrim_relationships(pilgrim_id);
CREATE INDEX IF NOT EXISTS idx_pilgrim_relationships_related_pilgrim_id ON public.pilgrim_relationships(related_pilgrim_id);
CREATE INDEX IF NOT EXISTS idx_pilgrim_relationships_trip_id ON public.pilgrim_relationships(trip_id);
CREATE INDEX IF NOT EXISTS idx_pilgrim_relationships_booking_number ON public.pilgrim_relationships(booking_number);

-- Create trigger for updated_at
CREATE TRIGGER update_pilgrim_relationships_updated_at
    BEFORE UPDATE ON public.pilgrim_relationships
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();
