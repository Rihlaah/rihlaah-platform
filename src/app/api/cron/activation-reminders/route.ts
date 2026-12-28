import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { sendAlert } from '@/lib/monitoring/alert';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import {
  sendActivationReminders1DayBeforeTrip,
  sendActivationReminders2DaysBeforeTrip,
  sendActivationReminders3DaysAfterActivation,
} from '@/lib/services/cron/activation-reminder-service';
import { validateStrictCronAuth } from '@/lib/services/cron/cron-auth-guard';

import type { NextRequest } from 'next/server';

async function handleGet(req: NextRequest) {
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
    const [trigger1, trigger2, trigger3] = await Promise.all([
      sendActivationReminders3DaysAfterActivation(),
      sendActivationReminders2DaysBeforeTrip(),
      sendActivationReminders1DayBeforeTrip(),
    ]);

    const totalSent = trigger1.sent + trigger2.sent + trigger3.sent;
    const totalFailed = trigger1.failed + trigger2.failed + trigger3.failed;

    return NextResponse.json(
      {
        success: true,
        message: 'Activation reminders completed',
        duration: `${Date.now() - startTime}ms`,
        sent: totalSent,
        failed: totalFailed,
        results: {
          after_activation_3d: trigger1,
          before_trip_2d: trigger2,
          before_trip_1d: trigger3,
        },
      },
      { status: 200 },
    );
  } catch (error: unknown) {
    void sendAlert({
      severity: 'P3',
      eventKey: 'cron.activation-reminders.unhandled',
      title: 'Unhandled error sending activation reminder emails',
    });
    return apiError(API_ERRORS.INTERNAL, 500, {
      error: error,
      context: 'cron-activation-reminders',
    });
  }
}

export const GET = withFailedRequestLog('/api/cron/activation-reminders', handleGet);
