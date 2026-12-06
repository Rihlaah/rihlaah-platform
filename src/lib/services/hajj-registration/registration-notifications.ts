import 'server-only';

import {
  sendHajjRegistrationConfirmation,
  sendHajjRegistrationNotification,
} from '@/lib/email/hajj-registration';
import { raiseOrgAlert } from '@/lib/services/alerts/raise-org-alert';
import { getOrganizationBranding } from '@/lib/services/branding/branding-service';
import { formatDutchDateRange } from '@/lib/services/hajj/hajj-season-dates';
import { seasonDisplayLabel } from '@/lib/services/hajj/season-display-label';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { AFTER_REGISTRATION_ANCHOR } from '@/lib/utils/hajj-landing-styles';

import { companionsLabel } from './companion-label';

import type { HajjMailLinks } from './public-links';
import type { EmailBranding } from '@/emails/EmailLayout';
import type { HajjOrganizationRow, HajjSeasonRow } from '@/lib/repositories/hajj-season-repository';
import type { HajjRegistrationInput } from '@/lib/validations/hajj-registration.schema';

// Card #683 "On submit": the customer's confirmation, the organiser's alert and the organiser's
// e-mail (D9). Each one is independent and none of them can fail the stored registration. None of
// them carries the passport number or a document.

export interface HajjRegistrationNotice {
  organization: HajjOrganizationRow;
  season: HajjSeasonRow;
  registrationId: string;
  registrationNumber: string;
  registration: HajjRegistrationInput;
  links: HajjMailLinks;
}

function displayLabelOf(season: HajjRegistrationNotice['season']): string {
  return seasonDisplayLabel(season.label, season.expected_start_date);
}

function contactNameOf(notice: HajjRegistrationNotice): string {
  const { registration } = notice;
  return `${registration.first_name} ${registration.last_name}`.trim();
}

function companionsOf(notice: HajjRegistrationNotice): string {
  return companionsLabel(notice.registration.companion_count);
}

function sendCustomerMail(notice: HajjRegistrationNotice, branding: EmailBranding) {
  const { season, registration } = notice;
  return sendHajjRegistrationConfirmation({
    to: registration.email,
    organizationId: notice.organization.id,
    props: {
      branding,
      contactName: contactNameOf(notice),
      registrationNumber: notice.registrationNumber,
      seasonLabel: displayLabelOf(season),
      hijriYear: season.hijri_year,
      datesLabel: formatDutchDateRange(season.expected_start_date, season.expected_end_date),
      companionsLabel: companionsOf(notice),
      nextStepUrl: `${notice.links.seasonUrl}${AFTER_REGISTRATION_ANCHOR}`,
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
      seasonLabel: displayLabelOf(notice.season),
      contactName: contactNameOf(notice),
      contactEmail: notice.registration.email,
      contactPhone: notice.registration.phone,
      companionsLabel: companionsOf(notice),
      dashboardUrl: notice.links.dashboardUrl,
    },
  });
}

function alertMessageOf(notice: HajjRegistrationNotice): string {
  const { registration } = notice;
  return [
    notice.registrationNumber,
    displayLabelOf(notice.season),
    contactNameOf(notice),
    registration.email,
    registration.phone,
    companionsOf(notice),
  ].join(' · ');
}

function raiseNewRegistrationAlert(notice: HajjRegistrationNotice) {
  return raiseOrgAlert(getSupabaseAdmin(), {
    organizationId: notice.organization.id,
    category: 'operational',
    urgency: 'info',
    title: 'Nieuwe hadj-registratie',
    message: alertMessageOf(notice),
    actionLink: notice.links.dashboardPath,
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
