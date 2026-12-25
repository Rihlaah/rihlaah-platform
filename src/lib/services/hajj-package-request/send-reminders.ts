import 'server-only';

import {
  claimHajjPackageReminders,
  fetchHajjReminderRecipient,
  type HajjDueReminder,
} from '@/lib/repositories/hajj-dashboard-package-repository';

import { type HajjPackageMailOutcome, mailHajjPackageLink } from './mail-package-link';

// Card #769: the reminders 3 and 7 days after a request. The database picks who is due; a claimed
// reminder is not offered again, also when its mail fails.

export interface HajjReminderRun {
  claimed: number;
  sent: number;
  failed: number;
  skipped: number;
}

async function remind(due: HajjDueReminder): Promise<HajjPackageMailOutcome> {
  const organizationId = due.organization_id;
  const registration = await fetchHajjReminderRecipient({
    registrationId: due.registration_id,
    organizationId,
  });
  // Looked at again before a new token replaces the one in the customer's mailbox.
  if (registration?.status !== 'new' || registration.submitted_at) {
    return 'skipped';
  }
  return mailHajjPackageLink({ organizationId, registration, reminder: true });
}

async function remindSafely(due: HajjDueReminder): Promise<HajjPackageMailOutcome> {
  try {
    return await remind(due);
  } catch (error: unknown) {
    console.error(`[hajj-package-reminders] ${due.registration_id} failed`, error);
    return 'failed';
  }
}

export async function sendDuePackageReminders(): Promise<HajjReminderRun> {
  const claimed = await claimHajjPackageReminders();
  const run: HajjReminderRun = { claimed: claimed.length, sent: 0, failed: 0, skipped: 0 };
  for (const due of claimed) {
    run[await remindSafely(due)] += 1;
  }
  return run;
}
