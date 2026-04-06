import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { validateAdminSecret } from '@/lib/services/internal/admin-secret-validator';
import { sendProfileReminderEmail } from '@/lib/services/internal/profile-reminder-sender';

import type { NextRequest } from 'next/server';

const REQUIRED_FIELDS = [
  'customerEmail',
  'customerName',
  'bookingNumber',
  'completionLink',
  'organisationId',
] as const;

function validateRequiredFields(body: Record<string, unknown>): string | null {
  const missing = REQUIRED_FIELDS.filter((field) => !body[field]);

  if (missing.length > 0 || typeof body.expiresInHours !== 'number') {
    return 'Missing required fields: customerEmail, customerName, bookingNumber, completionLink, expiresInHours, organisationId are required';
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

    const result = await sendProfileReminderEmail({
      customerEmail: body.customerEmail,
      customerName: body.customerName,
      bookingNumber: body.bookingNumber,
      completionLink: body.completionLink,
      expiresInHours: body.expiresInHours,
      organisationId: body.organisationId,
    });

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      message: 'Profile reminder email sent successfully',
      email: result.email,
    });
  } catch (error) {
    return apiError(API_ERRORS.INTERNAL, 500, error, 'send-profile-reminder');
  }
}
