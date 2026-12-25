import 'server-only';

import { withFunctionRegion } from '@/lib/supabase/function-region';

import type {
  HajjDocumentKind,
  SecureDocumentSource,
} from '@/lib/repositories/secure-document-repository';

/**
 * Server half of the platform's document view (card #607).
 *
 * The browser never calls `document-view` itself any more: it posts to
 * `/api/documents/view`, and this module forwards the request with
 *   - the caller's OWN access token (read server-side from the session
 *     cookies), so RLS and the password check still run as that user, and
 *   - `x-rihlaah-server-key`, the project's service key, which only this
 *     server holds. It is what puts the request on the edge function's
 *     platform channel, where a 60-minute password window bound to the
 *     user and the auth session may stand in for the password.
 * No client-supplied header is forwarded, so a browser cannot claim or
 * forge the platform channel, and the mobile app (which calls the edge
 * function directly) never gets the window.
 */

export type PlatformDocumentSource = SecureDocumentSource;

export interface PlatformDocumentViewRequest {
  accessToken: string;
  source: PlatformDocumentSource;
  documentId: string;
  /** Only for `hajj_registrations` (card #683). */
  documentKind?: HajjDocumentKind;
  /** Only for `hajj_registrations` (card #770): a traveller. */
  personId?: string;
  password: string | null;
}

const DOCUMENT_VIEW_PATH = '/functions/v1/document-view';
export const SERVER_KEY_HEADER = 'x-rihlaah-server-key';

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing ${name} environment variable`);
  }
  return value;
}

function buildHeaders(accessToken: string): Record<string, string> {
  return {
    Authorization: `Bearer ${accessToken}`,
    apikey: requireEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY'),
    'Content-Type': 'application/json',
    [SERVER_KEY_HEADER]: requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
  };
}

function buildBody(request: PlatformDocumentViewRequest): string {
  const body: Record<string, string> = {
    source: request.source,
    document_id: request.documentId,
  };
  if (request.documentKind) {
    body.document_kind = request.documentKind;
  }
  if (request.personId) {
    body.person_id = request.personId;
  }
  if (request.password) {
    body.password = request.password;
  }
  return JSON.stringify(body);
}

/** Calls `document-view` on the platform channel and returns its raw response. */
export async function forwardPlatformDocumentView(
  request: PlatformDocumentViewRequest,
): Promise<Response> {
  const url = withFunctionRegion(`${requireEnv('NEXT_PUBLIC_SUPABASE_URL')}${DOCUMENT_VIEW_PATH}`);
  return fetch(url, {
    method: 'POST',
    headers: buildHeaders(request.accessToken),
    body: buildBody(request),
    cache: 'no-store',
  });
}
