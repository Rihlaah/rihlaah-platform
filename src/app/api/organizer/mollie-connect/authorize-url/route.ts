import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { handleMollieConnectRequest } from '@/lib/services/mollie/mollie-connect-http';
import { startOAuthConnect } from '@/lib/services/mollie/mollie-connect-service';

import type { NextRequest } from 'next/server';

// Starts "Koppel bestaand Mollie-account": returns the Mollie authorize URL
// with a fresh single-use state; the page redirects the browser to it.
function handleGet(req: NextRequest) {
  return handleMollieConnectRequest(req, 'authorize-url', startOAuthConnect);
}

export const GET = withFailedRequestLog('/api/organizer/mollie-connect/authorize-url', handleGet);
