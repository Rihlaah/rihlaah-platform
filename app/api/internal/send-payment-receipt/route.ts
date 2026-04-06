import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { validateAdminSecret } from '@/lib/services/internal/admin-secret-validator';
import { sendPaymentReceipt } from '@/lib/services/internal/payment-receipt-sender';

import type { NextRequest } from 'next/server';

function validateRequiredFields(body: Record<string, unknown>): string | null {
  if (!body.bookingId || !body.paymentAmount || !body.paymentMethod || !body.organisationId) {
    return 'Missing required fields: bookingId, paymentAmount, paymentMethod, and organisationId are required';
  }
  return null;
}

export async function POST(request: NextRequest) {
  try {
    const auth = validateAdminSecret(request.headers.get('x-admin-secret'));
    if (!auth.authorized) {
      return auth.errorResponse;
    }

    const body = await request.json();
    const validationError = validateRequiredFields(body);
    if (validationError) {
      return NextResponse.json({ error: validationError }, { status: 400 });
    }

    const result = await sendPaymentReceipt({
      bookingId: body.bookingId,
      paymentAmount: body.paymentAmount,
      paymentMethod: body.paymentMethod,
      organisationId: body.organisationId,
    });

    if (!result.success) {
      const status = result.error?.includes('not found') ? 404 : 500;
      return NextResponse.json({ error: result.error }, { status });
    }

    return NextResponse.json({
      success: true,
      message: 'Payment receipt email sent successfully',
    });
  } catch (error) {
    return apiError(API_ERRORS.INTERNAL, 500, error, 'send-payment-receipt');
  }
}
