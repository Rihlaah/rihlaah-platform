import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { validateBody } from '@/lib/helpers/api-validation';
import { hasLoadTestBypass } from '@/lib/helpers/loadtest-bypass';
import { rateLimit } from '@/lib/helpers/rate-limit';
import { sendAlert } from '@/lib/monitoring/alert';
import { processCheckout } from '@/lib/services/booking/booking-checkout-service';
import { mapBookingErrorToResponse } from '@/lib/services/booking/booking-error-mapper';
import { bookingHostFromHeaders } from '@/lib/utils/booking-domain-utils';
import { checkoutSchema } from '@/lib/validations';

import type { NextRequest } from 'next/server';

const HTTP_INTERNAL_SERVER_ERROR = 500;

// Awaited: on Vercel the function is frozen once the response is returned, so a
// fire-and-forget alert never leaves the server.
async function reportIfUnhandled(
  response: NextResponse,
  bookingId: string | undefined,
): Promise<NextResponse> {
  if (response.status >= HTTP_INTERNAL_SERVER_ERROR) {
    await sendAlert({
      severity: 'P1',
      eventKey: 'api.booking.checkout.unhandled',
      title: 'Unhandled error starting booking checkout',
      bookingId,
      context: { status: response.status },
    });
  }
  return response;
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ bookingId: string }> },
): Promise<NextResponse> {
  let bookingId: string | undefined;
  try {
    if (!hasLoadTestBypass(req.headers)) {
      const ip = req.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown';
      const { success } = rateLimit(`checkout:${ip}`, 10, 15 * 60 * 1000);
      if (!success) {
        return apiError(API_ERRORS.RATE_LIMITED, 429);
      }
    }

    ({ bookingId } = await params);
    const body = await req.json();
    const validation = validateBody(checkoutSchema, body);
    if (!validation.success) {
      return validation.response;
    }

    if (!bookingId) {
      return apiError(API_ERRORS.VALIDATION, 400);
    }

    // Bookings made on a booking host must return there after Stripe; bookings
    // made on the legacy app.../book/... URLs keep the app host. The Origin
    // header outranks Host so a partner's reverse-proxied domain (where Host
    // names our proxy target) still gets its own branded return URLs.
    const bookingHost = bookingHostFromHeaders(req.headers.get('origin'), req.headers.get('host'));
    const result = await processCheckout({
      bookingId,
      paymentMethod: validation.data.payment_method,
      baseUrl: process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin,
      bookingHost,
    });

    return NextResponse.json(result);
  } catch (error) {
    return await reportIfUnhandled(
      mapBookingErrorToResponse(error, 'booking/checkout', bookingId),
      bookingId,
    );
  }
}
