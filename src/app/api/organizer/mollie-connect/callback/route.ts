import { NextResponse } from 'next/server';

import { sendAlert } from '@/lib/monitoring/alert';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { completeMollieCallback } from '@/lib/services/mollie/mollie-callback-service';
import { MollieCallbackError } from '@/lib/services/mollie/mollie-connect-errors';
import { createSupabaseServerClient } from '@/lib/supabase/server';

import type { NextRequest } from 'next/server';

// Mollie sends the organiser's browser here at the end of both connect flows.
// The answer is always a redirect back to Mijn organisatie: `?mollie=connected`
// or `?mollie=error&reason=<short code>` — details stay in logs and alerts.

const MIJN_ORGANISATIE_PATH = '/dashboard/organisator/mijn-organisatie';
const HTTP_FOUND = 302;

function redirectToDashboard(req: NextRequest, query: string): NextResponse {
  const base = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin;
  return NextResponse.redirect(`${base}${MIJN_ORGANISATIE_PATH}?${query}`, HTTP_FOUND);
}

async function readCookieUserId(): Promise<string | null> {
  try {
    const client = await createSupabaseServerClient();
    const {
      data: { user },
    } = await client.auth.getUser();
    return user?.id ?? null;
  } catch {
    return null;
  }
}

function reportCallbackFailure(reason: string, error: unknown): void {
  const cause = error instanceof MollieCallbackError ? error.cause : error;
  const detail = cause instanceof Error ? `: ${cause.message}` : '';
  console.error(`[mollie-connect/callback] failed (${reason})${detail}`, cause ?? '');
  if (reason === 'denied') {
    return;
  }
  void sendAlert({
    severity: 'P2',
    eventKey: 'api.organizer.mollie-connect.callback.failed',
    title: `Mollie connect callback failed: ${reason}`,
    context: { reason, error: cause instanceof Error ? cause.message : undefined },
  });
}

async function handleGet(req: NextRequest) {
  const query = req.nextUrl.searchParams;
  try {
    await completeMollieCallback({
      code: query.get('code'),
      state: query.get('state'),
      error: query.get('error'),
      cookieUserId: await readCookieUserId(),
    });
    return redirectToDashboard(req, 'mollie=connected');
  } catch (error) {
    const reason = error instanceof MollieCallbackError ? error.reason : 'internal';
    reportCallbackFailure(reason, error);
    return redirectToDashboard(req, `mollie=error&reason=${encodeURIComponent(reason)}`);
  }
}

export const GET = withFailedRequestLog('/api/organizer/mollie-connect/callback', handleGet);
