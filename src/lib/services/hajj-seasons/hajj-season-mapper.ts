import { documentRequirementOf } from '@/lib/services/hajj/document-requirement';
import { seasonDisplayLabel } from '@/lib/services/hajj/season-display-label';
import { hajjFeaturesToJson, normalizeHajjFeatures } from '@/lib/types/hajj-season-features';

import { amsterdamLocalToInstant, instantToAmsterdamLocal } from './amsterdam-time';
import { contentListsOf, mergeContentLists } from './hajj-season-content-merge';

import type { HajjSeasonPayload, HajjSeasonRow } from './hajj-season-rows';
import type {
  HajjSeasonAddresses,
  HajjSeasonDetail,
  HajjSeasonFormValues,
  HajjSeasonListItem,
  HajjSeasonStatus,
} from './hajj-season-types';
import type { HajjSeasonInput } from '@/lib/validations/hajj-season.schema';

// Card #683: form <-> row of a season. An empty value never reaches the database as a placeholder:
// the contact object holds only the keys that have a value, an unset window end is NULL.

function contactOf(input: HajjSeasonInput): HajjSeasonPayload['contact'] {
  const contact: HajjSeasonPayload['contact'] = {};
  if (input.whatsappNumber) {
    contact.whatsapp_number = input.whatsappNumber;
  }
  if (input.communityUrl) {
    contact.community_url = input.communityUrl;
  }
  return contact;
}

function instantOf(local: string | null): string | null {
  return local ? amsterdamLocalToInstant(local) : null;
}

export function toSeasonPayload(
  input: HajjSeasonInput,
  storedContent: unknown = null,
): HajjSeasonPayload {
  return {
    label: input.label,
    hijri_year: input.hijriYear,
    expected_start_date: input.expectedStartDate,
    expected_end_date: input.expectedEndDate,
    registration_opens_at: instantOf(input.registrationOpensAt),
    registration_closes_at: instantOf(input.registrationClosesAt),
    contact: contactOf(input),
    saudi_partner_names: input.saudiPartnerNames,
    privacy_url: input.privacyUrl,
    passport_copy_requirement: input.passportCopyRequirement,
    photo_requirement: input.photoRequirement,
    max_persons: input.maxPersons,
    features: hajjFeaturesToJson(input.features),
    content: mergeContentLists(storedContent, input.content) ?? undefined,
  };
}

function localOf(instant: string | null): string {
  return instant ? instantToAmsterdamLocal(instant) : '';
}

function toFormValues(row: HajjSeasonRow): HajjSeasonFormValues {
  return {
    label: row.label,
    hijriYear: String(row.hijri_year),
    expectedStartDate: row.expected_start_date,
    expectedEndDate: row.expected_end_date,
    registrationOpensAt: localOf(row.registration_opens_at),
    registrationClosesAt: localOf(row.registration_closes_at),
    whatsappNumber: row.contact?.whatsapp_number ?? '',
    communityUrl: row.contact?.community_url ?? '',
    saudiPartnerNames: row.saudi_partner_names ?? [],
    privacyUrl: row.privacy_url ?? '',
    passportCopyRequirement: documentRequirementOf(row.passport_copy_requirement),
    photoRequirement: documentRequirementOf(row.photo_requirement),
    maxPersons: String(row.max_persons),
    features: normalizeHajjFeatures(row.features),
    content: contentListsOf(row.content),
  };
}

function registrationCountOf(row: HajjSeasonRow): number {
  return row.hajj_registrations?.[0]?.count ?? 0;
}

export function toSeasonDetail(
  row: HajjSeasonRow,
  facts: Pick<HajjSeasonDetail, 'addresses' | 'waitingForPrices'>,
): HajjSeasonDetail {
  return {
    id: row.id,
    slug: row.slug,
    name: seasonDisplayLabel(row.label, row.expected_start_date),
    status: row.status as HajjSeasonStatus,
    values: toFormValues(row),
    registrationCount: registrationCountOf(row),
    ...facts,
  };
}

export function toSeasonListItem(
  row: HajjSeasonRow,
  addresses: HajjSeasonAddresses,
): HajjSeasonListItem {
  return {
    id: row.id,
    slug: row.slug,
    name: seasonDisplayLabel(row.label, row.expected_start_date),
    hijriYear: row.hijri_year,
    status: row.status as HajjSeasonStatus,
    startDate: row.expected_start_date,
    endDate: row.expected_end_date,
    registrationOpensAt: row.registration_opens_at ? localOf(row.registration_opens_at) : null,
    registrationClosesAt: row.registration_closes_at ? localOf(row.registration_closes_at) : null,
    registrationCount: registrationCountOf(row),
    addresses,
  };
}
