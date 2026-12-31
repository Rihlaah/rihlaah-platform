import 'server-only';

import { NextResponse } from 'next/server';

import { apiErrorCode } from '@/lib/helpers/api-error';
import { hasLoadTestBypass } from '@/lib/helpers/loadtest-bypass';
import { consumeSharedRateLimit } from '@/lib/helpers/shared-rate-limit';
import { dutchText } from '@/lib/i18n/dutch-text';
import { noteRouteError } from '@/lib/observability/failed-requests/failure-slot';

import type { HajjApiLanguage } from './hajj-api-language';
import type { NextRequest } from 'next/server';

// Card #683: the answers of the public Hajj API. Every body is `{ code, error }` with a generic
// sentence in the visitor's language (Dutch for an organisation with its own skin); internal
// errors are only logged.

export type HajjApiErrorCode =
  'NOT_FOUND' | 'CLOSED' | 'INVALID' | 'DRAFT_EXPIRED' | 'DUPLICATE' | 'INTERNAL';

// Set only when the picture itself is refused, which the visitor can fix. Every other failed
// upload is technical and lets the form go out without that photo.
export type HajjApiErrorReason = 'invalid_file';

// Decision #28 (hajj-contract.md §3): the exact wording of the duplicate message.
export const HAJJ_DUPLICATE_MESSAGE = dutchText('hajj.public.api')('duplicate');

const RESPONSES: Record<HajjApiErrorCode, { status: number; messageKey: string }> = {
  NOT_FOUND: { status: 404, messageKey: 'notFound' },
  CLOSED: { status: 422, messageKey: 'closed' },
  INVALID: { status: 422, messageKey: 'invalid' },
  DRAFT_EXPIRED: { status: 422, messageKey: 'draftExpired' },
  DUPLICATE: { status: 409, messageKey: 'duplicate' },
  INTERNAL: { status: 500, messageKey: 'internal' },
};

const RATE_LIMIT_WINDOW_SECONDS = 900; // 15 minutes
const HTTP_BAD_REQUEST = 400;

export async function hajjApiError(
  code: HajjApiErrorCode,
  language: HajjApiLanguage,
  extra?: { message?: string; fields?: Record<string, string>; reason?: HajjApiErrorReason },
): Promise<NextResponse> {
  const { status, messageKey } = RESPONSES[code];
  const translate = await language.translator();
  return NextResponse.json(
    {
      code,
      error: extra?.message ?? translate(`api.${messageKey}`),
      ...(extra?.fields ? { fields: extra.fields } : {}),
      ...(extra?.reason ? { reason: extra.reason } : {}),
    },
    { status },
  );
}

/** The generic 500 for a failed storage of a photo (its own sentence). */
export async function hajjUploadFailedError(language: HajjApiLanguage): Promise<NextResponse> {
  const translate = await language.translator();
  return hajjApiError('INTERNAL', language, { message: translate('api.uploadFailed') });
}

/** 400 for an analytics batch that is not valid. */
export async function hajjInvalidBatchError(language: HajjApiLanguage): Promise<NextResponse> {
  const translate = await language.translator();
  return NextResponse.json(
    { code: 'INVALID', error: translate('api.eventsInvalid') },
    { status: HTTP_BAD_REQUEST },
  );
}

/** 400 for a request the page itself builds (no field of a form to correct). */
export async function hajjInvalidRequestError(language: HajjApiLanguage): Promise<NextResponse> {
  const translate = await language.translator();
  return NextResponse.json(
    { code: 'INVALID', error: translate('api.invalid') },
    { status: HTTP_BAD_REQUEST },
  );
}

/** Logs the cause server-side and answers the generic 500. */
export function hajjInternalError(
  context: string,
  error: unknown,
  language: HajjApiLanguage,
): Promise<NextResponse> {
  console.error(`[hajj-api] ${context}`, error);
  noteRouteError(error);
  return hajjApiError('INTERNAL', language);
}

function clientIpOf(req: NextRequest): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
}

async function rateLimitedAnswer(
  retryAfterSeconds: number,
  language: HajjApiLanguage,
): Promise<NextResponse> {
  const seconds = Math.max(1, Math.ceil(retryAfterSeconds));
  const translate = await language.translator();
  return apiErrorCode('RATE_LIMITED', {
    message: translate('api.rateLimited', { seconds }),
    extra: { retry_after_seconds: seconds },
    headers: { 'Retry-After': String(seconds) },
  });
}

/** Per IP per 15 minutes, shared by every instance (bucket names `hajj-*`). */
export async function refuseWhenHajjRateLimited(
  req: NextRequest,
  language: HajjApiLanguage,
  { bucket, limit }: { bucket: string; limit: number },
): Promise<NextResponse | null> {
  if (hasLoadTestBypass(req.headers)) {
    return null;
  }
  const decision = await consumeSharedRateLimit({
    bucket,
    clientIp: clientIpOf(req),
    limit,
    windowSeconds: RATE_LIMIT_WINDOW_SECONDS,
  });
  return decision.allowed ? null : rateLimitedAnswer(decision.retryAfterSeconds, language);
}

export async function readJsonBody(req: NextRequest): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return null;
  }
}
