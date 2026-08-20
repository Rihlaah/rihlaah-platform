import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { validateBody } from '@/lib/helpers/api-validation';
import { rateLimit } from '@/lib/helpers/rate-limit';
import { processCheckout } from '@/lib/services/booking/booking-checkout-service';
import { mapBookingErrorToResponse } from '@/lib/services/booking/booking-error-mapper';
import { bookingBaseUrlFor } from '@/lib/utils/booking-domain-utils';
import { checkoutSchema } from '@/lib/validations';

import type { NextRequest } from 'next/server';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ bookingId: string }> },
): Promise<NextResponse> {
  try {
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown';
    const { success } = rateLimit(`checkout:${ip}`, 10, 15 * 60 * 1000);
    if (!success) {
      return apiError(API_ERRORS.RATE_LIMITED, 429);
    }

    const { bookingId } = await params;
    const body = await req.json();
    const validation = validateBody(checkoutSchema, body);
    if (!validation.success) {
      return validation.response;
    }

    if (!bookingId) {
      return apiError(API_ERRORS.VALIDATION, 400);
    }

    // Bookings made on a booking host must return there after Stripe;
    // bookings made on the legacy app.../book/... URLs keep the app host.
    const baseUrl =
      bookingBaseUrlFor(req.headers.get('host')) ??
      (process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin);
    const result = await processCheckout({
      bookingId,
      paymentMethod: validation.data.payment_method,
      baseUrl,
    });

    return NextResponse.json(result);
  } catch (error) {
    return mapBookingErrorToResponse(error, 'booking/checkout');
  }
}
