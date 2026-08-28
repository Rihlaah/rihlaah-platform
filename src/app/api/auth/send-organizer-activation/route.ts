import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { sendOrganizerActivation } from '@/lib/services/auth/organizer-activation-service';
import { assertOrganizerOrAdminSession, OrgAccessError } from '@/lib/services/trip/trip-auth-guard';

import type { NextRequest } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    await assertOrganizerOrAdminSession();

    const { email, firstName } = await request.json();

    if (!email) {
      return NextResponse.json({ error: 'Email is required' }, { status: 400 });
    }

    const result = await sendOrganizerActivation(email, firstName);

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      message: 'Activation email sent successfully',
    });
  } catch (error) {
    if (error instanceof OrgAccessError) {
      return NextResponse.json({ error: error.publicMessage }, { status: error.status });
    }
    return apiError(API_ERRORS.INTERNAL, 500, {
      error: error,
      context: 'send-organizer-activation',
    });
  }
}
