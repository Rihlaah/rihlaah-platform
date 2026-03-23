-- Create pilgrim_notes table to store customer contact notes
CREATE TABLE IF NOT EXISTS public.pilgrim_notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pilgrim_id UUID NOT NULL REFERENCES public.pilgrims(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    note_text TEXT NOT NULL,
    contact_method TEXT NOT NULL CHECK (contact_method IN ('Telefoon', 'E-mail', 'Whatsapp', 'In persoon')),
    contact_reason TEXT,
    attachment_url TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add comments for documentation
COMMENT ON TABLE public.pilgrim_notes IS 'Table to store customer contact notes for pilgrims';
COMMENT ON COLUMN public.pilgrim_notes.pilgrim_id IS 'The pilgrim this note relates to';
COMMENT ON COLUMN public.pilgrim_notes.user_id IS 'The user who created this note';
COMMENT ON COLUMN public.pilgrim_notes.note_text IS 'The content of the note';
COMMENT ON COLUMN public.pilgrim_notes.contact_method IS 'Method used for contact (Telefoon, E-mail, Whatsapp, In persoon)';
COMMENT ON COLUMN public.pilgrim_notes.contact_reason IS 'Reason for the contact';
COMMENT ON COLUMN public.pilgrim_notes.attachment_url IS 'URL of uploaded attachment file';

-- Enable Row Level Security (RLS)
ALTER TABLE public.pilgrim_notes ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
-- Organisators can view notes for pilgrims in their organisation
CREATE POLICY "Organisators can view notes for their pilgrims" ON public.pilgrim_notes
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

-- Organisators can insert notes for pilgrims in their organisation
CREATE POLICY "Organisators can insert notes for their pilgrims" ON public.pilgrim_notes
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

-- Organisators can update notes for pilgrims in their organisation
CREATE POLICY "Organisators can update notes for their pilgrims" ON public.pilgrim_notes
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

-- Organisators can delete notes for pilgrims in their organisation
CREATE POLICY "Organisators can delete notes for their pilgrims" ON public.pilgrim_notes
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

-- Admin users can view all notes
CREATE POLICY "Admin users can view all notes" ON public.pilgrim_notes
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE auth_user_id = auth.uid() 
            AND role = 'admin'
        )
    );

-- Admin users can insert notes for any pilgrim
CREATE POLICY "Admin users can insert notes for any pilgrim" ON public.pilgrim_notes
    FOR INSERT WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE auth_user_id = auth.uid() 
            AND role = 'admin'
        )
    );

-- Admin users can update notes for any pilgrim
CREATE POLICY "Admin users can update notes for any pilgrim" ON public.pilgrim_notes
    FOR UPDATE USING (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE auth_user_id = auth.uid() 
            AND role = 'admin'
        )
    );

-- Admin users can delete notes for any pilgrim
CREATE POLICY "Admin users can delete notes for any pilgrim" ON public.pilgrim_notes
    FOR DELETE USING (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE auth_user_id = auth.uid() 
            AND role = 'admin'
        )
    );

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_pilgrim_notes_pilgrim_id ON public.pilgrim_notes(pilgrim_id);
CREATE INDEX IF NOT EXISTS idx_pilgrim_notes_user_id ON public.pilgrim_notes(user_id);
CREATE INDEX IF NOT EXISTS idx_pilgrim_notes_created_at ON public.pilgrim_notes(created_at);

-- Create trigger for updated_at
CREATE TRIGGER update_pilgrim_notes_updated_at
    BEFORE UPDATE ON public.pilgrim_notes
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();
