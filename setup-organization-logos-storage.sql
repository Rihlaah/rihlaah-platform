-- ============================================
-- Setup Organization Logos Storage Bucket
-- ============================================
-- This script creates a storage bucket for organization logos
-- Similar to pilgrim-photos and guide-photos buckets

-- Create the storage bucket
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'organization-logos',
  'organization-logos',
  true,
  5242880, -- 5MB in bytes
  ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/svg+xml']
)
ON CONFLICT (id) DO NOTHING;

-- Policy: Allow authenticated users to upload organization logos
CREATE POLICY "Allow authenticated users to upload organization logos"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'organization-logos'
  AND auth.role() = 'authenticated'
);

-- Policy: Allow authenticated users to update organization logos
CREATE POLICY "Allow authenticated users to update organization logos"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'organization-logos')
WITH CHECK (bucket_id = 'organization-logos');

-- Policy: Allow authenticated users to delete organization logos
CREATE POLICY "Allow authenticated users to delete organization logos"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'organization-logos');

-- Policy: Allow everyone to view organization logos (public bucket)
CREATE POLICY "Allow public access to organization logos"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'organization-logos');

