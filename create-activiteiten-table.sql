-- Create activiteiten table for trip schedules
CREATE TABLE IF NOT EXISTS public.activiteiten (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reis_id UUID REFERENCES public.trips(id) ON DELETE CASCADE NOT NULL,
    datum DATE NOT NULL,
    tijd TIME NOT NULL,
    naam TEXT NOT NULL,
    omschrijving TEXT NOT NULL,
    opmerkingen TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

-- Add comments for documentation
COMMENT ON TABLE public.activiteiten IS 'Table to store trip schedule activities for each day of a trip.';
COMMENT ON COLUMN public.activiteiten.reis_id IS 'Foreign key to the trips table, linking an activity to a specific trip.';
COMMENT ON COLUMN public.activiteiten.datum IS 'Date when the activity takes place.';
COMMENT ON COLUMN public.activiteiten.tijd IS 'Time when the activity takes place.';
COMMENT ON COLUMN public.activiteiten.naam IS 'Name/title of the activity.';
COMMENT ON COLUMN public.activiteiten.omschrijving IS 'Detailed description of the activity.';
COMMENT ON COLUMN public.activiteiten.opmerkingen IS 'Optional remarks or notes about the activity.';

-- Enable Row Level Security (RLS)
ALTER TABLE public.activiteiten ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
-- Organisators can view activities for trips belonging to their organisation
CREATE POLICY "Organisators can view activities for their trips" ON public.activiteiten
    FOR SELECT USING (
        reis_id IN (
            SELECT id FROM public.trips 
            WHERE organisatie_id IN (
                SELECT id FROM public.organisaties 
                WHERE id IN (
                    SELECT organisatie_id FROM public.organisators 
                    WHERE auth_user_id = auth.uid()
                )
            )
        )
    );

-- Organisators can insert activities for trips belonging to their organisation
CREATE POLICY "Organisators can insert activities for their trips" ON public.activiteiten
    FOR INSERT WITH CHECK (
        reis_id IN (
            SELECT id FROM public.trips 
            WHERE organisatie_id IN (
                SELECT id FROM public.organisaties 
                WHERE id IN (
                    SELECT organisatie_id FROM public.organisators 
                    WHERE auth_user_id = auth.uid()
                )
            )
        )
    );

-- Organisators can update activities for trips belonging to their organisation
CREATE POLICY "Organisators can update activities for their trips" ON public.activiteiten
    FOR UPDATE USING (
        reis_id IN (
            SELECT id FROM public.trips 
            WHERE organisatie_id IN (
                SELECT id FROM public.organisaties 
                WHERE id IN (
                    SELECT organisatie_id FROM public.organisators 
                    WHERE auth_user_id = auth.uid()
                )
            )
        )
    );

-- Organisators can delete activities for trips belonging to their organisation
CREATE POLICY "Organisators can delete activities for their trips" ON public.activiteiten
    FOR DELETE USING (
        reis_id IN (
            SELECT id FROM public.trips 
            WHERE organisatie_id IN (
                SELECT id FROM public.organisaties 
                WHERE id IN (
                    SELECT organisatie_id FROM public.organisators 
                    WHERE auth_user_id = auth.uid()
                )
            )
        )
    );

-- Admin users can view all activities
CREATE POLICY "Admin users can view all activities" ON public.activiteiten
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.organisators 
            WHERE auth_user_id = auth.uid() 
            AND rol = 'admin'
        )
    );

-- Admin users can insert activities for any trip
CREATE POLICY "Admin users can insert activities for any trip" ON public.activiteiten
    FOR INSERT WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.organisators 
            WHERE auth_user_id = auth.uid() 
            AND rol = 'admin'
        )
    );

-- Admin users can update activities for any trip
CREATE POLICY "Admin users can update activities for any trip" ON public.activiteiten
    FOR UPDATE USING (
        EXISTS (
            SELECT 1 FROM public.organisators 
            WHERE auth_user_id = auth.uid() 
            AND rol = 'admin'
        )
    );

-- Admin users can delete activities for any trip
CREATE POLICY "Admin users can delete activities for any trip" ON public.activiteiten
    FOR DELETE USING (
        EXISTS (
            SELECT 1 FROM public.organisators 
            WHERE auth_user_id = auth.uid() 
            AND rol = 'admin'
        )
    );

-- Create index for better performance
CREATE INDEX IF NOT EXISTS idx_activiteiten_reis_id ON public.activiteiten(reis_id);
CREATE INDEX IF NOT EXISTS idx_activiteiten_datum ON public.activiteiten(datum);
CREATE INDEX IF NOT EXISTS idx_activiteiten_datum_tijd ON public.activiteiten(datum, tijd);
