import 'server-only';

import { sendHajjPackageRequest } from '@/lib/email/hajj-package-request';
import {
  type HajjPackageRecipient,
  issueHajjAccessToken,
} from '@/lib/repositories/hajj-dashboard-package-repository';
import { getOrganizationBranding } from '@/lib/services/branding/branding-service';
import { seasonDisplayLabel } from '@/lib/services/hajj/season-display-label';
import { hajjPackageLink } from '@/lib/services/hajj-package-link/package-link';
import { HajjRegistrationActionError } from '@/lib/services/hajj-registration-actions/action-error';

import type { HajjRequestStep } from '@/lib/services/hajj-dashboard/registration-status';

// Card #769: one mail with a fresh personal link. The token lives only in this function and in the
// mail: it is not returned, not stored and not logged.

// Issuing the token ended the customer's previous link, so a delivery that failed is tried once
// more, with the same token.
const RETRY_PAUSE_MS = 1_500;

export type HajjPackageMailOutcome =
  | 'sent'
  | 'failed'
  /** Nothing to send to: closed meanwhile, or without an e-mail address. */
  | 'skipped';

export interface HajjPackageMail {
  organizationId: string;
  registration: HajjPackageRecipient;
  step: HajjRequestStep;
  reminder: boolean;
}

/**
 * Whether the customer got a link before: a request or a reminder of either step went out. A new token ends it,
 * also when its mail then fails.
 */
export function hadPackageLink(registration: HajjPackageRecipient): boolean {
  return (
    registration.package_check_requested_at !== null ||
    registration.details_requested_at !== null ||
    registration.package_reminder_count > 0 ||
    registration.details_reminder_count > 0
  );
}

async function deliver(mail: HajjPackageMail, token: string): Promise<boolean> {
  const { organizationId, registration, step, reminder } = mail;
  const season = registration.season;
  if (!season) {
    return false;
  }
  const packageUrl = await hajjPackageLink({ organizationId, seasonSlug: season.slug, token });
  const { branding } = await getOrganizationBranding(organizationId);
  const name = `${registration.contact_first_name} ${registration.contact_last_name}`.trim();
  const { success } = await sendHajjPackageRequest({
    to: registration.contact_email ?? '',
    organizationId,
    props: {
      branding,
      contactName: name,
      registrationNumber: registration.registration_number,
      seasonLabel: seasonDisplayLabel(season.label, season.expected_start_date),
      packageUrl,
      step,
      reminder,
    },
  });
  return success;
}

async function attempt(mail: HajjPackageMail, token: string): Promise<boolean> {
  try {
    return await deliver(mail, token);
  } catch (error: unknown) {
    // Only the kind of error: its text could hold the link.
    const kind = error instanceof Error ? error.name : typeof error;
    console.error(`[hajj-package-request] mail for ${mail.registration.id} failed: ${kind}`);
    return false;
  }
}

async function deliverWithRetry(mail: HajjPackageMail, token: string): Promise<boolean> {
  if (await attempt(mail, token)) {
    return true;
  }
  await new Promise((resolve) => setTimeout(resolve, RETRY_PAUSE_MS));
  return attempt(mail, token);
}

export async function mailHajjPackageLink(mail: HajjPackageMail): Promise<HajjPackageMailOutcome> {
  const { registration } = mail;
  if (!registration.contact_email) {
    return 'skipped';
  }
  const issued = await issueHajjAccessToken(registration.id);
  if (!issued.ok) {
    if (issued.code === 'HAJJ_MODULE_DISABLED') {
      throw new HajjRegistrationActionError(issued.code);
    }
    return 'skipped';
  }
  return (await deliverWithRetry(mail, issued.data)) ? 'sent' : 'failed';
}
