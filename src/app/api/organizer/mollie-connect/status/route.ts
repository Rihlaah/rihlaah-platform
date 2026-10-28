import { handleMollieConnectRequest } from '@/lib/services/mollie/mollie-connect-http';
import { refreshMollieStatus } from '@/lib/services/mollie/mollie-connect-service';

import type { NextRequest } from 'next/server';

// Refreshes the onboarding and method statuses from Mollie, stores them and
// returns the public connection fields for the Mijn organisatie section.
export function GET(req: NextRequest) {
  return handleMollieConnectRequest(req, 'status', refreshMollieStatus);
}
