import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { deleteStorageFiles, extractStoragePath } from '../storage/storage-path-extractor';

export async function deletePilgrimDocument(documentId: string): Promise<void> {
  const document = await fetchDocument(documentId);

  if (document.document_url) {
    await cleanupDocumentStorage(document.document_url);
  }

  await deleteDocumentRecord(documentId);
}

interface DocumentRecord {
  document_url: string | null;
}

async function fetchDocument(documentId: string): Promise<DocumentRecord> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('pilgrim_documents')
    .select('document_url')
    .eq('id', documentId)
    .single();

  if (error || !data) {
    throw new DocumentNotFoundError(documentId);
  }

  return data;
}

async function cleanupDocumentStorage(documentUrl: string): Promise<void> {
  const docPath = extractStoragePath(documentUrl, 'pilgrim-documents');
  if (!docPath) {
    return;
  }
  await deleteStorageFiles('pilgrim-documents', [docPath]);
}

async function deleteDocumentRecord(documentId: string): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from('pilgrim_documents').delete().eq('id', documentId);

  if (error) {
    throw error;
  }
}

export class DocumentNotFoundError extends Error {
  constructor(documentId: string) {
    super(`Document not found: ${documentId}`);
    this.name = 'DocumentNotFoundError';
  }
}
