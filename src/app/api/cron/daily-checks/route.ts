import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { validateStrictCronAuth } from '@/lib/services/cron/cron-auth-guard';
import { checkMissingGuides } from '@/lib/services/cron/missing-guides-checker';
import { checkOverduePayments } from '@/lib/services/cron/overdue-payments-checker';
import { checkPassportValidity } from '@/lib/services/cron/passport-validity-checker';
import { checkRoomingStatus, checkUnpricedRooms } from '@/lib/services/cron/unpriced-rooms-checker';
import { checkVisaRequirements } from '@/lib/services/cron/visa-requirements-checker';

import type { NextRequest } from 'next/server';

export async function GET(req: NextRequest) {
  const startTime = Date.now();

  const { authorized, reason } = validateStrictCronAuth(req);
  if (!authorized) {
    console.error(`[DailyChecks] Unauthorized: ${reason}`);
    const status = reason?.includes('not configured') ? 500 : 401;
    const message = reason?.includes('not configured')
      ? API_ERRORS.CONFIG
      : API_ERRORS.UNAUTHORIZED;
    return NextResponse.json({ error: message }, { status });
  }

  try {
    const [
      overduePayments,
      visaRequirements,
      passportValidity,
      missingGuides,
      roomingStatus,
      unpricedRooms,
    ] = await Promise.all([
      checkOverduePayments(),
      checkVisaRequirements(),
      checkPassportValidity(),
      checkMissingGuides(),
      checkRoomingStatus(),
      checkUnpricedRooms(),
    ]);

    return NextResponse.json(
      {
        success: true,
        message: 'Daily checks completed',
        duration: `${Date.now() - startTime}ms`,
        results: {
          overduePayments,
          visaRequirements,
          passportValidity,
          missingGuides,
          roomingStatus,
          unpricedRooms,
        },
      },
      { status: 200 },
    );
  } catch (error: unknown) {
    return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'cron-daily-checks' });
  }
}
