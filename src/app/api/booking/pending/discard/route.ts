import { NextResponse } from 'next/server';

import { PENDING_BOOKING_COOKIE } from '@/lib/services/booking/pending-booking-cookie';
import { discardPendingBooking } from '@/lib/services/booking/pending-booking-service';

import type { NextRequest } from 'next/server';

// "Nieuwe boeking starten" on the pending-booking notice (card #452): cancels
// the unpaid pending booking named by this browser's signed cookie and forgets
// it. The booking id never comes from the request body.

const HTTP_CONFLICT = 409;
const HTTP_INTERNAL_SERVER_ERROR = 500;

const PAYMENT_IN_PROGRESS = {
  code: 'BOOKING_PAYMENT_IN_PROGRESS',
  error: 'Voor deze boeking loopt al een betaling. Neem contact op met de reisorganisatie.',
};
const GENERIC_ERROR = {
  code: 'INTERNAL_ERROR',
  error: 'Er is een fout opgetreden. Probeer het later opnieuw.',
};

function withoutPendingCookie(response: NextResponse): NextResponse {
  response.cookies.delete(PENDING_BOOKING_COOKIE);
  return response;
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const outcome = await discardPendingBooking(req.cookies.get(PENDING_BOOKING_COOKIE)?.value);
    if (outcome === 'payment_in_progress') {
      return NextResponse.json(PAYMENT_IN_PROGRESS, { status: HTTP_CONFLICT });
    }
    return withoutPendingCookie(NextResponse.json({ discarded: outcome === 'cancelled' }));
  } catch (error) {
    console.error('[booking/pending/discard] failed', {
      message: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(GENERIC_ERROR, { status: HTTP_INTERNAL_SERVER_ERROR });
  }
}
