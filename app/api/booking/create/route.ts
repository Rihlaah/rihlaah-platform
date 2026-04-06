import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { validateBody } from '@/lib/helpers/api-validation';
import { rateLimit } from '@/lib/helpers/rate-limit';
import {
  BookingNotFoundError,
  BookingRpcError,
  BookingValidationError,
  createBooking,
} from '@/lib/services/booking/booking-creation-service';
import { createBookingSchema } from '@/lib/validations';

import type { NextRequest } from 'next/server';

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown';
    const { success } = rateLimit(`booking-create:${ip}`, 20, 15 * 60 * 1000);
    if (!success) {
      return apiError(API_ERRORS.RATE_LIMITED, 429);
    }

    const body = await req.json();
    const validation = validateBody(createBookingSchema, body);
    if (!validation.success) {
      return validation.response;
    }

    const booking = await createBooking({ input: validation.data });

    return NextResponse.json({
      success: true,
      booking: {
        id: booking.booking_id,
        booking_number: booking.booking_number,
        created_at: booking.created_at,
        payment_status: booking.payment_status,
        booking_status: booking.booking_status,
        version: booking.version,
      },
    });
  } catch (error) {
    if (error instanceof BookingValidationError) {
      return apiError(error.message, 400);
    }
    if (error instanceof BookingNotFoundError) {
      return apiError(error.message, 404);
    }
    if (error instanceof BookingRpcError) {
      const message = translateRpcError(error.message);
      return apiError(message, 500, error, 'booking/create');
    }
    return apiError(API_ERRORS.INTERNAL, 500, error, 'booking/create');
  }
}

function translateRpcError(message: string): string {
  if (message.includes('DISCOUNT_LIMIT_REACHED')) {
    return 'Het limiet voor deze kortingscode is bereikt.';
  }
  return message || 'Failed to create booking';
}
