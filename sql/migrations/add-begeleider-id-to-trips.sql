-- Voeg begeleider_id kolom toe aan trips tabel
-- Voer dit uit in de Supabase SQL Editor

ALTER TABLE public.trips 
ADD COLUMN IF NOT EXISTS begeleider_id UUID REFERENCES public.guides(id);

-- Voeg index toe voor betere performance
CREATE INDEX IF NOT EXISTS idx_trips_begeleider_id ON public.trips(begeleider_id);
