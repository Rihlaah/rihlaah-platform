import { NextResponse } from 'next/server';

import { z } from 'zod';

import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { forwardPlatformDocumentView } from '@/lib/services/document/platform-document-view';
import { createSupabaseServerClient } from '@/lib/supabase/server';

import type { NextRequest } from 'next/server';

/**
 * POST /api/documents/view (card #607)
 *
 * Opens an encrypted pilgrim/guide document for the signed-in platform user.
 * The password is optional: the `document-view` edge function decides,
 * server-side, whether the caller's 60-minute window (per user and per auth
 * session) covers this document, and answers 401 `reauth_required` when it
 * does not. Nothing in this request can widen that decision; the session is
 * read from the cookies here, never taken from the body.
 */

const MAX_PASSWORD_LENGTH = 1024;
const MAX_DOCUMENT_ID_LENGTH = 100;
const HTTP_BAD_REQUEST = 400;
const HTTP_UNAUTHORIZED = 401;
const HTTP_INTERNAL_ERROR = 500;
const GENERIC_MESSAGE = 'Het document kon niet worden geopend.';
const HAJJ_SOURCES: readonly string[] = ['hajj_registrations', 'hajj_potentials'];

// A Hajj registration holds several files (cards #683, #770), so it needs a `documentKind`, and
// `personId` for a traveller; a Hajj potential (card #860) has a passport and a photo, so it needs
// a `documentKind` too. The other sources hold one file per document and carry neither.
const viewRequestSchema = z
  .object({
    source: z.enum([
      'pilgrim_documents',
      'guide_documents',
      'hajj_registrations',
      'hajj_potentials',
    ]),
    documentId: z.string().min(1).max(MAX_DOCUMENT_ID_LENGTH),
    documentKind: z.enum(['passport', 'photo', 'nusuk_confirmation']).optional(),
    personId: z.uuid().optional(),
    password: z.string().min(1).max(MAX_PASSWORD_LENGTH).optional(),
  })
  .refine((request) => HAJJ_SOURCES.includes(request.source) === !!request.documentKind)
  .refine((request) => request.source === 'hajj_registrations' || !request.personId)
  .refine(
    (request) =>
      request.source !== 'hajj_potentials' || request.documentKind !== 'nusuk_confirmation',
  );

const PASSED_THROUGH_HEADERS = ['Content-Type', 'Content-Disposition'];

function errorResponse(message: string, code: string, status: number): NextResponse {
  return NextResponse.json(
    { error: { message, code } },
    { status, headers: { 'Cache-Control': 'no-store' } },
  );
}

async function readAccessToken(): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return null;
  }
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session?.access_token ?? null;
}

function documentResponse(upstream: Response): Response {
  const headers = new Headers({ 'Cache-Control': 'no-store' });
  for (const name of PASSED_THROUGH_HEADERS) {
    const value = upstream.headers.get(name);
    if (value) {
      headers.set(name, value);
    }
  }
  return new Response(upstream.body, { status: upstream.status, headers });
}

// 4xx bodies carry the edge function's fixed `{ error: { message, code } }`
// contract (no internals); a 5xx is replaced by a generic error.
async function relayError(upstream: Response): Promise<NextResponse> {
  if (upstream.status >= HTTP_INTERNAL_ERROR) {
    console.error('[documents/view] document-view failed with status', upstream.status);
    return errorResponse(GENERIC_MESSAGE, 'internal_error', HTTP_INTERNAL_ERROR);
  }
  const body = (await upstream.json().catch(() => null)) as {
    error?: { message?: string; code?: string };
  } | null;
  const code = body?.error?.code ?? 'unknown_error';
  return errorResponse(body?.error?.message ?? GENERIC_MESSAGE, code, upstream.status);
}

async function handlePost(request: NextRequest) {
  const parsed = viewRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return errorResponse('Ongeldig verzoek', 'validation', HTTP_BAD_REQUEST);
  }
  try {
    const accessToken = await readAccessToken();
    if (!accessToken) {
      return errorResponse(
        'Je sessie is verlopen. Log opnieuw in.',
        'no_session',
        HTTP_UNAUTHORIZED,
      );
    }
    const upstream = await forwardPlatformDocumentView({
      accessToken,
      ...parsed.data,
      password: parsed.data.password ?? null,
    });
    return upstream.ok ? documentResponse(upstream) : await relayError(upstream);
  } catch (error) {
    console.error('[documents/view] unexpected error:', error);
    return errorResponse(GENERIC_MESSAGE, 'internal_error', HTTP_INTERNAL_ERROR);
  }
}

export const POST = withFailedRequestLog('/api/documents/view', handlePost);
