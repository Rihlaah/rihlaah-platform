-- Add attachment support to existing pilgrim_notes table
-- This script adds the attachment_url column to the existing pilgrim_notes table

-- Add attachment_url column
ALTER TABLE public.pilgrim_notes 
ADD COLUMN IF NOT EXISTS attachment_url TEXT;

-- Add comment for the new column
COMMENT ON COLUMN public.pilgrim_notes.attachment_url IS 'URL of uploaded attachment file';

-- Note: The 'note-attachments' storage bucket already exists
-- No need to create it again

-- Create storage policies for note attachments
-- Drop existing policies first to avoid conflicts
DROP POLICY IF EXISTS "Anyone can view note attachments" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload note attachments" ON storage.objects;
DROP POLICY IF EXISTS "Users can update their own note attachments" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete their own note attachments" ON storage.objects;

-- Create new policies
CREATE POLICY "Anyone can view note attachments" ON storage.objects
FOR SELECT USING (bucket_id = 'note-attachments');

CREATE POLICY "Authenticated users can upload note attachments" ON storage.objects
FOR INSERT WITH CHECK (
  bucket_id = 'note-attachments' 
  AND auth.role() = 'authenticated'
);

CREATE POLICY "Users can update their own note attachments" ON storage.objects
FOR UPDATE USING (
  bucket_id = 'note-attachments' 
  AND auth.role() = 'authenticated'
);

CREATE POLICY "Users can delete their own note attachments" ON storage.objects
FOR DELETE USING (
  bucket_id = 'note-attachments' 
  AND auth.role() = 'authenticated'
);
