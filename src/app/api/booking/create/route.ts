import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { validateBody } from '@/lib/helpers/api-validation';
import { hasLoadTestBypass } from '@/lib/helpers/loadtest-bypass';
import { rateLimit } from '@/lib/helpers/rate-limit';
import { sendAlert } from '@/lib/monitoring/alert';
import { createBooking } from '@/lib/services/booking/booking-create-service';
import { mapBookingErrorToResponse } from '@/lib/services/booking/booking-error-mapper';
import { assertNoOpenBookingForEmail } from '@/lib/services/booking/open-booking-guard';
import { createBookingSchema } from '@/lib/validations';

import type { NextRequest } from 'next/server';

const HTTP_INTERNAL_SERVER_ERROR = 500;

function extractClientIp(req: NextRequest): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown';
}

function reportIfUnhandled(response: NextResponse): NextResponse {
  if (response.status >= HTTP_INTERNAL_SERVER_ERROR) {
    void sendAlert({
      severity: 'P1',
      eventKey: 'api.booking.create.unhandled',
      title: 'Unhandled error creating a booking',
      context: { status: response.status },
    });
  }
  return response;
}

export async function POST(req: NextRequest) {
  try {
    if (!hasLoadTestBypass(req.headers)) {
      const { success } = rateLimit(`booking-create:${extractClientIp(req)}`, 20, 15 * 60 * 1000);
      if (!success) {
        return apiError(API_ERRORS.RATE_LIMITED, 429);
      }
    }

    const body = await req.json();
    const validation = validateBody(createBookingSchema, body);
    if (!validation.success) {
      return validation.response;
    }

    const { main_booker: booker } = validation.data;
    await assertNoOpenBookingForEmail({
      organizationId: validation.data.organization_id,
      tripId: validation.data.trip_id,
      email: booker.emailadres || booker.email || '',
    });
    const result = await createBooking(validation.data);
    return NextResponse.json(result);
  } catch (error) {
    return reportIfUnhandled(mapBookingErrorToResponse(error, 'booking/create'));
  }
}
