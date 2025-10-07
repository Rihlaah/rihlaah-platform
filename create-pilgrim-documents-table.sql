-- Create pilgrim_documents table
CREATE TABLE IF NOT EXISTS public.pilgrim_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pilgrim_id UUID REFERENCES public.pilgrims(id) ON DELETE CASCADE NOT NULL,
    document_name TEXT NOT NULL,
    document_url TEXT NOT NULL,
    document_type TEXT,
    upload_date TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

-- Enable RLS
ALTER TABLE public.pilgrim_documents ENABLE ROW LEVEL SECURITY;

-- Create policies for pilgrim_documents
CREATE POLICY "Admins can view all pilgrim documents"
ON public.pilgrim_documents FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.users
    WHERE users.auth_user_id = auth.uid()
    AND users.role = 'admin'
  )
);

CREATE POLICY "Organisators can view their organization's pilgrim documents"
ON public.pilgrim_documents FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.users u
    JOIN public.pilgrims p ON p.organisatie_id = u.organisatie_id
    WHERE u.auth_user_id = auth.uid()
    AND u.role = 'organisator'
    AND pilgrim_documents.pilgrim_id = p.id
  )
);

CREATE POLICY "Pilgrims can view their own documents"
ON public.pilgrim_documents FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.pilgrims
    WHERE pilgrims.auth_user_id = auth.uid()
    AND pilgrims.id = pilgrim_documents.pilgrim_id
  )
);

CREATE POLICY "Admins and organisators can insert pilgrim documents"
ON public.pilgrim_documents FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.users
    WHERE users.auth_user_id = auth.uid()
    AND (users.role = 'admin' OR users.role = 'organisator')
  )
);

CREATE POLICY "Admins and organisators can update pilgrim documents"
ON public.pilgrim_documents FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.users
    WHERE users.auth_user_id = auth.uid()
    AND (users.role = 'admin' OR users.role = 'organisator')
  )
);

CREATE POLICY "Admins and organisators can delete pilgrim documents"
ON public.pilgrim_documents FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.users
    WHERE users.auth_user_id = auth.uid()
    AND (users.role = 'admin' OR users.role = 'organisator')
  )
);

-- Add indexes for better performance
CREATE INDEX IF NOT EXISTS idx_pilgrim_documents_pilgrim_id ON public.pilgrim_documents(pilgrim_id);
CREATE INDEX IF NOT EXISTS idx_pilgrim_documents_upload_date ON public.pilgrim_documents(upload_date DESC);

