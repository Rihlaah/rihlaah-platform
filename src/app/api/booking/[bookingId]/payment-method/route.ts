import { NextResponse } from 'next/server';

import { validateBodyInRequestLanguage } from '@/lib/helpers/api-validation';
import { rateLimit } from '@/lib/helpers/rate-limit';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { updateBookingPaymentProvider } from '@/lib/services/booking/booking-payment-method-service';
import { getRequestBookingErrors } from '@/lib/services/booking/request-booking-errors';
import { updatePaymentMethodSchema } from '@/lib/validations';

import type { NextRequest } from 'next/server';

// Card #270: the booking-failed retry page switches a still-unpaid booking's
// payment method before re-invoking POST /checkout, which reads the stored
// payment_provider column. Same rate-limit budget as /checkout — this sits
// on the same public, unauthenticated, bookingId-is-the-only-key flow.
async function handlePatch(
  req: NextRequest,
  { params }: { params: Promise<{ bookingId: string }> },
): Promise<NextResponse> {
  const errors = await getRequestBookingErrors();
  try {
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown';
    const { success } = rateLimit(`payment-method:${ip}`, 10, 15 * 60 * 1000);
    if (!success) {
      return errors.codeResponse('RATE_LIMITED');
    }

    const { bookingId } = await params;
    const body = await req.json();
    const validation = await validateBodyInRequestLanguage(updatePaymentMethodSchema, body);
    if (!validation.success) {
      return validation.response;
    }

    await updateBookingPaymentProvider(bookingId, validation.data.payment_provider);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errors.mapError(error, 'booking/payment-method');
  }
}

export const PATCH = withFailedRequestLog('/api/booking/[bookingId]/payment-method', handlePatch);
