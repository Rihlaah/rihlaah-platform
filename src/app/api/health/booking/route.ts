import { NextResponse } from 'next/server';

import { isTableReachable } from '@/lib/monitoring/health-check';

const BOOKING_TABLE = 'bookings';
const HTTP_SERVICE_UNAVAILABLE = 503;

// Health check for the public booking flow (card #156). Confirms the DB
// connection is alive via a cheap read against a known table — no row data
// is ever returned. Exempt from auth (see PUBLIC_PATHS in src/middleware.ts)
// so an external uptime monitor can poll it unauthenticated.
export async function GET() {
  const ok = await isTableReachable(BOOKING_TABLE);
  return NextResponse.json(
    { status: ok ? 'ok' : 'error' },
    { status: ok ? 200 : HTTP_SERVICE_UNAVAILABLE, headers: { 'Cache-Control': 'no-store' } },
  );
}
