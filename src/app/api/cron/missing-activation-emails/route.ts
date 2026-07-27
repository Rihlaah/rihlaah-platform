import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { validateStrictCronAuth } from '@/lib/services/cron/cron-auth-guard';
import { sendMissingActivationEmails } from '@/lib/services/cron/missing-activation-email-service';

import type { NextRequest } from 'next/server';

export async function GET(req: NextRequest) {
  const startTime = Date.now();

  const { authorized, reason } = validateStrictCronAuth(req);
  if (!authorized) {
    const status = reason?.includes('not configured') ? 500 : 401;
    const message = reason?.includes('not configured')
      ? API_ERRORS.CONFIG
      : API_ERRORS.UNAUTHORIZED;
    return NextResponse.json({ error: message }, { status });
  }

  try {
    const result = await sendMissingActivationEmails();

    return NextResponse.json(
      {
        success: result.success,
        message: 'Missing activation emails completed',
        duration: `${Date.now() - startTime}ms`,
        sent: result.sent,
        failed: result.failed,
        skipped: result.skipped,
        remaining: result.remaining,
        ...(result.error ? { error: result.error } : {}),
      },
      { status: 200 },
    );
  } catch (error: unknown) {
    return apiError(API_ERRORS.INTERNAL, 500, {
      error: error,
      context: 'cron-missing-activation-emails',
    });
  }
}
