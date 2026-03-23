-- Setup RLS policies for guide-photos storage bucket
-- This allows organisators to upload and manage profile photos for their guides

-- Enable RLS on storage.objects (should already be enabled)
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist (try all possible names)
DROP POLICY IF EXISTS "Allow authenticated uploads to guide-photos" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated downloads from guide-photos" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated updates to guide-photos" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated deletes from guide-photos" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated users to upload guide photos" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated users to download guide photos" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated users to update guide photos" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated users to delete guide photos" ON storage.objects;

-- Create comprehensive RLS policies for guide-photos bucket
CREATE POLICY "Allow authenticated uploads to guide-photos" ON storage.objects
FOR INSERT WITH CHECK (
  bucket_id = 'guide-photos' AND 
  auth.role() = 'authenticated' AND
  (
    -- Allow admins to upload any guide photo
    EXISTS (
      SELECT 1 FROM public.users
      WHERE auth_user_id = auth.uid() AND role = 'admin' AND status = 'actief'
    )
    OR
    -- Allow organisators to upload photos for their guides
    EXISTS (
      SELECT 1 FROM public.guides
      WHERE id::text = (storage.foldername(name))[2] -- Extract guide ID from path
      AND organisatie_id IN (
        SELECT organisatie_id FROM public.users
        WHERE auth_user_id = auth.uid() AND role = 'organisator' AND status = 'actief'
      )
    )
  )
);

CREATE POLICY "Allow authenticated downloads from guide-photos" ON storage.objects
FOR SELECT USING (
  bucket_id = 'guide-photos' AND 
  auth.role() = 'authenticated' AND
  (
    -- Allow admins to download any guide photo
    EXISTS (
      SELECT 1 FROM public.users
      WHERE auth_user_id = auth.uid() AND role = 'admin' AND status = 'actief'
    )
    OR
    -- Allow organisators to download photos for their guides
    EXISTS (
      SELECT 1 FROM public.guides
      WHERE id::text = (storage.foldername(name))[2] -- Extract guide ID from path
      AND organisatie_id IN (
        SELECT organisatie_id FROM public.users
        WHERE auth_user_id = auth.uid() AND role = 'organisator' AND status = 'actief'
      )
    )
  )
);

CREATE POLICY "Allow authenticated updates to guide-photos" ON storage.objects
FOR UPDATE USING (
  bucket_id = 'guide-photos' AND 
  auth.role() = 'authenticated' AND
  (
    -- Allow admins to update any guide photo
    EXISTS (
      SELECT 1 FROM public.users
      WHERE auth_user_id = auth.uid() AND role = 'admin' AND status = 'actief'
    )
    OR
    -- Allow organisators to update photos for their guides
    EXISTS (
      SELECT 1 FROM public.guides
      WHERE id::text = (storage.foldername(name))[2] -- Extract guide ID from path
      AND organisatie_id IN (
        SELECT organisatie_id FROM public.users
        WHERE auth_user_id = auth.uid() AND role = 'organisator' AND status = 'actief'
      )
    )
  )
) WITH CHECK (
  bucket_id = 'guide-photos' AND 
  auth.role() = 'authenticated' AND
  (
    -- Allow admins to update any guide photo
    EXISTS (
      SELECT 1 FROM public.users
      WHERE auth_user_id = auth.uid() AND role = 'admin' AND status = 'actief'
    )
    OR
    -- Allow organisators to update photos for their guides
    EXISTS (
      SELECT 1 FROM public.guides
      WHERE id::text = (storage.foldername(name))[2] -- Extract guide ID from path
      AND organisatie_id IN (
        SELECT organisatie_id FROM public.users
        WHERE auth_user_id = auth.uid() AND role = 'organisator' AND status = 'actief'
      )
    )
  )
);

CREATE POLICY "Allow authenticated deletes from guide-photos" ON storage.objects
FOR DELETE USING (
  bucket_id = 'guide-photos' AND 
  auth.role() = 'authenticated' AND
  (
    -- Allow admins to delete any guide photo
    EXISTS (
      SELECT 1 FROM public.users
      WHERE auth_user_id = auth.uid() AND role = 'admin' AND status = 'actief'
    )
    OR
    -- Allow organisators to delete photos for their guides
    EXISTS (
      SELECT 1 FROM public.guides
      WHERE id::text = (storage.foldername(name))[2] -- Extract guide ID from path
      AND organisatie_id IN (
        SELECT organisatie_id FROM public.users
        WHERE auth_user_id = auth.uid() AND role = 'organisator' AND status = 'actief'
      )
    )
  )
);
