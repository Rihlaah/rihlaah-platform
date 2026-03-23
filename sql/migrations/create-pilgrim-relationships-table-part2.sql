-- Part 2: Enable RLS and create policies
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
