-- Create pilgrim_documents table
CREATE TABLE IF NOT EXISTS public.pilgrim_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pilgrim_id UUID REFERENCES public.pilgrims(id) ON DELETE CASCADE NOT NULL,
    document_name TEXT NOT NULL,
    document_url TEXT NOT NULL,
    document_type TEXT,
    upload_date TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

-- Enable RLS
ALTER TABLE public.pilgrim_documents ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Allow authenticated users to manage documents
CREATE POLICY "Allow authenticated users to manage pilgrim documents"
ON public.pilgrim_documents
FOR ALL
TO authenticated
USING (true)
WITH CHECK (true);

-- Add index for better performance
CREATE INDEX IF NOT EXISTS idx_pilgrim_documents_pilgrim_id ON public.pilgrim_documents(pilgrim_id);

