import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { validateAdminSecret } from '@/lib/services/internal/admin-secret-validator';
import { sendBookingConfirmation } from '@/lib/services/internal/booking-confirmation-sender';

import type { NextRequest } from 'next/server';

function validateRequiredFields(body: Record<string, unknown>): string | null {
  if (!body.bookingId || !body.token || !body.organisationId) {
    return 'Missing required fields: bookingId, token, and organisationId are required';
  }
  return null;
}

function mapErrorToStatus(error: string | undefined): number {
  if (error === 'Booking not found' || error === 'Main booker email not found') {
    return 404;
  }
  return 500;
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

    const result = await sendBookingConfirmation({
      bookingId: body.bookingId,
      token: body.token,
      organisationId: body.organisationId,
      branding: body.branding,
    });

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: mapErrorToStatus(result.error) });
    }

    return NextResponse.json({
      success: true,
      message: 'Booking confirmation email sent successfully',
      email: result.email,
    });
  } catch (error) {
    return apiError(API_ERRORS.INTERNAL, 500, error, 'send-booking-confirmation');
  }
}
