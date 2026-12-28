import { NextResponse } from 'next/server';

import { noteRouteError } from '@/lib/observability/failed-requests/failure-slot';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { PENDING_BOOKING_COOKIE } from '@/lib/services/booking/pending-booking-cookie';
import { discardPendingBooking } from '@/lib/services/booking/pending-booking-service';
import { getRequestBookingErrors } from '@/lib/services/booking/request-booking-errors';

import type { Translate } from '@/lib/i18n/translate';
import type { NextRequest } from 'next/server';

// "Nieuwe boeking starten" on the pending-booking notice (card #452): cancels
// the unpaid pending booking named by this browser's signed cookie and forgets
// it. The booking id never comes from the request body.

const HTTP_CONFLICT = 409;
const HTTP_INTERNAL_SERVER_ERROR = 500;

// Card #703: the sentences come from the catalog, in the language of the request.
function paymentInProgress(translate: Translate) {
  return {
    code: 'BOOKING_PAYMENT_IN_PROGRESS',
    error: translate('public.apiMessages.paymentInProgress'),
  };
}

function genericError(translate: Translate) {
  return { code: 'INTERNAL_ERROR', error: translate('bookings.apiErrors.INTERNAL') };
}

function withoutPendingCookie(response: NextResponse): NextResponse {
  response.cookies.delete(PENDING_BOOKING_COOKIE);
  return response;
}

async function handlePost(req: NextRequest): Promise<NextResponse> {
  const { translate } = await getRequestBookingErrors();
  try {
    const outcome = await discardPendingBooking(req.cookies.get(PENDING_BOOKING_COOKIE)?.value);
    if (outcome === 'payment_in_progress') {
      return NextResponse.json(paymentInProgress(translate), { status: HTTP_CONFLICT });
    }
    return withoutPendingCookie(NextResponse.json({ discarded: outcome === 'cancelled' }));
  } catch (error) {
    noteRouteError(error);
    console.error('[booking/pending/discard] failed', {
      message: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(genericError(translate), { status: HTTP_INTERNAL_SERVER_ERROR });
  }
}

export const POST = withFailedRequestLog('/api/booking/pending/discard', handlePost);
