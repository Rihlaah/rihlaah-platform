import 'server-only';

import {
  sendHajjRegistrationConfirmation,
  sendHajjRegistrationNotification,
} from '@/lib/email/hajj-registration';
import { raiseOrgAlert } from '@/lib/services/alerts/raise-org-alert';
import { getOrganizationBranding } from '@/lib/services/branding/branding-service';
import { formatDutchDateRange } from '@/lib/services/hajj/hajj-season-dates';
import { HAJJ_PERSON_TYPE_LABELS } from '@/lib/services/hajj-registration-form/person-labels';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { type HajjMailLinks, hajjRegistrationDashboardPath } from './public-links';

import type { HajjRegistrationWarning } from './registration-warnings';
import type { EmailBranding } from '@/emails/EmailLayout';
import type { HajjOrganizationRow, HajjSeasonRow } from '@/lib/repositories/hajj-season-repository';
import type { HajjRegistrationInput } from '@/lib/validations/hajj-registration.schema';

// Card #683 "On submit": the customer's confirmation, the organiser's alert and the organiser's
// e-mail (D9). Each one is independent and none of them can fail the stored registration.

export const HAJJ_NEXT_STEP_HASH = '#stap-3-nusuk-account';

export interface HajjRegistrationNotice {
  organization: HajjOrganizationRow;
  season: HajjSeasonRow;
  registrationId: string;
  registrationNumber: string;
  registration: HajjRegistrationInput;
  warnings: HajjRegistrationWarning[];
  links: HajjMailLinks;
}

function contactNameOf(notice: HajjRegistrationNotice): string {
  const { contact } = notice.registration;
  return `${contact.first_name} ${contact.last_name}`.trim();
}

function personsLabel(count: number): string {
  return count === 1 ? '1 persoon' : `${count} personen`;
}

function sendCustomerMail(notice: HajjRegistrationNotice, branding: EmailBranding) {
  const { season, registration } = notice;
  return sendHajjRegistrationConfirmation({
    to: registration.contact.email,
    organizationId: notice.organization.id,
    props: {
      branding,
      contactName: contactNameOf(notice),
      registrationNumber: notice.registrationNumber,
      seasonLabel: season.label,
      hijriYear: season.hijri_year,
      datesLabel: formatDutchDateRange(season.expected_start_date, season.expected_end_date),
      persons: registration.persons.map((person) => ({
        name: `${person.first_name} ${person.last_name}`,
        typeLabel: HAJJ_PERSON_TYPE_LABELS[person.person_type],
      })),
      warnings: notice.warnings.map((warning) => warning.message),
      nextStepUrl: `${notice.links.seasonUrl}${HAJJ_NEXT_STEP_HASH}`,
      photoToolUrl: `${notice.links.seasonUrl}/fotos`,
    },
  });
}

async function sendOrganizationMail(notice: HajjRegistrationNotice, branding: EmailBranding) {
  const recipient = notice.organization.email?.trim();
  if (!recipient) {
    return { success: false };
  }
  return sendHajjRegistrationNotification({
    to: recipient,
    organizationId: notice.organization.id,
    props: {
      branding,
      registrationNumber: notice.registrationNumber,
      seasonLabel: notice.season.label,
      contactName: contactNameOf(notice),
      personCount: notice.registration.persons.length,
      dashboardUrl: notice.links.dashboardUrl,
    },
  });
}

function raiseNewRegistrationAlert(notice: HajjRegistrationNotice) {
  const count = notice.registration.persons.length;
  return raiseOrgAlert(getSupabaseAdmin(), {
    organizationId: notice.organization.id,
    category: 'operational',
    urgency: 'info',
    title: 'Nieuwe hadj-registratie',
    message: `${notice.registrationNumber} · ${notice.season.label} · ${contactNameOf(notice)} · ${personsLabel(count)}`,
    actionLink: hajjRegistrationDashboardPath(notice.registrationId),
  });
}

/** Awaited by the route (a frozen function never sends), but never throws. */
export async function notifyHajjRegistration(notice: HajjRegistrationNotice): Promise<void> {
  const { branding } = await getOrganizationBranding(notice.organization.id);
  const results = await Promise.allSettled([
    sendCustomerMail(notice, branding),
    sendOrganizationMail(notice, branding),
    raiseNewRegistrationAlert(notice),
  ]);
  results
    .filter((result) => result.status === 'rejected')
    .forEach((result) => console.error('[hajj-registration] notification failed', result.reason));
}
