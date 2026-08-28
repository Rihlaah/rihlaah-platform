import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { verifyAdminSecret } from '@/lib/services/internal/internal-auth';
import { sendPaymentReminder } from '@/lib/services/internal/internal-payment-reminder-service';
import {
  InternalAuthError,
  InternalConfigError,
  InternalEmailError,
  InternalNotFoundError,
  InternalPaymentLinkError,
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
  if (error instanceof InternalPaymentLinkError) {
    return NextResponse.json({ error: 'Failed to resolve payment link' }, { status: 500 });
  }
  if (error instanceof InternalEmailError) {
    console.error('[send-payment-reminder] email send failed:', error.details);
    return NextResponse.json({ error: 'Failed to send email' }, { status: 500 });
  }
  return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'send-payment-reminder' });
}

export async function POST(request: NextRequest) {
  try {
    verifyAdminSecret(request.headers.get('x-admin-secret'));

    const body = await request.json();

    const result = await sendPaymentReminder({
      bookingId: body.bookingId,
      customerEmail: body.customerEmail,
      customerName: body.customerName,
      bookingNumber: body.bookingNumber,
      tripName: body.tripName,
      startDate: body.startDate,
      outstandingBalance: body.outstandingBalance,
      organizationId: body.organizationId,
    });

    return NextResponse.json({
      success: true,
      message: 'Payment reminder email sent successfully',
      email: result.email,
    });
  } catch (error: unknown) {
    return mapServiceError(error);
  }
}
