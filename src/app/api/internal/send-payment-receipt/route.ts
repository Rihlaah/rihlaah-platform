import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { verifyAdminSecret } from '@/lib/services/internal/internal-auth';
import { sendPaymentReceipt } from '@/lib/services/internal/internal-payment-receipt-service';
import {
  InternalAuthError,
  InternalConfigError,
  InternalEmailError,
  InternalNotFoundError,
  InternalValidationError,
} from '@/lib/services/internal/internal-service-errors';

import type { NextRequest } from 'next/server';

function mapServiceError(error: unknown): NextResponse {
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
    console.error('[send-payment-receipt] email send failed:', error.details);
    return NextResponse.json({ error: 'Failed to send email' }, { status: 500 });
  }
  return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'send-payment-receipt' });
}

export async function POST(request: NextRequest) {
  try {
    verifyAdminSecret(request.headers.get('x-admin-secret'));

    const body = await request.json();
    const { bookingId, paymentAmount, paymentMethod, organizationId } = body;

    if (!bookingId || !paymentAmount || !paymentMethod || !organizationId) {
      return NextResponse.json(
        {
          error:
            'Missing required fields: bookingId, paymentAmount, paymentMethod, and organizationId are required',
        },
        { status: 400 },
      );
    }

    const result = await sendPaymentReceipt({
      bookingId,
      paymentAmount,
      paymentMethod,
      organizationId,
    });

    return NextResponse.json({
      success: true,
      message: result.message,
    });
  } catch (error: unknown) {
    return mapServiceError(error);
  }
}
