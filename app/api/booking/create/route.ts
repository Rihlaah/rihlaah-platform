import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { validateBody } from '@/lib/helpers/api-validation';
import { rateLimit } from '@/lib/helpers/rate-limit';
import {
  BookingNotFoundError,
  BookingValidationError,
  createBooking,
} from '@/lib/services/booking/creation/booking-creation-orchestrator';
import { createBookingSchema } from '@/lib/validations';

import type { CreateBookingInput } from '@/lib/validations';
import type { NextRequest } from 'next/server';

function extractClientIp(req: NextRequest): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown';
}

function mapValidationToInput(data: CreateBookingInput) {
  return {
    tripId: data.trip_id,
    organisationId: data.organisation_id,
    mainBooker: data.main_booker,
    travelers: data.travelers || null,
    roomSelection: data.room_selection,
    extrasSelection: data.extras_selection || null,
    calculatedAmounts: data.calculated_amounts,
    paymentMethod: data.payment_method,
    paymentProvider: data.payment_provider || null,
    pilgrimsCount: data.pilgrims_count,
    discountCodeId: data.discount_code_id || null,
    discountAmount: data.discount_amount || 0,
  };
}

function handleBookingError(error: unknown) {
  if (error instanceof BookingValidationError) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  if (error instanceof BookingNotFoundError) {
    return NextResponse.json({ error: error.message }, { status: 404 });
  }
  return apiError(API_ERRORS.INTERNAL, 500, error, 'booking/create');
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

    const result = await createBooking(mapValidationToInput(validation.data));
    return NextResponse.json({ success: true, booking: result });
  } catch (error) {
    return handleBookingError(error);
  }
}
