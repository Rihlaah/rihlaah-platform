/**
 * Data access for the encrypted-document Edge Functions (card #157).
 *
 * Documents in the `pilgrim-documents` and `guide-documents` buckets are
 * stored as AES-256-GCM ciphertext. Raw storage URLs are therefore useless
 * to a reader; bytes are only obtainable through `document-view`, which
 * re-authenticates the caller with their login password, and new bytes are
 * only writable through `document-upload`, which encrypts before storing.
 */

export type SecureDocumentSource = 'pilgrim_documents' | 'guide_documents';
export type SecureDocumentBucket = 'pilgrim-documents' | 'guide-documents';

const DOCUMENT_VIEW_PATH = '/functions/v1/document-view';
const DOCUMENT_UPLOAD_PATH = '/functions/v1/document-upload';
const FALLBACK_FILENAME = 'document';
const UNKNOWN_ERROR_CODE = 'unknown_error';
const GENERIC_ERROR_MESSAGE = 'Er is een fout opgetreden bij het openen van het document';
const HTTP_UNAUTHORIZED = 401;
const CONTENT_DISPOSITION_FILENAME = /filename="([^"]+)"/;

/** Error carrying the cross-repo error contract (`{ error: { message, code } }`). */
export class SecureDocumentError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(message: string, code: string, status: number) {
    super(message);
    this.name = 'SecureDocumentError';
    this.code = code;
    this.status = status;
  }
}

function getSupabaseUrl(): string {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL environment variable');
  }
  return url;
}

function getAnonKey(): string {
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!key) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_ANON_KEY environment variable');
  }
  return key;
}

function getServiceRoleKey(): string {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) {
    throw new Error('Missing SUPABASE_SERVICE_ROLE_KEY environment variable');
  }
  return key;
}

/**
 * Loaded on demand: `viewDocument` only ever runs in the browser, while
 * `uploadDocument` is called from server code that must not instantiate a
 * browser Supabase client at module load.
 */
async function getSessionAccessToken(): Promise<string> {
  const { supabase } = await import('@/lib/supabase/client');
  const { data } = await supabase.auth.getSession();
  const accessToken = data.session?.access_token;
  if (!accessToken) {
    throw new SecureDocumentError(
      'Je sessie is verlopen. Log opnieuw in.',
      'no_session',
      HTTP_UNAUTHORIZED,
    );
  }
  return accessToken;
}

interface EdgeFunctionErrorBody {
  error?: { message?: string; code?: string };
}

async function readErrorBody(response: Response): Promise<EdgeFunctionErrorBody | null> {
  try {
    return (await response.json()) as EdgeFunctionErrorBody;
  } catch {
    return null;
  }
}

async function throwEdgeFunctionError(response: Response): Promise<never> {
  const body = await readErrorBody(response);
  throw new SecureDocumentError(
    body?.error?.message ?? GENERIC_ERROR_MESSAGE,
    body?.error?.code ?? UNKNOWN_ERROR_CODE,
    response.status,
  );
}

/** Reads the `filename="..."` part of a Content-Disposition header. */
export function parseContentDispositionFilename(header: string | null): string {
  if (!header) {
    return FALLBACK_FILENAME;
  }
  const match = CONTENT_DISPOSITION_FILENAME.exec(header);
  return match?.[1] ?? FALLBACK_FILENAME;
}

export interface ViewDocumentParams {
  source: SecureDocumentSource;
  documentId: string;
  password: string;
}

export interface ViewedDocument {
  blob: Blob;
  filename: string;
}

/**
 * Fetches the decrypted bytes of a single document. The password is the
 * caller's own login password; it is forwarded once and never persisted.
 */
export async function viewDocument(params: ViewDocumentParams): Promise<ViewedDocument> {
  const accessToken = await getSessionAccessToken();

  const response = await fetch(`${getSupabaseUrl()}${DOCUMENT_VIEW_PATH}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      apikey: getAnonKey(),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      source: params.source,
      document_id: params.documentId,
      password: params.password,
    }),
  });

  if (!response.ok) {
    await throwEdgeFunctionError(response);
  }

  return {
    blob: await response.blob(),
    filename: parseContentDispositionFilename(response.headers.get('Content-Disposition')),
  };
}

export interface UploadDocumentParams {
  bucket: SecureDocumentBucket;
  path: string;
  file: File;
  /** User session token for browser callers; omit to authenticate as the server. */
  accessToken?: string;
}

export interface UploadedDocument {
  path: string;
  publicUrl: string;
}

function buildUploadFormData(params: UploadDocumentParams): FormData {
  const formData = new FormData();
  formData.append('bucket', params.bucket);
  formData.append('path', params.path);
  formData.append('file', params.file, params.file.name);
  return formData;
}

/**
 * Uploads a document through the Edge Function so it is encrypted at rest.
 * The returned `publicUrl` has the same shape as `getPublicUrl()` used to
 * return, so callers can keep persisting it in `document_url` unchanged.
 */
export async function uploadDocument(params: UploadDocumentParams): Promise<UploadedDocument> {
  const response = await fetch(`${getSupabaseUrl()}${DOCUMENT_UPLOAD_PATH}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.accessToken ?? getServiceRoleKey()}`,
      apikey: getAnonKey(),
    },
    body: buildUploadFormData(params),
  });

  if (!response.ok) {
    await throwEdgeFunctionError(response);
  }

  const result = (await response.json()) as UploadedDocument;
  return { path: result.path, publicUrl: result.publicUrl };
}
