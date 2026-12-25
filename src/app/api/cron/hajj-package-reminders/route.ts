import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { sendAlert } from '@/lib/monitoring/alert';
import { validateStrictCronAuth } from '@/lib/services/cron/cron-auth-guard';
import { sendDuePackageReminders } from '@/lib/services/hajj-package-request/send-reminders';

import type { NextRequest } from 'next/server';

// Card #769: called daily by the database job `hajj-package-reminders`. One mail after the other.
export const maxDuration = 300;

async function reportFailures(failed: number): Promise<void> {
  if (failed > 0) {
    await sendAlert({
      severity: 'P3',
      eventKey: 'cron.hajj-package-reminders.failed',
      title: 'Hajj package reminders could not be sent',
      message: `${failed} reminder(s) failed and are not offered again`,
    });
  }
}

export async function GET(req: NextRequest) {
  const { authorized, reason } = validateStrictCronAuth(req);
  if (!authorized) {
    const status = reason?.includes('not configured') ? 500 : 401;
    const message = reason?.includes('not configured')
      ? API_ERRORS.CONFIG
      : API_ERRORS.UNAUTHORIZED;
    return NextResponse.json({ error: message }, { status });
  }

  try {
    const run = await sendDuePackageReminders();
    await reportFailures(run.failed);
    return NextResponse.json({ success: true, ...run });
  } catch (error: unknown) {
    void sendAlert({
      severity: 'P3',
      eventKey: 'cron.hajj-package-reminders.unhandled',
      title: 'Unhandled error sending Hajj package reminders',
    });
    return apiError(API_ERRORS.INTERNAL, 500, { error, context: 'cron-hajj-package-reminders' });
  }
}
