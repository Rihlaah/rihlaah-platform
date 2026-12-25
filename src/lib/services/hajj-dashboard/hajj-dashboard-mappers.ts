import { customAnswersOf } from '@/lib/services/hajj/custom-answers';
import { seasonDisplayLabel } from '@/lib/services/hajj/season-display-label';

import { parseRegistrationStatus } from './registration-status';

import type {
  HajjListRpcRow,
  HajjMissingRow,
  HajjRegistrationPersonRow,
  HajjRegistrationRow,
  HajjSeasonRow,
} from './hajj-dashboard-rows';
import type {
  HajjDashboardSeason,
  HajjDocumentState,
  HajjMainBooker,
  HajjMissingItem,
  HajjRegistrationDetail,
  HajjRegistrationListRow,
} from './hajj-dashboard-types';

// Card #683: database row -> what the browser may see. The storage paths stay on the server; only
// "is there a file" crosses over.

function fullName(firstName: string | null, lastName: string | null): string {
  return [firstName, lastName]
    .map((part) => part?.trim() ?? '')
    .filter((part) => part !== '')
    .join(' ');
}

export function toDashboardSeason(row: HajjSeasonRow): HajjDashboardSeason {
  return {
    id: row.id,
    slug: row.slug,
    name: seasonDisplayLabel(row.label, row.expected_start_date),
    registrationCount: row.hajj_registrations?.[0]?.count ?? 0,
  };
}

function toMissingItems(rows: HajjMissingRow[] | null): HajjMissingItem[] | null {
  return rows?.map((row) => ({ code: row.code, field: row.field ?? null })) ?? null;
}

function progressOf(row: HajjListRpcRow) {
  return {
    status: parseRegistrationStatus(row.status) ?? 'new',
    packageName: row.package_name,
    missing: toMissingItems(row.missing),
    changedByCustomer: row.changed_by_customer,
    packageRequestSentAt: row.package_request_sent_at,
    reminderCount: row.reminder_count,
    submittedAt: row.submitted_at,
  };
}

export function toRegistrationListRow(row: HajjListRpcRow): HajjRegistrationListRow {
  const mainName = fullName(row.main_first_name, row.main_last_name);
  return {
    id: row.registration_id,
    registrationNumber: row.registration_number,
    name: mainName || fullName(row.contact_first_name, row.contact_last_name),
    email: row.contact_email,
    phone: row.contact_phone,
    companionCount: row.companion_count,
    hasPhoto: row.has_photo,
    hasPassportCopy: row.has_passport_copy,
    createdAt: row.created_at,
    ...progressOf(row),
  };
}

type SeasonEmbed = HajjRegistrationRow['season'];
type RequirementValue = NonNullable<SeasonEmbed>['photo_requirement'];

// A stored file stays visible even when the season stopped asking for it; an unknown requirement
// offers nothing to add.
function documentState(path: string | null, requirement: RequirementValue): HajjDocumentState {
  if (path) {
    return 'present';
  }
  return requirement === 'required' || requirement === 'optional' ? 'addable' : 'not_requested';
}

function toMainBooker(person: HajjRegistrationPersonRow, season: SeasonEmbed): HajjMainBooker {
  return {
    firstName: person.first_name,
    lastName: person.last_name,
    gender: person.gender,
    email: person.email,
    phone: person.phone,
    passportNumber: person.passport_number,
    hasPassportCopy: Boolean(person.passport_path),
    hasPhoto: Boolean(person.photo_path),
    documents: {
      photo: documentState(person.photo_path, season?.photo_requirement),
      passport: documentState(person.passport_path, season?.passport_copy_requirement),
    },
  };
}

export function toRegistrationDetail(
  row: HajjRegistrationRow,
  seasonName: string,
): HajjRegistrationDetail {
  const mainPerson = (row.persons ?? []).find((person) => person.is_main_applicant);
  return {
    id: row.id,
    registrationNumber: row.registration_number,
    season: { id: row.season?.id ?? '', slug: row.season?.slug ?? '', name: seasonName },
    createdAt: row.created_at,
    consentAt: row.consent_at,
    companionCount: row.companion_count,
    contact: {
      firstName: row.contact_first_name,
      lastName: row.contact_last_name,
      email: row.contact_email,
      phone: row.contact_phone,
    },
    mainBooker: mainPerson ? toMainBooker(mainPerson, row.season) : null,
    customAnswers: customAnswersOf(row.season?.content, row.extras),
  };
}
