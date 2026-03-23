-- Create table for storing unassigned pilgrim reasons
CREATE TABLE IF NOT EXISTS public.unassigned_pilgrim_reasons (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    pilgrim_id UUID NOT NULL REFERENCES public.pilgrims(id) ON DELETE CASCADE,
    accommodation_id UUID NOT NULL REFERENCES public.trip_accommodations(id) ON DELETE CASCADE,
    reason TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_by UUID REFERENCES public.users(id),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add indexes for better performance
CREATE INDEX IF NOT EXISTS idx_unassigned_pilgrim_reasons_pilgrim_id ON public.unassigned_pilgrim_reasons(pilgrim_id);
CREATE INDEX IF NOT EXISTS idx_unassigned_pilgrim_reasons_accommodation_id ON public.unassigned_pilgrim_reasons(accommodation_id);
CREATE INDEX IF NOT EXISTS idx_unassigned_pilgrim_reasons_created_at ON public.unassigned_pilgrim_reasons(created_at);

-- Add RLS policies
ALTER TABLE public.unassigned_pilgrim_reasons ENABLE ROW LEVEL SECURITY;

-- Policy for organizers to read/write their own data
CREATE POLICY "Organizers can manage unassigned pilgrim reasons for their accommodations" ON public.unassigned_pilgrim_reasons
    FOR ALL USING (
        accommodation_id IN (
            SELECT ta.id FROM public.trip_accommodations ta
            JOIN public.trips t ON ta.trip_id = t.id
            JOIN public.users u ON t.organisatie_id = u.organisatie_id
            WHERE u.id = auth.uid() AND u.role = 'organisator'
        )
    );

-- Admin policy
CREATE POLICY "Admins can manage all unassigned pilgrim reasons" ON public.unassigned_pilgrim_reasons
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.users u
            WHERE u.id = auth.uid() AND u.role = 'admin'
        )
    );

-- Grant permissions
GRANT ALL ON public.unassigned_pilgrim_reasons TO authenticated;
GRANT ALL ON public.unassigned_pilgrim_reasons TO service_role;
