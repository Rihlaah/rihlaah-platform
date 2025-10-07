-- Create storage bucket for pilgrim documents
-- This must be done via Supabase Dashboard > Storage
-- Bucket name: pilgrim-documents
-- Public: Yes
-- File size limit: 10485760 (10MB)
-- Allowed MIME types: application/pdf, image/jpeg, image/jpg, image/png, image/webp, application/msword, application/vnd.openxmlformats-officedocument.wordprocessingml.document, application/vnd.ms-excel, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet

-- Instructions:
-- 1. Go to Supabase Dashboard > Storage
-- 2. Click "New bucket" or "Create bucket"
-- 3. Name: pilgrim-documents
-- 4. Public bucket: Yes (checked)
-- 5. File size limit: 10485760 (10MB)
-- 6. Allowed MIME types: Add all the types listed above
-- 7. Click "Create bucket" or "Save"

-- The RLS policies will be automatically created for the bucket

