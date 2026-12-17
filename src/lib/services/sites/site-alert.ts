import 'server-only';

import { sendAlert } from '@/lib/monitoring/alert';

import type { NextResponse } from 'next/server';

// Card #756: a 5xx on a money route of the site API raises the same P1
// alert as the public booking routes. Awaited: on Vercel the function is
// frozen once the response is returned. sendAlert times out and logs its own
// failures, so awaiting it cannot break the response.

const HTTP_INTERNAL_SERVER_ERROR = 500;

export async function alertWhenSiteRouteFailed(
  response: NextResponse,
  alert: { eventKey: string; title: string; siteId: string },
): Promise<NextResponse> {
  if (response.status >= HTTP_INTERNAL_SERVER_ERROR) {
    await sendAlert({
      severity: 'P1',
      eventKey: alert.eventKey,
      title: alert.title,
      context: { status: response.status, siteId: alert.siteId },
    });
  }
  return response;
}
