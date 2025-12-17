-- =====================================================
-- Add draft fields to booking_pilgrims for storing
-- passport and medical data during draft phase
-- =====================================================
-- These fields allow users to save their progress
-- before completing the booking. The data will be
-- migrated to the pilgrims table when booking is completed.

ALTER TABLE public.booking_pilgrims
ADD COLUMN IF NOT EXISTS nationaliteit TEXT,
ADD COLUMN IF NOT EXISTS paspoortnummer TEXT,
ADD COLUMN IF NOT EXISTS paspoort_vervaldatum DATE,
ADD COLUMN IF NOT EXISTS medische_aandoeningen TEXT, -- Stored as JSON string (e.g., '["ADHD", "Diabetes"]')
ADD COLUMN IF NOT EXISTS rolstoel BOOLEAN DEFAULT false;

-- Add comments
COMMENT ON COLUMN public.booking_pilgrims.nationaliteit IS 'Temporary storage for nationality during draft phase. Migrated to pilgrims table when booking is completed.';
COMMENT ON COLUMN public.booking_pilgrims.paspoortnummer IS 'Temporary storage for passport number during draft phase. Migrated to pilgrims table when booking is completed.';
COMMENT ON COLUMN public.booking_pilgrims.paspoort_vervaldatum IS 'Temporary storage for passport expiry date during draft phase. Migrated to pilgrims table when booking is completed.';
COMMENT ON COLUMN public.booking_pilgrims.medische_aandoeningen IS 'Temporary storage for medical conditions (JSON string) during draft phase. Migrated to pilgrims table when booking is completed.';
COMMENT ON COLUMN public.booking_pilgrims.rolstoel IS 'Temporary storage for wheelchair usage during draft phase. Migrated to pilgrims table when booking is completed.';

