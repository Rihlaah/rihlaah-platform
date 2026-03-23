-- Fix guide photos storage to be publicly accessible
-- This makes profile photos publicly viewable (standard practice for profile images)

-- First, make the bucket public (this needs to be done in Supabase Dashboard)
-- Go to Storage > guide-photos > Settings > Make Public

-- Drop existing restrictive policies
DROP POLICY IF EXISTS "Allow authenticated users to upload guide photos" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated users to view guide photos" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated users to update guide photos" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated users to delete guide photos" ON storage.objects;

-- Create new policies for public access to guide photos
-- Upload policy: Only authenticated users can upload
CREATE POLICY "Allow authenticated uploads to guide-photos" ON storage.objects
FOR INSERT WITH CHECK (
  bucket_id = 'guide-photos' AND 
  auth.role() = 'authenticated'
);

-- View policy: Public access for viewing (no authentication required)
CREATE POLICY "Allow public access to guide-photos" ON storage.objects
FOR SELECT USING (
  bucket_id = 'guide-photos'
);

-- Update policy: Only authenticated users can update
CREATE POLICY "Allow authenticated updates to guide-photos" ON storage.objects
FOR UPDATE USING (
  bucket_id = 'guide-photos' AND 
  auth.role() = 'authenticated'
) WITH CHECK (
  bucket_id = 'guide-photos' AND 
  auth.role() = 'authenticated'
);

-- Delete policy: Only authenticated users can delete
CREATE POLICY "Allow authenticated deletes from guide-photos" ON storage.objects
FOR DELETE USING (
  bucket_id = 'guide-photos' AND 
  auth.role() = 'authenticated'
);
