import 'server-only';

import {
  claimHajjPackageReminders,
  fetchHajjReminderRecipient,
  type HajjDueReminder,
  type HajjReminderRecipient,
} from '@/lib/repositories/hajj-dashboard-package-repository';

import { type HajjPackageMailOutcome, mailHajjPackageLink } from './mail-package-link';

// Cards #769 and #830: the reminders 3 and 7 days after a request, of either step. The database picks who is due; a claimed
// reminder is not offered again, also when its mail fails.

export interface HajjReminderRun {
  claimed: number;
  sent: number;
  failed: number;
  skipped: number;
}

export interface HajjReminderFailure {
  organizationId: string;
  /** Null when the registration could not be read. */
  registrationNumber: string | null;
}

interface Reminded {
  outcome: HajjPackageMailOutcome;
  registrationNumber: string | null;
}

/** The customer has not answered the step the reminder is about. */
function isUnanswered({ step }: HajjDueReminder, registration: HajjReminderRecipient): boolean {
  return step === 'details'
    ? registration.status === 'package_bought' && !registration.details_submitted_at
    : registration.status === 'new' && !registration.package_reported_at;
}

async function remind(due: HajjDueReminder): Promise<Reminded> {
  const organizationId = due.organization_id;
  let registrationNumber: string | null = null;
  try {
    const registration = await fetchHajjReminderRecipient({
      registrationId: due.registration_id,
      organizationId,
    });
    // Looked at again: the customer may have answered since the reminder was claimed.
    if (!registration || !isUnanswered(due, registration)) {
      return { outcome: 'skipped', registrationNumber };
    }
    registrationNumber = registration.registration_number;
    const mail = { organizationId, registration, step: due.step, reminder: true };
    return { outcome: await mailHajjPackageLink(mail), registrationNumber };
  } catch (error: unknown) {
    console.error(`[hajj-package-reminders] ${due.registration_id} failed`, error);
    return { outcome: 'failed', registrationNumber };
  }
}

export async function sendDuePackageReminders(): Promise<{
  run: HajjReminderRun;
  failures: HajjReminderFailure[];
}> {
  const claimed = await claimHajjPackageReminders();
  const run: HajjReminderRun = { claimed: claimed.length, sent: 0, failed: 0, skipped: 0 };
  const failures: HajjReminderFailure[] = [];
  for (const due of claimed) {
    const { outcome, registrationNumber } = await remind(due);
    run[outcome] += 1;
    if (outcome === 'failed') {
      failures.push({ organizationId: due.organization_id, registrationNumber });
    }
  }
  return { run, failures };
}
