import 'server-only';

import { sendHajjRegistrationConfirmation } from '@/lib/email/hajj-registration';
import { type HajjPhotoField, unsentPhotosOf } from '@/lib/hajj-photo/unsent-photos';
import { raiseOrgAlert } from '@/lib/services/alerts/raise-org-alert';
import { getOrganizationBranding } from '@/lib/services/branding/branding-service';
import { customAnswersOf } from '@/lib/services/hajj/custom-answers';
import { seasonDisplayLabel } from '@/lib/services/hajj/season-display-label';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { AFTER_REGISTRATION_ANCHOR } from '@/lib/utils/hajj-landing-styles';

import { companionsLabel } from './companion-label';

import type { HajjMailLinks } from './public-links';
import type { EmailBranding } from '@/emails/EmailLayout';
import type { HajjOrganizationRow, HajjSeasonRow } from '@/lib/repositories/hajj-season-repository';
import type { HajjRegistrationInput } from '@/lib/validations/hajj-registration.schema';

// Card #683 "On submit": the customer's confirmation and the organiser's dashboard alert. Each one
// is independent and none of them can fail the stored registration. None of them carries the
// passport number or a document. The organisation e-mail was turned off on 2026-12-11: the
// organiser sees a new registration in the dashboard alert and in the Aanmeldingen list.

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

/** The organiser's own questions that this registration answered, for the confirmation mail. */
function answeredLinesOf(notice: HajjRegistrationNotice) {
  const { registration, season } = notice;
  return customAnswersOf(season.content, { custom: registration.custom_answers })
    .filter((line) => line.answer !== null && line.answer !== '')
    .map((line) => ({ question: line.question, answer: line.answer as string | boolean }));
}

/** The photos that failed to upload, as far as this season asks for them. */
function missingPhotosOf({ registration, season }: HajjRegistrationNotice): HajjPhotoField[] {
  const requirements = {
    photo_path: season.photo_requirement,
    passport_path: season.passport_copy_requirement,
  };
  return unsentPhotosOf(registration).filter((field) => requirements[field] !== 'hidden');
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
      companionsLabel: companionsOf(notice),
      companionCount: registration.companion_count,
      nextStepUrl: `${notice.links.seasonUrl}${AFTER_REGISTRATION_ANCHOR}`,
      answers: answeredLinesOf(notice),
      missingPhotos: missingPhotosOf(notice),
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
    raiseNewRegistrationAlert(notice),
  ]);
  results
    .filter((result) => result.status === 'rejected')
    .forEach((result) => console.error('[hajj-registration] notification failed', result.reason));
}
