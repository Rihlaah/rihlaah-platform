import 'server-only';

import {
  type HajjPackageRecipient,
  stampHajjRequest,
} from '@/lib/repositories/hajj-dashboard-package-repository';

import { type HajjPackageMailOutcome, mailHajjPackageLink } from './mail-package-link';
import { readMissingDetails } from './missing-details';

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
  // Handed in but not complete: the mail says what is missing.
  const missing =
    step === 'details' && registration.details_submitted_at
      ? (await readMissingDetails(registration.id)).linesOf
      : undefined;
  const outcome = await mailHajjPackageLink({ ...request, reminder: false, missing });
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
