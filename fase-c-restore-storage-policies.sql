-- ============================================
-- Fase C - Restore Storage Policies with Array Support
-- ============================================
-- Dit script herstelt alle storage policies die de 'role' kolom gebruiken,
-- maar dan met array support (role && ARRAY['admin']::text[])

-- ============================================
-- Guide Documents Storage Policies
-- ============================================

-- Drop existing policies first
DROP POLICY IF EXISTS "Organisators can upload guide documents" ON storage.objects;
DROP POLICY IF EXISTS "Organisators can view guide documents" ON storage.objects;
DROP POLICY IF EXISTS "Organisators can delete guide documents" ON storage.objects;
DROP POLICY IF EXISTS "Admins can manage all guide documents" ON storage.objects;

-- Restore with array support
CREATE POLICY "Organisators can upload guide documents" ON storage.objects
FOR INSERT WITH CHECK (
  bucket_id = 'guide-documents' AND
  auth.role() = 'authenticated' AND
  EXISTS (
    SELECT 1 FROM guides g
    JOIN organisaties o ON g.organisatie_id = o.id
    JOIN users u ON u.organisatie_id = o.id
    WHERE u.auth_user_id = auth.uid() 
    AND u.role && ARRAY['organisator']::text[]
    AND g.id::text = (storage.foldername(name))[2]
  )
);

CREATE POLICY "Organisators can view guide documents" ON storage.objects
FOR SELECT USING (
  bucket_id = 'guide-documents' AND
  auth.role() = 'authenticated' AND
  EXISTS (
    SELECT 1 FROM guides g
    JOIN organisaties o ON g.organisatie_id = o.id
    JOIN users u ON u.organisatie_id = o.id
    WHERE u.auth_user_id = auth.uid() 
    AND u.role && ARRAY['organisator']::text[]
    AND g.id::text = (storage.foldername(name))[2]
  )
);

CREATE POLICY "Organisators can delete guide documents" ON storage.objects
FOR DELETE USING (
  bucket_id = 'guide-documents' AND
  auth.role() = 'authenticated' AND
  EXISTS (
    SELECT 1 FROM guides g
    JOIN organisaties o ON g.organisatie_id = o.id
    JOIN users u ON u.organisatie_id = o.id
    WHERE u.auth_user_id = auth.uid() 
    AND u.role && ARRAY['organisator']::text[]
    AND g.id::text = (storage.foldername(name))[2]
  )
);

CREATE POLICY "Admins can manage all guide documents" ON storage.objects
FOR ALL USING (
  bucket_id = 'guide-documents' AND
  auth.role() = 'authenticated' AND
  EXISTS (
    SELECT 1 FROM users u
    WHERE u.auth_user_id = auth.uid() 
    AND u.role && ARRAY['admin']::text[]
  )
);

-- ============================================
-- Guide Photos Storage Policies
-- ============================================

-- Drop existing policies first
DROP POLICY IF EXISTS "Allow authenticated uploads to guide-photos" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated downloads from guide-photos" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated updates to guide-photos" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated deletes from guide-photos" ON storage.objects;

-- Restore with array support
CREATE POLICY "Allow authenticated uploads to guide-photos" ON storage.objects
FOR INSERT WITH CHECK (
  bucket_id = 'guide-photos' AND 
  auth.role() = 'authenticated' AND
  (
    -- Allow admins to upload any guide photo
    EXISTS (
      SELECT 1 FROM public.users
      WHERE auth_user_id = auth.uid() AND role && ARRAY['admin']::text[] AND status = 'actief'
    )
    OR
    -- Allow organisators to upload photos for their guides
    EXISTS (
      SELECT 1 FROM public.guides
      WHERE id::text = (storage.foldername(name))[2] -- Extract guide ID from path
      AND organisatie_id IN (
        SELECT organisatie_id FROM public.users
        WHERE auth_user_id = auth.uid() AND role && ARRAY['organisator']::text[] AND status = 'actief'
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
      WHERE auth_user_id = auth.uid() AND role && ARRAY['admin']::text[] AND status = 'actief'
    )
    OR
    -- Allow organisators to download photos for their guides
    EXISTS (
      SELECT 1 FROM public.guides
      WHERE id::text = (storage.foldername(name))[2] -- Extract guide ID from path
      AND organisatie_id IN (
        SELECT organisatie_id FROM public.users
        WHERE auth_user_id = auth.uid() AND role && ARRAY['organisator']::text[] AND status = 'actief'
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
      WHERE auth_user_id = auth.uid() AND role && ARRAY['admin']::text[] AND status = 'actief'
    )
    OR
    -- Allow organisators to update photos for their guides
    EXISTS (
      SELECT 1 FROM public.guides
      WHERE id::text = (storage.foldername(name))[2] -- Extract guide ID from path
      AND organisatie_id IN (
        SELECT organisatie_id FROM public.users
        WHERE auth_user_id = auth.uid() AND role && ARRAY['organisator']::text[] AND status = 'actief'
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
      WHERE auth_user_id = auth.uid() AND role && ARRAY['admin']::text[] AND status = 'actief'
    )
    OR
    -- Allow organisators to update photos for their guides
    EXISTS (
      SELECT 1 FROM public.guides
      WHERE id::text = (storage.foldername(name))[2] -- Extract guide ID from path
      AND organisatie_id IN (
        SELECT organisatie_id FROM public.users
        WHERE auth_user_id = auth.uid() AND role && ARRAY['organisator']::text[] AND status = 'actief'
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
      WHERE auth_user_id = auth.uid() AND role && ARRAY['admin']::text[] AND status = 'actief'
    )
    OR
    -- Allow organisators to delete photos for their guides
    EXISTS (
      SELECT 1 FROM public.guides
      WHERE id::text = (storage.foldername(name))[2] -- Extract guide ID from path
      AND organisatie_id IN (
        SELECT organisatie_id FROM public.users
        WHERE auth_user_id = auth.uid() AND role && ARRAY['organisator']::text[] AND status = 'actief'
      )
    )
  )
);

-- ============================================
-- Verificatie
-- ============================================

-- Check of alle storage policies zijn hersteld
SELECT 
    schemaname,
    tablename,
    policyname,
    cmd
FROM pg_policies
WHERE schemaname = 'storage'
  AND tablename = 'objects'
  AND (
    policyname LIKE '%guide%'
    OR policyname LIKE '%admin%'
    OR policyname LIKE '%organisator%'
  )
ORDER BY policyname;

