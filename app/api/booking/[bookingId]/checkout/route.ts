import { NextResponse } from 'next/server';

import Stripe from 'stripe';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { validateBody } from '@/lib/helpers/api-validation';
import { rateLimit } from '@/lib/helpers/rate-limit';
import { CheckoutValidationError, processCheckout } from '@/lib/services/payment/checkout-service';
import { checkoutSchema } from '@/lib/validations';

import type { NextRequest } from 'next/server';

let stripe: Stripe | null = null;
if (process.env.STRIPE_SECRET_KEY) {
  stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
    apiVersion: '2025-11-17.clover',
  });
}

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
    if (!stripe) {
      return apiError(API_ERRORS.CONFIG, 500);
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

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin;
    const result = await processCheckout({
      bookingId,
      paymentMethod: validation.data.payment_method,
      baseUrl,
      stripe,
    });

    return NextResponse.json({ url: result.url, session_id: result.sessionId });
  } catch (error) {
    if (error instanceof CheckoutValidationError) {
      return apiError(error.message, error.statusCode);
    }
    return apiError(API_ERRORS.INTERNAL, 500, error, 'booking/checkout');
  }
}
