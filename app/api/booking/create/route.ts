import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { validateBody } from '@/lib/helpers/api-validation';
import { rateLimit } from '@/lib/helpers/rate-limit';
import { createBooking } from '@/lib/services/booking/booking-create-service';
import { mapBookingErrorToResponse } from '@/lib/services/booking/booking-error-mapper';
import { createBookingSchema } from '@/lib/validations';

import type { NextRequest } from 'next/server';

function extractClientIp(req: NextRequest): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown';
}

export async function POST(req: NextRequest) {
  try {
    const { success } = rateLimit(`booking-create:${extractClientIp(req)}`, 20, 15 * 60 * 1000);
    if (!success) {
      return apiError(API_ERRORS.RATE_LIMITED, 429);
    }

    const body = await req.json();
    const validation = validateBody(createBookingSchema, body);
    if (!validation.success) {
      return validation.response;
    }

    const result = await createBooking(validation.data);
    return NextResponse.json(result);
  } catch (error) {
    return mapBookingErrorToResponse(error, 'booking/create');
  }
}
