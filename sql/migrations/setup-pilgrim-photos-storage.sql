-- Create storage bucket for pilgrim profile photos
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'pilgrim-photos',
  'pilgrim-photos',
  true,
  5242880, -- 5MB in bytes
  ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

-- Enable RLS for the bucket
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

-- Policy: Allow admins and organisators to upload pilgrim photos
CREATE POLICY "Allow authenticated users to upload pilgrim photos"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'pilgrim-photos'
  AND auth.role() = 'authenticated'
);

-- Policy: Allow admins and organisators to update pilgrim photos
CREATE POLICY "Allow authenticated users to update pilgrim photos"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'pilgrim-photos')
WITH CHECK (bucket_id = 'pilgrim-photos');

-- Policy: Allow admins and organisators to delete pilgrim photos
CREATE POLICY "Allow authenticated users to delete pilgrim photos"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'pilgrim-photos');

-- Policy: Allow everyone to view pilgrim photos (public bucket)
CREATE POLICY "Allow public access to pilgrim photos"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'pilgrim-photos');

