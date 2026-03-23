-- guides-schema.sql
-- Create guides table for begeleiders (guides) management

-- Create guides table
CREATE TABLE IF NOT EXISTS public.guides (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    organisatie_id UUID NOT NULL REFERENCES public.organisaties(id) ON DELETE CASCADE,
    voornaam VARCHAR(100) NOT NULL,
    achternaam VARCHAR(100) NOT NULL,
    email VARCHAR(255) NOT NULL,
    mobiel VARCHAR(20),
    status VARCHAR(20) DEFAULT 'actief' CHECK (status IN ('actief', 'inactief', 'pending')),
    groep_id UUID, -- Will reference travel groups when implemented
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_by UUID REFERENCES public.users(id)
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_guides_organisatie_id ON public.guides(organisatie_id);
CREATE INDEX IF NOT EXISTS idx_guides_email ON public.guides(email);
CREATE INDEX IF NOT EXISTS idx_guides_status ON public.guides(status);
CREATE INDEX IF NOT EXISTS idx_guides_groep_id ON public.guides(groep_id);

-- Enable Row Level Security
ALTER TABLE public.guides ENABLE ROW LEVEL SECURITY;

-- Create RLS policies for guides
-- Policy for organisators to view guides in their own organisation
CREATE POLICY "Organisators can view their own guides" ON public.guides
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.users
            WHERE auth_user_id = auth.uid()
            AND role = 'organisator'
            AND status = 'actief'
            AND organisatie_id = guides.organisatie_id
        )
    );

-- Policy for organisators to create guides in their own organisation
CREATE POLICY "Organisators can create guides in their organisation" ON public.guides
    FOR INSERT WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.users
            WHERE auth_user_id = auth.uid()
            AND role = 'organisator'
            AND status = 'actief'
            AND organisatie_id = guides.organisatie_id
        )
    );

-- Policy for organisators to update guides in their own organisation
CREATE POLICY "Organisators can update guides in their organisation" ON public.guides
    FOR UPDATE USING (
        EXISTS (
            SELECT 1 FROM public.users
            WHERE auth_user_id = auth.uid()
            AND role = 'organisator'
            AND status = 'actief'
            AND organisatie_id = guides.organisatie_id
        )
    ) WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.users
            WHERE auth_user_id = auth.uid()
            AND role = 'organisator'
            AND status = 'actief'
            AND organisatie_id = guides.organisatie_id
        )
    );

-- Policy for organisators to delete guides in their own organisation
CREATE POLICY "Organisators can delete guides in their organisation" ON public.guides
    FOR DELETE USING (
        EXISTS (
            SELECT 1 FROM public.users
            WHERE auth_user_id = auth.uid()
            AND role = 'organisator'
            AND status = 'actief'
            AND organisatie_id = guides.organisatie_id
        )
    );

-- Policy for admins to manage all guides
CREATE POLICY "Admins can manage all guides" ON public.guides
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.users
            WHERE auth_user_id = auth.uid()
            AND role = 'admin'
            AND status = 'actief'
        )
    ) WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.users
            WHERE auth_user_id = auth.uid()
            AND role = 'admin'
            AND status = 'actief'
        )
    );

-- Create trigger for updated_at
CREATE OR REPLACE FUNCTION update_guides_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_guides_updated_at
    BEFORE UPDATE ON public.guides
    FOR EACH ROW
    EXECUTE FUNCTION update_guides_updated_at();

-- Add comment to table
COMMENT ON TABLE public.guides IS 'Table for storing guide (begeleider) information for each organization';
