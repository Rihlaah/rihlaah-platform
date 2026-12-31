/**
 * Data access for the encrypted-document Edge Functions (card #157).
 *
 * Documents in the `pilgrim-documents` and `guide-documents` buckets are
 * stored as AES-256-GCM ciphertext. Raw storage URLs are therefore useless
 * to a reader; bytes are only obtainable through `document-view`, which
 * re-authenticates the caller with their login password (on the platform at
 * most once per 60 minutes for passports and visas, card #607), and new bytes are
 * only writable through `document-upload`, which encrypts before storing.
 */

import { withFunctionRegion } from '@/lib/supabase/function-region';

export type SecureDocumentSource =
  'pilgrim_documents' | 'guide_documents' | 'hajj_registrations' | 'hajj_potentials';
/** Which file of a Hajj registration's main booker (card #683) or of a potential (card #860). */
export type HajjDocumentKind = 'passport' | 'photo' | 'nusuk_confirmation';
export type SecureDocumentBucket = 'pilgrim-documents' | 'guide-documents';

const PLATFORM_DOCUMENT_VIEW_ROUTE = '/api/documents/view';
const DOCUMENT_UPLOAD_PATH = '/functions/v1/document-upload';
const FALLBACK_FILENAME = 'document';
const UNKNOWN_ERROR_CODE = 'unknown_error';
const GENERIC_ERROR_MESSAGE = 'Er is een fout opgetreden bij het openen van het document';
const HTTP_PAYLOAD_TOO_LARGE = 413;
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

const MODERN_SECRET_KEY_PREFIX = 'sb_secret_';

function isModernSecretKey(key: string): boolean {
  return key.startsWith(MODERN_SECRET_KEY_PREFIX);
}

/**
 * `SUPABASE_SERVICE_ROLE_KEY` may hold either the legacy service_role JWT
 * (sent as `Authorization: Bearer <jwt>`) or a modern `sb_secret_...` key,
 * which authenticates via the `apikey` header alone. Sending a modern key
 * inside `Authorization: Bearer sb_secret_...` is rejected as an invalid
 * JWT, so the two forms can't share one header.
 */
function buildUploadAuthHeaders(accessToken: string | undefined): Record<string, string> {
  if (accessToken) {
    return { Authorization: `Bearer ${accessToken}`, apikey: getAnonKey() };
  }
  const serviceKey = getServiceRoleKey();
  if (isModernSecretKey(serviceKey)) {
    return { apikey: serviceKey };
  }
  return { Authorization: `Bearer ${serviceKey}`, apikey: getAnonKey() };
}

/**
 * True when the Edge Function refused the file for its size. The encryption
 * envelope puts the function's effective ceiling ~64 bytes under the buckets'
 * 10MB, so a file can pass the route's own size validation and still be
 * rejected here — that case deserves a 413, not a generic 500.
 */
export function isDocumentTooLargeError(error: unknown): boolean {
  return error instanceof SecureDocumentError && error.status === HTTP_PAYLOAD_TOO_LARGE;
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
  /** Required for `hajj_registrations` and `hajj_potentials`: which of its documents. */
  documentKind?: HajjDocumentKind;
  /** Only for `hajj_registrations`: a traveller; the main applicant when left out. */
  personId?: string;
  /** Omit to rely on the server-side 60-minute window (card #607). */
  password?: string;
}

export interface ViewedDocument {
  blob: Blob;
  filename: string;
}

/**
 * Fetches the decrypted bytes of a single document through the platform's
 * own `/api/documents/view` route, which reads the session from the cookies
 * and forwards to `document-view` on its platform channel. Without a
 * password the server answers 401 `reauth_required` unless the caller's
 * password window still covers the document. The password is the caller's
 * own login password; it is forwarded once and never persisted.
 */
export async function viewDocument(params: ViewDocumentParams): Promise<ViewedDocument> {
  const response = await fetch(PLATFORM_DOCUMENT_VIEW_ROUTE, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      source: params.source,
      documentId: params.documentId,
      ...(params.documentKind ? { documentKind: params.documentKind } : {}),
      ...(params.personId ? { personId: params.personId } : {}),
      ...(params.password ? { password: params.password } : {}),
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
  /** Normalized document_type; `pasfoto` makes document-upload enforce the photo format (card #605). */
  documentType?: string | null;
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
  if (params.documentType) {
    formData.append('document_type', params.documentType);
  }
  return formData;
}

/**
 * Uploads a document through the Edge Function so it is encrypted at rest.
 * The returned `publicUrl` has the same shape as `getPublicUrl()` used to
 * return, so callers can keep persisting it in `document_url` unchanged.
 */
export async function uploadDocument(params: UploadDocumentParams): Promise<UploadedDocument> {
  const response = await fetch(withFunctionRegion(`${getSupabaseUrl()}${DOCUMENT_UPLOAD_PATH}`), {
    method: 'POST',
    headers: buildUploadAuthHeaders(params.accessToken),
    body: buildUploadFormData(params),
  });

  if (!response.ok) {
    await throwEdgeFunctionError(response);
  }

  const result = (await response.json()) as UploadedDocument;
  return { path: result.path, publicUrl: result.publicUrl };
}
