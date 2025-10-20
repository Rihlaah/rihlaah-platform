-- Add multiple attachments support to pilgrim_notes
-- 1) Add JSONB array column
ALTER TABLE public.pilgrim_notes
ADD COLUMN IF NOT EXISTS attachment_urls JSONB NOT NULL DEFAULT '[]'::jsonb;

-- 2) Optional one-time migration of existing single attachment_url into array
UPDATE public.pilgrim_notes
SET attachment_urls = jsonb_set('[]'::jsonb, '{0}', to_jsonb(attachment_url))
WHERE attachment_url IS NOT NULL
  AND (attachment_urls IS NULL OR jsonb_array_length(attachment_urls) = 0);

-- 3) Comment
COMMENT ON COLUMN public.pilgrim_notes.attachment_urls IS 'Array of attachment URLs for the note';


