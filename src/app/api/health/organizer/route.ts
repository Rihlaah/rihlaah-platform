import { NextResponse } from 'next/server';

import { isTableReachable } from '@/lib/monitoring/health-check';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';

const ORGANIZER_TABLE = 'organizations';
const HTTP_SERVICE_UNAVAILABLE = 503;

// Health check for the organizer dashboard critical path (card #156).
// Confirms the DB connection is alive via a cheap read against a known
// table — no row data is ever returned. Exempt from auth (see PUBLIC_PATHS
// in src/proxy.ts) so an external uptime monitor can poll it
// unauthenticated.
async function handleGet() {
  const ok = await isTableReachable(ORGANIZER_TABLE);
  return NextResponse.json(
    { status: ok ? 'ok' : 'error' },
    { status: ok ? 200 : HTTP_SERVICE_UNAVAILABLE, headers: { 'Cache-Control': 'no-store' } },
  );
}

export const GET = withFailedRequestLog('/api/health/organizer', handleGet);
