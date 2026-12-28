import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { sendBookingCancellationEmail } from '@/lib/services/booking/cancellation-email-service';
import { verifyAdminSecret } from '@/lib/services/internal/internal-auth';
import {
  InternalAuthError,
  InternalConfigError,
} from '@/lib/services/internal/internal-service-errors';

import type { RefundDetails } from '@/emails/BookingCancellationEmail';
import type { NextRequest } from 'next/server';

const HTTP_BAD_REQUEST = 400;
const HTTP_UNAUTHORIZED = 401;
const HTTP_INTERNAL_SERVER_ERROR = 500;

function toAmount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0;
}

function parseRefundDetails(raw: unknown): RefundDetails {
  const source = (raw ?? {}) as Record<string, unknown>;
  return {
    total: toAmount(source.total),
    stripe: toAmount(source.stripe),
    cash: toAmount(source.cash),
    pending: source.pending === true,
  };
}

function mapAuthError(error: unknown): NextResponse | null {
  if (error instanceof InternalConfigError) {
    return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });
  }
  if (error instanceof InternalAuthError) {
    return NextResponse.json(
      { error: 'Unauthorized: Invalid admin secret' },
      { status: HTTP_UNAUTHORIZED },
    );
  }
  return null;
}

// Called by the cancel-booking edge function once a cancellation is final, so
// the customer gets exactly one cancellation mail no matter who cancelled.
async function handlePost(request: NextRequest) {
  try {
    verifyAdminSecret(request.headers.get('x-admin-secret'));
    const body = await request.json();
    if (typeof body?.bookingId !== 'string' || !body.bookingId) {
      return NextResponse.json(
        { error: 'Missing required field: bookingId' },
        { status: HTTP_BAD_REQUEST },
      );
    }
    const result = await sendBookingCancellationEmail({
      bookingId: body.bookingId,
      refundDetails: parseRefundDetails(body.refundDetails),
    });
    if (!result.success) {
      console.error('[send-booking-cancellation] not sent:', result.message);
      return NextResponse.json({ success: false }, { status: HTTP_INTERNAL_SERVER_ERROR });
    }
    return NextResponse.json({ success: true, message: result.message });
  } catch (error: unknown) {
    return (
      mapAuthError(error) ??
      apiError(API_ERRORS.INTERNAL, HTTP_INTERNAL_SERVER_ERROR, {
        error,
        context: 'send-booking-cancellation',
      })
    );
  }
}

export const POST = withFailedRequestLog('/api/internal/send-booking-cancellation', handlePost);
