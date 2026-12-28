import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { handleMollieConnectRequest } from '@/lib/services/mollie/mollie-connect-http';
import { disconnectMollie } from '@/lib/services/mollie/mollie-connect-service';

import type { NextRequest } from 'next/server';

// Revokes the organization's Mollie refresh token and clears the connection.
function handlePost(req: NextRequest) {
  return handleMollieConnectRequest(req, 'disconnect', disconnectMollie);
}

export const POST = withFailedRequestLog('/api/organizer/mollie-connect/disconnect', handlePost);
