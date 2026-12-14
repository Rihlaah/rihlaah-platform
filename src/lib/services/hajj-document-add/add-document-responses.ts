import { NextResponse } from 'next/server';

import { rateLimitedResponse } from '@/lib/helpers/shared-rate-limit';
import { dutchText } from '@/lib/i18n/dutch-text';

import type { AddDocumentOutcome } from './add-document-types';
import type { Translate } from '@/lib/i18n/translate';

// Card #683: the answers of "Document toevoegen". Uncached, and never more than `{ ok: true }` or a
// short sentence in the language of the request (`translate` reads `hajj.api.document`; Dutch
// without one): no path, no draft id, no object id. The text of a refused file comes from the
// Nusuk rules and is passed on as it is.

const NO_STORE = { 'Cache-Control': 'no-store' };
const HTTP_CREATED = 201;
const HTTP_CONFLICT = 409;
const HTTP_UNPROCESSABLE = 422;
const HTTP_INTERNAL_ERROR = 500;

type RefusalKind = Exclude<AddDocumentOutcome['kind'], 'added' | 'rate_limited' | 'invalid_file'>;

const DUTCH = dutchText('hajj.api.document');

const REFUSALS: Record<RefusalKind, { status: number; code: string; messageKey: string }> = {
  invalid_request: {
    status: HTTP_UNPROCESSABLE,
    code: 'INVALID_REQUEST',
    messageKey: 'invalidRequest',
  },
  not_requested: { status: HTTP_UNPROCESSABLE, code: 'NOT_REQUESTED', messageKey: 'notRequested' },
  already_present: { status: HTTP_CONFLICT, code: 'ALREADY_PRESENT', messageKey: 'alreadyPresent' },
  lost_race: { status: HTTP_CONFLICT, code: 'ALREADY_PRESENT', messageKey: 'alreadyPresent' },
  storage_failed: {
    status: HTTP_INTERNAL_ERROR,
    code: 'STORAGE_FAILED',
    messageKey: 'storageFailed',
  },
};

function json(body: unknown, status: number): NextResponse {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

export function addDocumentResponse(
  outcome: AddDocumentOutcome,
  translate: Translate = DUTCH,
): NextResponse {
  if (outcome.kind === 'added') {
    return json({ ok: true }, HTTP_CREATED);
  }
  if (outcome.kind === 'rate_limited') {
    const response = rateLimitedResponse(outcome.retryAfterSeconds);
    response.headers.set('Cache-Control', 'no-store');
    return response;
  }
  if (outcome.kind === 'invalid_file') {
    return json({ code: 'INVALID_FILE', error: outcome.message }, HTTP_UNPROCESSABLE);
  }
  const refusal = REFUSALS[outcome.kind];
  return json({ code: refusal.code, error: translate(refusal.messageKey) }, refusal.status);
}
