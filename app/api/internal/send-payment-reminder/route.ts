import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { validateAdminSecret } from '@/lib/services/internal/admin-secret-validator';
import { sendPaymentReminderEmail } from '@/lib/services/internal/payment-reminder-sender';

import type { NextRequest } from 'next/server';

const REQUIRED_FIELDS = [
  'customerEmail',
  'customerName',
  'bookingNumber',
  'tripName',
  'startDate',
  'organisationId',
] as const;

function validateRequiredFields(body: Record<string, unknown>): string | null {
  const missing = REQUIRED_FIELDS.filter((field) => !body[field]);

  if (missing.length > 0 || typeof body.outstandingBalance !== 'number') {
    return 'Missing required fields: customerEmail, customerName, bookingNumber, tripName, startDate, outstandingBalance, organisationId are required';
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

    const result = await sendPaymentReminderEmail({
      customerEmail: body.customerEmail,
      customerName: body.customerName,
      bookingNumber: body.bookingNumber,
      tripName: body.tripName,
      startDate: body.startDate,
      outstandingBalance: body.outstandingBalance,
      organisationId: body.organisationId,
    });

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      message: 'Payment reminder email sent successfully',
      email: result.email,
    });
  } catch (error) {
    return apiError(API_ERRORS.INTERNAL, 500, error, 'send-payment-reminder');
  }
}
