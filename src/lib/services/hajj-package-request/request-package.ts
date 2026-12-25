import 'server-only';

import {
  type HajjPackageRecipient,
  stampHajjPackageRequest,
} from '@/lib/repositories/hajj-dashboard-package-repository';

import { type HajjPackageMailOutcome, mailHajjPackageLink } from './mail-package-link';

// Card #769: a request (not a reminder): the mail, and only when it went out the stamp the
// reminders count from.

export async function requestPackageDetails(
  organizationId: string,
  registration: HajjPackageRecipient,
): Promise<HajjPackageMailOutcome> {
  const outcome = await mailHajjPackageLink({ organizationId, registration, reminder: false });
  if (outcome !== 'sent') {
    return outcome;
  }
  try {
    await stampHajjPackageRequest({ registrationId: registration.id, organizationId });
  } catch (error: unknown) {
    // The mail is out, so it stays "sent"; without the stamp it only gets no reminder.
    console.error(`[hajj-package-request] ${registration.id} was mailed but not stamped`, error);
  }
  return outcome;
}
