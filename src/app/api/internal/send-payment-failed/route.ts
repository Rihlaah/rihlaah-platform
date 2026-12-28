import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { sendAlert } from '@/lib/monitoring/alert';
import { noteRouteError } from '@/lib/observability/failed-requests/failure-slot';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { verifyAdminSecret } from '@/lib/services/internal/internal-auth';
import { sendPaymentFailedMail } from '@/lib/services/internal/internal-payment-failed-service';
import {
  InternalAuthError,
  InternalConfigError,
  InternalEmailError,
  InternalNotFoundError,
  InternalValidationError,
} from '@/lib/services/internal/internal-service-errors';

import type { NextRequest } from 'next/server';

// Called by the Stripe webhook (card #456, PLAT-233) with
// { bookingId, paymentId: string | null, organizationId: string | null }.

const HTTP_INTERNAL_SERVER_ERROR = 500;

interface PaymentFailedRequestBody {
  bookingId?: string;
  paymentId?: string | null;
  organizationId?: string | null;
}

function reportIfUnhandled(response: NextResponse, bookingId: string | undefined): NextResponse {
  if (response.status >= HTTP_INTERNAL_SERVER_ERROR) {
    void sendAlert({
      severity: 'P3',
      eventKey: 'api.internal.send-payment-failed.unhandled',
      title: 'Unhandled error sending a payment-failed email',
      bookingId,
      context: { status: response.status },
    });
  }
  return response;
}

function mapServiceError(error: unknown): NextResponse {
  noteRouteError(error);
  if (error instanceof InternalConfigError) {
    return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });
  }
  if (error instanceof InternalAuthError) {
    return NextResponse.json({ error: 'Unauthorized: Invalid admin secret' }, { status: 401 });
  }
  if (error instanceof InternalValidationError) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  if (error instanceof InternalNotFoundError) {
    return NextResponse.json({ error: error.message }, { status: 404 });
  }
  if (error instanceof InternalEmailError) {
    console.error('[send-payment-failed] email send failed:', error.details);
    return NextResponse.json({ error: 'Failed to send email' }, { status: 500 });
  }
  return apiError(API_ERRORS.INTERNAL, 500, { error, context: 'send-payment-failed' });
}

async function handlePost(request: NextRequest) {
  let bookingId: string | undefined;
  try {
    verifyAdminSecret(request.headers.get('x-admin-secret'));
    const body = (await request.json()) as PaymentFailedRequestBody;
    bookingId = body.bookingId;
    const outcome = await sendPaymentFailedMail({
      bookingId: body.bookingId ?? '',
      paymentId: body.paymentId ?? null,
      organizationId: body.organizationId ?? null,
    });
    return NextResponse.json({ success: true, outcome });
  } catch (error: unknown) {
    return reportIfUnhandled(mapServiceError(error), bookingId);
  }
}

export const POST = withFailedRequestLog('/api/internal/send-payment-failed', handlePost);
