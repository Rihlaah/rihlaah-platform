import 'server-only';

import {
  type HajjPackageRecipient,
  stampHajjRequest,
} from '@/lib/repositories/hajj-dashboard-package-repository';

import { type HajjPackageMailOutcome, mailHajjPackageLink } from './mail-package-link';

import type { HajjRequestStep } from '@/lib/services/hajj-dashboard/registration-status';

// Card #769: a request (not a reminder): the mail, and only when it went out the stamp the
// reminders count from.

export interface HajjStepRequest {
  organizationId: string;
  registration: HajjPackageRecipient;
  step: HajjRequestStep;
}

export async function requestHajjStep(request: HajjStepRequest): Promise<HajjPackageMailOutcome> {
  const { organizationId, registration, step } = request;
  const outcome = await mailHajjPackageLink({ ...request, reminder: false });
  if (outcome !== 'sent') {
    return outcome;
  }
  try {
    await stampHajjRequest({ registrationId: registration.id, organizationId, step });
  } catch (error: unknown) {
    // The mail is out, so it stays "sent"; without the stamp it only gets no reminder.
    console.error(`[hajj-package-request] ${registration.id} was mailed but not stamped`, error);
  }
  return outcome;
}
