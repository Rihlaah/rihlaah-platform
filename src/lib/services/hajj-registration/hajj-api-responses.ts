import 'server-only';

import { NextResponse } from 'next/server';

import { hasLoadTestBypass } from '@/lib/helpers/loadtest-bypass';
import { consumeSharedRateLimit, rateLimitedResponse } from '@/lib/helpers/shared-rate-limit';

import type { NextRequest } from 'next/server';

// Card #683: the answers of the public Hajj API. Every body is `{ code, error }` with a generic
// Dutch sentence; internal errors are only logged.

export type HajjApiErrorCode =
  'NOT_FOUND' | 'CLOSED' | 'INVALID' | 'DRAFT_EXPIRED' | 'DUPLICATE' | 'INTERNAL';

// Decision #28 (hajj-contract.md §3): the exact wording of the duplicate message.
export const HAJJ_DUPLICATE_MESSAGE =
  'U heeft zich al geregistreerd. Wilt u uw registratie wijzigen? Neem dan contact met ons op.';

const RESPONSES: Record<HajjApiErrorCode, { status: number; message: string }> = {
  NOT_FOUND: { status: 404, message: 'Deze hadj-aanmelding bestaat niet (meer).' },
  CLOSED: { status: 422, message: 'De vooraanmelding is op dit moment niet geopend.' },
  INVALID: {
    status: 422,
    message: 'Niet alle gegevens zijn goed ingevuld. Controleer het formulier.',
  },
  DRAFT_EXPIRED: {
    status: 422,
    message:
      'Uw foto’s zijn niet meer bij ons bekend. Voeg de foto’s opnieuw toe en probeer het nog eens.',
  },
  DUPLICATE: { status: 409, message: HAJJ_DUPLICATE_MESSAGE },
  INTERNAL: { status: 500, message: 'Er is iets misgegaan. Probeer het later opnieuw.' },
};

const RATE_LIMIT_WINDOW_SECONDS = 900; // 15 minutes

export function hajjApiError(
  code: HajjApiErrorCode,
  extra?: { message?: string; fields?: Record<string, string> },
): NextResponse {
  const { status, message } = RESPONSES[code];
  return NextResponse.json(
    { code, error: extra?.message ?? message, ...(extra?.fields ? { fields: extra.fields } : {}) },
    { status },
  );
}

/** Logs the cause server-side and answers the generic 500. */
export function hajjInternalError(context: string, error: unknown): NextResponse {
  console.error(`[hajj-api] ${context}`, error);
  return hajjApiError('INTERNAL');
}

function clientIpOf(req: NextRequest): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
}

/** Per IP per 15 minutes, shared by every instance (bucket names `hajj-*`). */
export async function refuseWhenHajjRateLimited(
  req: NextRequest,
  bucket: string,
  limit: number,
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
  return decision.allowed ? null : rateLimitedResponse(decision.retryAfterSeconds);
}

export async function readJsonBody(req: NextRequest): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return null;
  }
}
