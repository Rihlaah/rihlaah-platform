-- Part 1: Create the table and basic structure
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
