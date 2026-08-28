import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { validateBody } from '@/lib/helpers/api-validation';
import { rateLimit } from '@/lib/helpers/rate-limit';
import { sendAlert } from '@/lib/monitoring/alert';
import { processPasswordReset } from '@/lib/services/auth/password-reset-service';
import { forgotPasswordSchema } from '@/lib/validations';

function reportForgotPasswordFailure(reason: string): void {
  void sendAlert({
    severity: 'P1',
    eventKey: 'api.auth.forgot-password.unhandled',
    title: 'Unhandled error requesting a password reset',
    context: { reason },
  });
}

export async function POST(request: Request) {
  try {
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown';
    const { success: allowed } = rateLimit(`forgot-password:${ip}`, 5, 15 * 60 * 1000);
    if (!allowed) {
      return apiError(API_ERRORS.RATE_LIMITED, 429);
    }

    const body = await request.json();
    const validation = validateBody(forgotPasswordSchema, body);
    if (!validation.success) {
      return validation.response;
    }

    const result = await processPasswordReset(validation.data.email);

    if (!result.success) {
      reportForgotPasswordFailure(result.error ?? 'unknown');
      return NextResponse.json(
        { error: 'Er is een fout opgetreden. Probeer het later opnieuw.' },
        { status: 500 },
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    reportForgotPasswordFailure('exception');
    return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'forgot-password' });
  }
}
