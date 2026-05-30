import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { deleteStorageFiles, extractStoragePath } from '../storage/storage-path-extractor';

// --- Custom error classes ---

export class DocumentNotFoundError extends Error {
  constructor(documentId: string) {
    super(`Document not found: ${documentId}`);
    this.name = 'DocumentNotFoundError';
  }
}

export class DocumentDeleteError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DocumentDeleteError';
  }
}

// --- Types ---

interface DocumentRecord {
  document_url: string | null;
}

// --- Fetch operations ---

async function fetchDocumentById(documentId: string): Promise<DocumentRecord> {
  const { data, error } = await getSupabaseAdmin()
    .from('guide_documents')
    .select('document_url')
    .eq('id', documentId)
    .single();

  if (error || !data) {
    throw new DocumentNotFoundError(documentId);
  }
  return data as DocumentRecord;
}

// --- Storage cleanup ---

async function deleteDocumentFromStorage(documentUrl: string): Promise<void> {
  const docPath = extractStoragePath(documentUrl, 'guide-documents');
  if (!docPath) {
    return;
  }
  await deleteStorageFiles('guide-documents', [docPath]);
}

// --- Main service function ---

export async function deleteGuideDocument(documentId: string): Promise<void> {
  const document = await fetchDocumentById(documentId);

  if (document.document_url) {
    try {
      await deleteDocumentFromStorage(document.document_url);
    } catch {
      // Storage cleanup is best-effort; continue with DB deletion
    }
  }

  const { error } = await getSupabaseAdmin().from('guide_documents').delete().eq('id', documentId);

  if (error) {
    throw new DocumentDeleteError('Failed to delete document record');
  }
}
