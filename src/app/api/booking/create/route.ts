import { NextResponse } from 'next/server';

import { runWithChaosScope } from '@/lib/chaos/chaos-scope';
import { validateBody } from '@/lib/helpers/api-validation';
import { hasLoadTestBypass } from '@/lib/helpers/loadtest-bypass';
import { consumeSharedRateLimit } from '@/lib/helpers/shared-rate-limit';
import { sendAlert } from '@/lib/monitoring/alert';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { createBooking } from '@/lib/services/booking/booking-create-service';
import {
  BOOKING_RESULT_COOKIE,
  BOOKING_RESULT_COOKIE_MAX_AGE_SECONDS,
  buildBookingResultCookieValue,
} from '@/lib/services/booking/booking-result-cookie';
import {
  buildPendingBookingCookieValue,
  PENDING_BOOKING_COOKIE,
  PENDING_BOOKING_COOKIE_MAX_AGE_SECONDS,
} from '@/lib/services/booking/pending-booking-cookie';
import {
  getRequestBookingErrors,
  type RequestBookingErrors,
} from '@/lib/services/booking/request-booking-errors';
import { arePublicPagesOff } from '@/lib/services/sites/public-pages-rule';
import { isUuid } from '@/lib/utils/uuid';
import { createBookingSchema } from '@/lib/validations';

import type { NextRequest } from 'next/server';

const HTTP_INTERNAL_SERVER_ERROR = 500;
const BOOKING_CREATE_LIMIT = 20;
const BOOKING_CREATE_WINDOW_SECONDS = 15 * 60;

function extractClientIp(req: NextRequest): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown';
}

// Awaited: on Vercel the function is frozen once the response is returned, so a
// fire-and-forget alert never leaves the server. sendAlert times out after 10 s
// and logs its own failures, so awaiting it cannot break the response.
async function reportIfUnhandled(response: NextResponse): Promise<NextResponse> {
  if (response.status >= HTTP_INTERNAL_SERVER_ERROR) {
    await sendAlert({
      severity: 'P1',
      eventKey: 'api.booking.create.unhandled',
      title: 'Unhandled error creating a booking',
      context: { status: response.status },
    });
  }
  return response;
}

function withBookingResultCookie(response: NextResponse, bookingId: string): NextResponse {
  response.cookies.set(BOOKING_RESULT_COOKIE, buildBookingResultCookieValue(bookingId), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: BOOKING_RESULT_COOKIE_MAX_AGE_SECONDS,
  });
  return response;
}

// Card #452: lets the booking page offer "Boeking afronden" when the booker
// comes back from the payment page instead of starting a duplicate booking.
function withPendingBookingCookie(
  response: NextResponse,
  booking: { bookingId: string; tripId: string },
): NextResponse {
  const value = buildPendingBookingCookieValue({ ...booking, createdAt: Date.now() });
  response.cookies.set(PENDING_BOOKING_COOKIE, value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: PENDING_BOOKING_COOKIE_MAX_AGE_SECONDS,
  });
  return response;
}

// UC-CHAOS-003: the booking page's key for one set of form values; a retry
// after a lost answer resends it. Anything that is not a UUID is ignored.
function idempotencyKeyOf(req: NextRequest): string | null {
  const key = req.headers.get('idempotency-key');
  return isUuid(key) ? key : null;
}

// Card #297 (PLAT-607): one counter shared by every instance (Postgres).
async function refuseWhenRateLimited(
  req: NextRequest,
  errors: RequestBookingErrors,
): Promise<NextResponse | null> {
  if (hasLoadTestBypass(req.headers)) {
    return null;
  }
  const decision = await consumeSharedRateLimit({
    bucket: 'booking-create',
    clientIp: extractClientIp(req),
    limit: BOOKING_CREATE_LIMIT,
    windowSeconds: BOOKING_CREATE_WINDOW_SECONDS,
  });
  return decision.allowed ? null : errors.rateLimited(decision.retryAfterSeconds);
}

async function handlePost(req: NextRequest) {
  const errors = await getRequestBookingErrors();
  try {
    const rateLimited = await refuseWhenRateLimited(req, errors);
    if (rateLimited) {
      return rateLimited;
    }

    const body = await req.json();
    const validation = validateBody(createBookingSchema, body);
    if (!validation.success) {
      return errors.codeResponse('VALIDATION_FAILED', {
        error: 'invalid booking create body',
        context: 'booking/create',
      });
    }

    // Card #756: the form of the public booking page posts here. An organization whose website
    // runs on the site API has no such page, so this is answered like a trip that does not exist.
    // The gate sits here, not in createBooking: the site API shares that service.
    if (await arePublicPagesOff(validation.data.organization_id)) {
      return errors.codeResponse('TRIP_NOT_BOOKABLE');
    }

    // createBooking checks the request and supersedes the booker's earlier
    // open booking itself, so a refused request changes nothing.
    const result = await runWithChaosScope(
      { organizationId: validation.data.organization_id },
      () => createBooking(validation.data, { idempotencyKey: idempotencyKeyOf(req) }),
    );
    const response = withBookingResultCookie(NextResponse.json(result), result.booking.id);
    return withPendingBookingCookie(response, {
      bookingId: result.booking.id,
      tripId: validation.data.trip_id,
    });
  } catch (error) {
    return await reportIfUnhandled(errors.mapError(error, 'booking/create'));
  }
}

export const POST = withFailedRequestLog('/api/booking/create', handlePost);
