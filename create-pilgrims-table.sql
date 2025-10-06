-- Create pilgrims table
CREATE TABLE IF NOT EXISTS public.pilgrims (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    organisatie_id UUID REFERENCES public.organisaties(id) ON DELETE CASCADE NOT NULL,
    
    -- Personal information
    voornaam TEXT NOT NULL,
    achternaam TEXT NOT NULL,
    geboortedatum DATE NOT NULL,
    nationaliteit TEXT NOT NULL,
    geslacht TEXT NOT NULL CHECK (geslacht IN ('man', 'vrouw')),
    voorkeurstaal TEXT NOT NULL,
    profielfoto_url TEXT,
    
    -- Contact information
    email TEXT NOT NULL,
    mobiel TEXT NOT NULL,
    adres TEXT NOT NULL,
    postcode TEXT NOT NULL,
    woonplaats TEXT NOT NULL,
    
    -- Emergency contact
    noodcontact_relatie TEXT NOT NULL,
    noodcontact_naam TEXT NOT NULL,
    noodcontact_mobiel TEXT NOT NULL,
    
    -- Travel documents
    paspoortnummer TEXT NOT NULL,
    paspoort_vervaldatum DATE NOT NULL,
    visum_status TEXT NOT NULL CHECK (visum_status IN ('Geldig', 'Verlopen', 'Aangevraagd', 'Nog aanvragen')),
    visum_vervaldatum DATE,
    
    -- Medical and special needs
    medische_aandoeningen TEXT,
    rolstoel BOOLEAN DEFAULT FALSE,
    
    -- Customer interaction
    registratiedatum DATE NOT NULL DEFAULT CURRENT_DATE,
    laatste_interactie_datum DATE,
    voorkeursmethode_contact TEXT,
    
    -- Account and app usage
    accountstatus TEXT NOT NULL DEFAULT 'Actief' CHECK (accountstatus IN ('Actief', 'Inactief')),
    laatste_app_login DATE,
    verificatiestatus_documenten TEXT NOT NULL DEFAULT 'Incompleet' CHECK (verificatiestatus_documenten IN ('Compleet', 'Incompleet')),
    appversie TEXT DEFAULT '1.0.1',
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

-- Enable RLS
ALTER TABLE public.pilgrims ENABLE ROW LEVEL SECURITY;

-- Create RLS policies for pilgrims
CREATE POLICY "Organisators can view their organisation's pilgrims" ON public.pilgrims
FOR SELECT USING (
    EXISTS (
        SELECT 1
        FROM public.users
        WHERE users.auth_user_id = auth.uid()
        AND users.role = 'organisator'
        AND users.organisatie_id = pilgrims.organisatie_id
    )
);

CREATE POLICY "Organisators can create pilgrims for their organisation" ON public.pilgrims
FOR INSERT WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.users
        WHERE users.auth_user_id = auth.uid()
        AND users.role = 'organisator'
        AND users.organisatie_id = pilgrims.organisatie_id
    )
);

CREATE POLICY "Organisators can update their organisation's pilgrims" ON public.pilgrims
FOR UPDATE USING (
    EXISTS (
        SELECT 1
        FROM public.users
        WHERE users.auth_user_id = auth.uid()
        AND users.role = 'organisator'
        AND users.organisatie_id = pilgrims.organisatie_id
    )
);

CREATE POLICY "Organisators can delete their organisation's pilgrims" ON public.pilgrims
FOR DELETE USING (
    EXISTS (
        SELECT 1
        FROM public.users
        WHERE users.auth_user_id = auth.uid()
        AND users.role = 'organisator'
        AND users.organisatie_id = pilgrims.organisatie_id
    )
);

-- Pilgrims can view their own data
CREATE POLICY "Pilgrims can view their own data" ON public.pilgrims
FOR SELECT USING (auth_user_id = auth.uid());

-- Pilgrims can update their own data
CREATE POLICY "Pilgrims can update their own data" ON public.pilgrims
FOR UPDATE USING (auth_user_id = auth.uid());

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_pilgrims_organisatie_id ON public.pilgrims(organisatie_id);
CREATE INDEX IF NOT EXISTS idx_pilgrims_auth_user_id ON public.pilgrims(auth_user_id);
CREATE INDEX IF NOT EXISTS idx_pilgrims_email ON public.pilgrims(email);
