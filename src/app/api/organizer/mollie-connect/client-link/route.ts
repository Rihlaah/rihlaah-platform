import { handleMollieConnectRequest } from '@/lib/services/mollie/mollie-connect-http';
import { startClientLinkConnect } from '@/lib/services/mollie/mollie-connect-service';

import type { NextRequest } from 'next/server';

// Starts "Maak Mollie-account aan": creates a Mollie Client Link pre-filled
// with the organiser and company, and returns it with the OAuth parameters
// appended so the signup ends at our callback.
export function POST(req: NextRequest) {
  return handleMollieConnectRequest(req, 'client-link', startClientLinkConnect);
}
