-- Simple RLS policies for guide-photos storage bucket
-- This uses basic authenticated user policies that work with standard Supabase setup

-- First, make sure the bucket exists and is private
-- (This should be done manually in Supabase Dashboard: Storage > New bucket > guide-photos > Private)

-- Simple policies that allow authenticated users to manage guide photos
-- These are more permissive but will work with standard Supabase permissions

CREATE POLICY "Allow authenticated users to upload guide photos" ON storage.objects
FOR INSERT WITH CHECK (
  bucket_id = 'guide-photos' AND 
  auth.role() = 'authenticated'
);

CREATE POLICY "Allow authenticated users to view guide photos" ON storage.objects
FOR SELECT USING (
  bucket_id = 'guide-photos' AND 
  auth.role() = 'authenticated'
);

CREATE POLICY "Allow authenticated users to update guide photos" ON storage.objects
FOR UPDATE USING (
  bucket_id = 'guide-photos' AND 
  auth.role() = 'authenticated'
) WITH CHECK (
  bucket_id = 'guide-photos' AND 
  auth.role() = 'authenticated'
);

CREATE POLICY "Allow authenticated users to delete guide photos" ON storage.objects
FOR DELETE USING (
  bucket_id = 'guide-photos' AND 
  auth.role() = 'authenticated'
);
