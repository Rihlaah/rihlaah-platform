import { getSupabaseAdmin } from '@/lib/supabase/admin';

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

// --- Storage helpers ---

function extractDocumentPath(url: string): string | null {
  if (!url) {
    return null;
  }
  const bucketName = 'guide-documents';
  const patterns = [`/public/${bucketName}/`, `/sign/${bucketName}/`, `${bucketName}/`];

  for (const pattern of patterns) {
    const index = url.indexOf(pattern);
    if (index !== -1) {
      return cleanDocumentPath(url.substring(index + pattern.length), bucketName);
    }
  }

  return cleanDocumentPath(url, bucketName);
}

function cleanDocumentPath(rawPath: string, bucketName: string): string {
  const path = stripQueryString(rawPath);
  const bucketPrefix = `${bucketName}/`;
  if (path.startsWith(bucketPrefix)) {
    return path.substring(bucketPrefix.length);
  }
  return path;
}

function stripQueryString(path: string): string {
  const queryIndex = path.indexOf('?');
  return queryIndex !== -1 ? path.substring(0, queryIndex) : path;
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
  const docPath = extractDocumentPath(documentUrl);
  if (!docPath) {
    return;
  }
  await getSupabaseAdmin().storage.from('guide-documents').remove([docPath]);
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
