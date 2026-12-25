import 'server-only';

import {
  type HajjRequestStep,
  parseRegistrationStatus,
  requestStepFor,
} from '@/lib/services/hajj-dashboard/registration-status';
import { HajjRegistrationActionError } from '@/lib/services/hajj-registration-actions/action-error';
import {
  type HajjOrganizerCaller,
  openHajjRegistration,
} from '@/lib/services/hajj-registration-actions/open-registration';

import { hadPackageLink } from './mail-package-link';
import { requestHajjStep } from './request-package';

import type { HajjActionRegistration } from '@/lib/repositories/hajj-dashboard-action-repository';

// Cards #769 and #830: asks one customer for the package or, once that is known, for the details.
// The caller names the step of its button: a page that is out of date never sends the other mail.

function openStepOf(registration: HajjActionRegistration): HajjRequestStep {
  const status = parseRegistrationStatus(registration.status);
  const step = status && requestStepFor(status);
  if (!step) {
    const converted = status === 'converted';
    throw new HajjRegistrationActionError(
      converted ? 'REGISTRATION_CONVERTED' : 'REGISTRATION_CLOSED',
    );
  }
  return step;
}

function namedStepOf(body: unknown): unknown {
  return typeof body === 'object' && body !== null && 'step' in body ? body.step : null;
}

export async function sendHajjPackageLink(
  request: HajjOrganizerCaller & { registrationId: string; body: unknown },
): Promise<void> {
  const { organizationId, registration } = await openHajjRegistration(request);
  const step = openStepOf(registration);
  if (namedStepOf(request.body) !== step) {
    throw new HajjRegistrationActionError('INVALID_STATUS_CHANGE');
  }
  const outcome = await requestHajjStep({ organizationId, registration, step });
  if (outcome === 'skipped') {
    throw new HajjRegistrationActionError('REGISTRATION_CLOSED');
  }
  if (outcome === 'failed') {
    throw new HajjRegistrationActionError(
      hadPackageLink(registration) ? 'MAIL_NOT_SENT_LINK_LOST' : 'MAIL_NOT_SENT',
    );
  }
}
