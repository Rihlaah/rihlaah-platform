import { NextResponse } from 'next/server';

import { validateBodyInRequestLanguage } from '@/lib/helpers/api-validation';
import { hasLoadTestBypass } from '@/lib/helpers/loadtest-bypass';
import { consumeSharedRateLimit } from '@/lib/helpers/shared-rate-limit';
import { sendAlert } from '@/lib/monitoring/alert';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { processCheckout } from '@/lib/services/booking/booking-checkout-service';
import { ensureBookingDomainsLoaded } from '@/lib/services/booking/booking-domain-loader';
import {
  getRequestBookingErrors,
  type RequestBookingErrors,
} from '@/lib/services/booking/request-booking-errors';
import { bookingHostFromHeaders } from '@/lib/utils/booking-domain-utils';
import { checkoutSchema } from '@/lib/validations';

import type { NextRequest } from 'next/server';

const HTTP_INTERNAL_SERVER_ERROR = 500;
const CHECKOUT_LIMIT = 10;
const CHECKOUT_WINDOW_SECONDS = 15 * 60;

// Card #297 (PLAT-607): one counter shared by every instance (Postgres).
async function refuseWhenRateLimited(
  req: NextRequest,
  errors: RequestBookingErrors,
): Promise<NextResponse | null> {
  if (hasLoadTestBypass(req.headers)) {
    return null;
  }
  const decision = await consumeSharedRateLimit({
    bucket: 'checkout',
    clientIp: req.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown',
    limit: CHECKOUT_LIMIT,
    windowSeconds: CHECKOUT_WINDOW_SECONDS,
  });
  return decision.allowed ? null : errors.rateLimited(decision.retryAfterSeconds);
}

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

async function handlePost(
  req: NextRequest,
  { params }: { params: Promise<{ bookingId: string }> },
): Promise<NextResponse> {
  const errors = await getRequestBookingErrors();
  let bookingId: string | undefined;
  try {
    const rateLimited = await refuseWhenRateLimited(req, errors);
    if (rateLimited) {
      return rateLimited;
    }

    ({ bookingId } = await params);
    const body = await req.json();
    const validation = await validateBodyInRequestLanguage(checkoutSchema, body);
    if (!validation.success) {
      return validation.response;
    }

    if (!bookingId) {
      return errors.codeResponse('BOOKING_NOT_FOUND');
    }

    // Bookings made on a booking host must return there after Stripe; bookings
    // made on the legacy app.../book/... URLs keep the app host. The Origin
    // header outranks Host so a partner's reverse-proxied domain (where Host
    // names our proxy target) still gets its own branded return URLs.
    await ensureBookingDomainsLoaded();
    const bookingHost = bookingHostFromHeaders(req.headers.get('origin'), req.headers.get('host'));
    const result = await processCheckout({
      bookingId,
      paymentMethod: validation.data.payment_method,
      baseUrl: process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin,
      bookingHost,
      fallbackBookingHost: bookingHostFromHeaders(null, req.headers.get('host')),
      language: errors.locale,
    });

    return NextResponse.json(result);
  } catch (error) {
    return await reportIfUnhandled(
      errors.mapError(error, 'booking/checkout', bookingId),
      bookingId,
    );
  }
}

export const POST = withFailedRequestLog('/api/booking/[bookingId]/checkout', handlePost);
