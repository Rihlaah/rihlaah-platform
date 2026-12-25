import 'server-only';

import {
  canSendPackageLink,
  parseRegistrationStatus,
} from '@/lib/services/hajj-dashboard/registration-status';
import { HajjRegistrationActionError } from '@/lib/services/hajj-registration-actions/action-error';
import {
  type HajjOrganizerCaller,
  openHajjRegistration,
} from '@/lib/services/hajj-registration-actions/open-registration';

import { requestPackageDetails } from './request-package';

import type { HajjActionRegistration } from '@/lib/repositories/hajj-dashboard-action-repository';

// Card #769: "Link (opnieuw) sturen", for any registration that is not converted or cancelled.

function assertOpenForLink(registration: HajjActionRegistration): void {
  const status = parseRegistrationStatus(registration.status);
  if (!status || !canSendPackageLink(status)) {
    const converted = status === 'converted';
    throw new HajjRegistrationActionError(
      converted ? 'REGISTRATION_CONVERTED' : 'REGISTRATION_CLOSED',
    );
  }
}

export async function sendHajjPackageLink(
  request: HajjOrganizerCaller & { registrationId: string },
): Promise<void> {
  const { organizationId, registration } = await openHajjRegistration(request);
  assertOpenForLink(registration);
  const outcome = await requestPackageDetails(organizationId, registration);
  if (outcome !== 'sent') {
    throw new HajjRegistrationActionError(
      outcome === 'failed' ? 'MAIL_NOT_SENT' : 'REGISTRATION_CLOSED',
    );
  }
}
