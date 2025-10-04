-- extend-guides-schema.sql
-- Extend guides table with all profile fields from the design

-- Add new columns to guides table
ALTER TABLE public.guides 
ADD COLUMN IF NOT EXISTS geboortedatum DATE,
ADD COLUMN IF NOT EXISTS nationaliteit VARCHAR(100),
ADD COLUMN IF NOT EXISTS geslacht VARCHAR(20) CHECK (geslacht IN ('man', 'vrouw', 'anders')),
ADD COLUMN IF NOT EXISTS voorkeurstaal VARCHAR(50) DEFAULT 'Nederlands',
ADD COLUMN IF NOT EXISTS adres VARCHAR(255),
ADD COLUMN IF NOT EXISTS postcode VARCHAR(10),
ADD COLUMN IF NOT EXISTS woonplaats VARCHAR(100),
ADD COLUMN IF NOT EXISTS noodcontact_relatie VARCHAR(50),
ADD COLUMN IF NOT EXISTS noodcontact_naam VARCHAR(255),
ADD COLUMN IF NOT EXISTS noodcontact_mobiel VARCHAR(20),
ADD COLUMN IF NOT EXISTS paspoortnummer VARCHAR(50),
ADD COLUMN IF NOT EXISTS paspoort_vervaldatum DATE,
ADD COLUMN IF NOT EXISTS visum_status VARCHAR(50),
ADD COLUMN IF NOT EXISTS visum_vervaldatum DATE,
ADD COLUMN IF NOT EXISTS dieetvoorkeuren TEXT,
ADD COLUMN IF NOT EXISTS medische_aandoeningen TEXT,
ADD COLUMN IF NOT EXISTS mobiliteitsbehoeften TEXT,
ADD COLUMN IF NOT EXISTS profielfoto_url VARCHAR(500),
ADD COLUMN IF NOT EXISTS app_versie VARCHAR(20),
ADD COLUMN IF NOT EXISTS laatste_app_login TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS documenten_verificatiestatus VARCHAR(50) DEFAULT 'pending' CHECK (documenten_verificatiestatus IN ('pending', 'compleet', 'afgewezen'));

-- Create indexes for new columns
CREATE INDEX IF NOT EXISTS idx_guides_geboortedatum ON public.guides(geboortedatum);
CREATE INDEX IF NOT EXISTS idx_guides_nationaliteit ON public.guides(nationaliteit);
CREATE INDEX IF NOT EXISTS idx_guides_paspoortnummer ON public.guides(paspoortnummer);
CREATE INDEX IF NOT EXISTS idx_guides_documenten_verificatiestatus ON public.guides(documenten_verificatiestatus);

-- Add comments to new columns
COMMENT ON COLUMN public.guides.geboortedatum IS 'Date of birth of the guide';
COMMENT ON COLUMN public.guides.nationaliteit IS 'Nationality of the guide';
COMMENT ON COLUMN public.guides.geslacht IS 'Gender of the guide (man, vrouw, anders)';
COMMENT ON COLUMN public.guides.voorkeurstaal IS 'Preferred language of the guide';
COMMENT ON COLUMN public.guides.adres IS 'Address of the guide';
COMMENT ON COLUMN public.guides.postcode IS 'Postal code of the guide';
COMMENT ON COLUMN public.guides.woonplaats IS 'City of residence of the guide';
COMMENT ON COLUMN public.guides.noodcontact_relatie IS 'Relationship to emergency contact';
COMMENT ON COLUMN public.guides.noodcontact_naam IS 'Full name of emergency contact';
COMMENT ON COLUMN public.guides.noodcontact_mobiel IS 'Mobile number of emergency contact';
COMMENT ON COLUMN public.guides.paspoortnummer IS 'Passport number of the guide';
COMMENT ON COLUMN public.guides.paspoort_vervaldatum IS 'Passport expiry date';
COMMENT ON COLUMN public.guides.visum_status IS 'Visa status of the guide';
COMMENT ON COLUMN public.guides.visum_vervaldatum IS 'Visa expiry date';
COMMENT ON COLUMN public.guides.dieetvoorkeuren IS 'Dietary preferences of the guide';
COMMENT ON COLUMN public.guides.medische_aandoeningen IS 'Medical conditions of the guide';
COMMENT ON COLUMN public.guides.mobiliteitsbehoeften IS 'Mobility needs of the guide';
COMMENT ON COLUMN public.guides.profielfoto_url IS 'URL to profile photo of the guide';
COMMENT ON COLUMN public.guides.app_versie IS 'Version of mobile app used by guide';
COMMENT ON COLUMN public.guides.laatste_app_login IS 'Last login timestamp in mobile app';
COMMENT ON COLUMN public.guides.documenten_verificatiestatus IS 'Document verification status (pending, compleet, afgewezen)';

-- Create documents table for guide documents
CREATE TABLE IF NOT EXISTS public.guide_documents (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    guide_id UUID NOT NULL REFERENCES public.guides(id) ON DELETE CASCADE,
    document_name VARCHAR(255) NOT NULL,
    document_url VARCHAR(500) NOT NULL,
    document_type VARCHAR(50), -- 'paspoort', 'visum', 'other'
    upload_date TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for guide_documents
CREATE INDEX IF NOT EXISTS idx_guide_documents_guide_id ON public.guide_documents(guide_id);
CREATE INDEX IF NOT EXISTS idx_guide_documents_document_type ON public.guide_documents(document_type);

-- Enable RLS for guide_documents
ALTER TABLE public.guide_documents ENABLE ROW LEVEL SECURITY;

-- Create RLS policies for guide_documents
CREATE POLICY "Organisators can view guide documents" ON public.guide_documents
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.guides g
            JOIN public.users u ON u.organisatie_id = g.organisatie_id
            WHERE u.auth_user_id = auth.uid()
            AND u.role = 'organisator'
            AND u.status = 'actief'
            AND g.id = guide_documents.guide_id
        )
    );

CREATE POLICY "Organisators can manage guide documents" ON public.guide_documents
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.guides g
            JOIN public.users u ON u.organisatie_id = g.organisatie_id
            WHERE u.auth_user_id = auth.uid()
            AND u.role = 'organisator'
            AND u.status = 'actief'
            AND g.id = guide_documents.guide_id
        )
    ) WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.guides g
            JOIN public.users u ON u.organisatie_id = g.organisatie_id
            WHERE u.auth_user_id = auth.uid()
            AND u.role = 'organisator'
            AND u.status = 'actief'
            AND g.id = guide_documents.guide_id
        )
    );

-- Create trigger for guide_documents updated_at
CREATE TRIGGER trigger_update_guide_documents_updated_at
    BEFORE UPDATE ON public.guide_documents
    FOR EACH ROW
    EXECUTE FUNCTION update_guides_updated_at();

-- Add comment to guide_documents table
COMMENT ON TABLE public.guide_documents IS 'Table for storing guide document uploads and references';

-- Create travels table for guide travels (future implementation)
CREATE TABLE IF NOT EXISTS public.guide_travels (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    guide_id UUID NOT NULL REFERENCES public.guides(id) ON DELETE CASCADE,
    travel_name VARCHAR(255) NOT NULL,
    travel_date DATE NOT NULL,
    travel_status VARCHAR(50) DEFAULT 'gepland' CHECK (travel_status IN ('gepland', 'op_reis', 'voltooid', 'geannuleerd')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for guide_travels
CREATE INDEX IF NOT EXISTS idx_guide_travels_guide_id ON public.guide_travels(guide_id);
CREATE INDEX IF NOT EXISTS idx_guide_travels_travel_date ON public.guide_travels(travel_date);
CREATE INDEX IF NOT EXISTS idx_guide_travels_travel_status ON public.guide_travels(travel_status);

-- Enable RLS for guide_travels
ALTER TABLE public.guide_travels ENABLE ROW LEVEL SECURITY;

-- Create RLS policies for guide_travels
CREATE POLICY "Organisators can view guide travels" ON public.guide_travels
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.guides g
            JOIN public.users u ON u.organisatie_id = g.organisatie_id
            WHERE u.auth_user_id = auth.uid()
            AND u.role = 'organisator'
            AND u.status = 'actief'
            AND g.id = guide_travels.guide_id
        )
    );

CREATE POLICY "Organisators can manage guide travels" ON public.guide_travels
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.guides g
            JOIN public.users u ON u.organisatie_id = g.organisatie_id
            WHERE u.auth_user_id = auth.uid()
            AND u.role = 'organisator'
            AND u.status = 'actief'
            AND g.id = guide_travels.guide_id
        )
    ) WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.guides g
            JOIN public.users u ON u.organisatie_id = g.organisatie_id
            WHERE u.auth_user_id = auth.uid()
            AND u.role = 'organisator'
            AND u.status = 'actief'
            AND g.id = guide_travels.guide_id
        )
    );

-- Create trigger for guide_travels updated_at
CREATE TRIGGER trigger_update_guide_travels_updated_at
    BEFORE UPDATE ON public.guide_travels
    FOR EACH ROW
    EXECUTE FUNCTION update_guides_updated_at();

-- Add comment to guide_travels table
COMMENT ON TABLE public.guide_travels IS 'Table for storing guide travel assignments and status';
