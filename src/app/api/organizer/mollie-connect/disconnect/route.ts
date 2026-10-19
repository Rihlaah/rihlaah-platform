import { handleMollieConnectRequest } from '@/lib/services/mollie/mollie-connect-http';
import { disconnectMollie } from '@/lib/services/mollie/mollie-connect-service';

import type { NextRequest } from 'next/server';

// Revokes the organization's Mollie refresh token and clears the connection.
export function POST(req: NextRequest) {
  return handleMollieConnectRequest(req, 'disconnect', disconnectMollie);
}
