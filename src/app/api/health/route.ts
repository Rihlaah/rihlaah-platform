// Minimal health check endpoint for smoke tests and CI.
// Phase 4 TODO: Add database connectivity check.
import { NextResponse } from 'next/server';

import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';

async function handleGet() {
  return NextResponse.json({ status: 'ok' }, { status: 200 });
}

export const GET = withFailedRequestLog('/api/health', handleGet);
