'use server';

import { findAccessiblePilgrimOrganization } from '@/lib/services/pilgrim/pilgrim-organization-guard';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

interface PilgrimDocumentRow {
  id: string;
  pilgrim_id: string;
  document_name: string;
  document_type: string | null;
  document_url: string;
  upload_date: string;
}

/** Callable by anyone from the browser, so it checks the caller itself (card #818). */
export async function getPilgrimDocuments(pilgrimId: string): Promise<PilgrimDocumentRow[]> {
  if (!(await findAccessiblePilgrimOrganization(pilgrimId))) {
    return [];
  }

  const supabaseAdmin = getSupabaseAdmin();
  const { data, error } = await supabaseAdmin
    .from('pilgrim_documents')
    .select('id, pilgrim_id, document_name, document_type, document_url, upload_date')
    .eq('pilgrim_id', pilgrimId)
    .order('upload_date', { ascending: false });

  if (error) {
    throw new Error('Failed to load pilgrim documents');
  }

  return (data ?? []) as PilgrimDocumentRow[];
}
