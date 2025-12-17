-- =====================================================
-- Add paspoort_document_url column to booking_pilgrims
-- =====================================================
-- This column stores the temporary URL for passport documents
-- uploaded during the draft phase. These documents are stored
-- in the 'drafts/' folder and will be migrated to the final
-- location when the booking is completed.

ALTER TABLE public.booking_pilgrims
ADD COLUMN IF NOT EXISTS paspoort_document_url TEXT;

-- Add comment
COMMENT ON COLUMN public.booking_pilgrims.paspoort_document_url IS 'Temporary URL for passport document uploaded during draft phase. Stored in drafts/ folder and migrated to pilgrim_documents when booking is completed.';

