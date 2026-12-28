import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { sendAlert } from '@/lib/monitoring/alert';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { validateStrictCronAuth } from '@/lib/services/cron/cron-auth-guard';
import {
  type HajjReminderFailure,
  sendDuePackageReminders,
} from '@/lib/services/hajj-package-request/send-reminders';

import type { NextRequest } from 'next/server';

// Card #769: called daily by the database job `hajj-package-reminders`. One mail after the other.
export const maxDuration = 300;

/** Registration numbers only: no name, address or link leaves in an alert. */
function failureMessage(failures: HajjReminderFailure[]): string {
  const numbers = failures.flatMap((failure) => failure.registrationNumber ?? []);
  const unread = failures.length - numbers.length;
  const named = unread ? [...numbers, `${unread} without a number (see the logs)`] : numbers;
  return `${failures.length} reminder(s) failed and are not offered again, send the link by hand: ${named.join(', ')}`;
}

/** One alert per organisation, because a registration number is only unique within one. */
async function reportFailures(failures: HajjReminderFailure[]): Promise<void> {
  const organizations = new Set(failures.map((failure) => failure.organizationId));
  for (const organizationId of organizations) {
    await sendAlert({
      severity: 'P3',
      eventKey: 'cron.hajj-package-reminders.failed',
      title: 'Hajj package reminders could not be sent',
      message: failureMessage(
        failures.filter((failure) => failure.organizationId === organizationId),
      ),
      organizationId,
    });
  }
}

async function handleGet(req: NextRequest) {
  const { authorized, reason } = validateStrictCronAuth(req);
  if (!authorized) {
    const status = reason?.includes('not configured') ? 500 : 401;
    const message = reason?.includes('not configured')
      ? API_ERRORS.CONFIG
      : API_ERRORS.UNAUTHORIZED;
    return NextResponse.json({ error: message }, { status });
  }

  try {
    const { run, failures } = await sendDuePackageReminders();
    await reportFailures(failures);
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

export const GET = withFailedRequestLog('/api/cron/hajj-package-reminders', handleGet);
