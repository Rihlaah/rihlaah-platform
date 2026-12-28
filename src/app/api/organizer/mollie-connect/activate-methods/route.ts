import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { handleMollieConnectRequest } from '@/lib/services/mollie/mollie-connect-http';
import { activateMollieMethods } from '@/lib/services/mollie/mollie-connect-service';

import type { NextRequest } from 'next/server';

// Enables iDEAL, Bancontact and creditcard on the connected Mollie profile
// and returns the method statuses Mollie reports afterwards.
function handlePost(req: NextRequest) {
  return handleMollieConnectRequest(req, 'activate-methods', activateMollieMethods);
}

export const POST = withFailedRequestLog(
  '/api/organizer/mollie-connect/activate-methods',
  handlePost,
);
