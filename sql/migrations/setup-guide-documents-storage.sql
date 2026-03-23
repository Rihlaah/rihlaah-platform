-- Setup guide documents storage bucket and policies

-- Create storage bucket for guide documents
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'guide-documents',
  'guide-documents', 
  true,
  10485760, -- 10MB limit
  ARRAY[
    'application/pdf',
    'image/jpeg',
    'image/jpg', 
    'image/png',
    'image/webp',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ]
)
ON CONFLICT (id) DO NOTHING;

-- Create RLS policies for guide documents storage

-- Allow authenticated users to upload documents for guides in their organization
CREATE POLICY "Organisators can upload guide documents" ON storage.objects
FOR INSERT WITH CHECK (
  bucket_id = 'guide-documents' AND
  auth.role() = 'authenticated' AND
  EXISTS (
    SELECT 1 FROM guides g
    JOIN organisaties o ON g.organisatie_id = o.id
    JOIN users u ON u.organisatie_id = o.id
    WHERE u.id = auth.uid() 
    AND u.role = 'organisator'
    AND g.id::text = (storage.foldername(name))[2]
  )
);

-- Allow authenticated users to view documents for guides in their organization
CREATE POLICY "Organisators can view guide documents" ON storage.objects
FOR SELECT USING (
  bucket_id = 'guide-documents' AND
  auth.role() = 'authenticated' AND
  EXISTS (
    SELECT 1 FROM guides g
    JOIN organisaties o ON g.organisatie_id = o.id
    JOIN users u ON u.organisatie_id = o.id
    WHERE u.id = auth.uid() 
    AND u.role = 'organisator'
    AND g.id::text = (storage.foldername(name))[2]
  )
);

-- Allow authenticated users to delete documents for guides in their organization
CREATE POLICY "Organisators can delete guide documents" ON storage.objects
FOR DELETE USING (
  bucket_id = 'guide-documents' AND
  auth.role() = 'authenticated' AND
  EXISTS (
    SELECT 1 FROM guides g
    JOIN organisaties o ON g.organisatie_id = o.id
    JOIN users u ON u.organisatie_id = o.id
    WHERE u.id = auth.uid() 
    AND u.role = 'organisator'
    AND g.id::text = (storage.foldername(name))[2]
  )
);

-- Allow admins to manage all guide documents
CREATE POLICY "Admins can manage all guide documents" ON storage.objects
FOR ALL USING (
  bucket_id = 'guide-documents' AND
  auth.role() = 'authenticated' AND
  EXISTS (
    SELECT 1 FROM users u
    WHERE u.id = auth.uid() 
    AND u.role = 'admin'
  )
);

-- Create RLS policies for guide_documents table

-- Allow organisators to view documents for guides in their organization
CREATE POLICY "Organisators can view guide documents table" ON guide_documents
FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM guides g
    JOIN organisaties o ON g.organisatie_id = o.id
    JOIN users u ON u.organisatie_id = o.id
    WHERE u.id = auth.uid() 
    AND u.role = 'organisator'
    AND g.id = guide_documents.guide_id
  )
);

-- Allow organisators to insert documents for guides in their organization
CREATE POLICY "Organisators can insert guide documents table" ON guide_documents
FOR INSERT WITH CHECK (
  EXISTS (
    SELECT 1 FROM guides g
    JOIN organisaties o ON g.organisatie_id = o.id
    JOIN users u ON u.organisatie_id = o.id
    WHERE u.id = auth.uid() 
    AND u.role = 'organisator'
    AND g.id = guide_documents.guide_id
  )
);

-- Allow organisators to update documents for guides in their organization
CREATE POLICY "Organisators can update guide documents table" ON guide_documents
FOR UPDATE USING (
  EXISTS (
    SELECT 1 FROM guides g
    JOIN organisaties o ON g.organisatie_id = o.id
    JOIN users u ON u.organisatie_id = o.id
    WHERE u.id = auth.uid() 
    AND u.role = 'organisator'
    AND g.id = guide_documents.guide_id
  )
);

-- Allow organisators to delete documents for guides in their organization
CREATE POLICY "Organisators can delete guide documents table" ON guide_documents
FOR DELETE USING (
  EXISTS (
    SELECT 1 FROM guides g
    JOIN organisaties o ON g.organisatie_id = o.id
    JOIN users u ON u.organisatie_id = o.id
    WHERE u.id = auth.uid() 
    AND u.role = 'organisator'
    AND g.id = guide_documents.guide_id
  )
);

-- Allow admins to manage all guide documents
CREATE POLICY "Admins can manage all guide documents table" ON guide_documents
FOR ALL USING (
  EXISTS (
    SELECT 1 FROM users u
    WHERE u.id = auth.uid() 
    AND u.role = 'admin'
  )
);
