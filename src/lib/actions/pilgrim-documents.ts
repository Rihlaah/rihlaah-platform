'use server';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

interface PilgrimDocumentRow {
  id: string;
  pilgrim_id: string;
  document_name: string;
  document_type: string | null;
  document_url: string;
  upload_date: string;
}

export async function getPilgrimDocuments(pilgrimId: string): Promise<PilgrimDocumentRow[]> {
  const supabaseAdmin = getSupabaseAdmin();
  const { data, error } = await supabaseAdmin
    .from('pilgrim_documents')
    .select('id, pilgrim_id, document_name, document_type, document_url, upload_date')
    .eq('pilgrim_id', pilgrimId)
    .order('upload_date', { ascending: false });

  if (error) {
    console.error('[pilgrim-documents] read failed:', error);
    throw new Error('Failed to load pilgrim documents');
  }

  return (data ?? []) as PilgrimDocumentRow[];
}
