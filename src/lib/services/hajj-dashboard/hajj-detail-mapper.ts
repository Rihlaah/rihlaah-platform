import { customAnswersOf } from '@/lib/services/hajj/custom-answers';

import { toMissingItems } from './hajj-dashboard-mappers';
import { parseDetailsState } from './list-filters';
import { parseRegistrationStatus } from './registration-status';
import { stepProgressOf } from './step-progress';

import type {
  HajjListRpcRow,
  HajjRegistrationPersonRow,
  HajjRegistrationRow,
} from './hajj-dashboard-rows';
import type {
  HajjDetailPerson,
  HajjDetailsProgress,
  HajjRegistrationDetail,
} from './hajj-dashboard-types';

// Card #683/#770: one registration as the organiser's detail page receives it. Storage paths stay
// on the server; only "is there a file" crosses over.

/** Removing a traveller from the trip clears `pilgrim_id` and keeps `previous_pilgrim_id`. */
function isOffTrip(row: HajjRegistrationPersonRow, status: string): boolean {
  return status === 'converted' && !row.pilgrim_id && Boolean(row.previous_pilgrim_id);
}

function toDetailPerson(row: HajjRegistrationPersonRow, status: string): HajjDetailPerson {
  return {
    id: row.id,
    isMainApplicant: row.is_main_applicant,
    personType: row.person_type === 'child' ? 'child' : 'adult',
    relationship: row.relationship,
    firstName: row.first_name ?? '',
    lastName: row.last_name ?? '',
    gender: row.gender,
    dateOfBirth: row.date_of_birth,
    nationality: row.nationality,
    email: row.email,
    phone: row.phone,
    nusukAccountEmail: row.nusuk_account_email,
    passportNumber: row.passport_number,
    passportExpiryDate: row.passport_expiry_date,
    roomType: row.room_type,
    hasPhoto: Boolean(row.photo_path),
    hasPassportCopy: Boolean(row.passport_path),
    isOffTrip: isOffTrip(row, status),
  };
}

function inOrder(first: HajjRegistrationPersonRow, second: HajjRegistrationPersonRow): number {
  if (first.is_main_applicant !== second.is_main_applicant) {
    return first.is_main_applicant ? -1 : 1;
  }
  return (first.sort_order ?? 0) - (second.sort_order ?? 0);
}

function contactDetailsOf(row: HajjRegistrationRow) {
  return {
    contact: {
      firstName: row.contact_first_name,
      lastName: row.contact_last_name,
      email: row.contact_email,
      phone: row.contact_phone,
    },
    address: {
      street: row.street,
      houseNumber: row.house_number,
      postalCode: row.postal_code,
      city: row.city,
      countryCode: row.country_code,
    },
    emergency: {
      name: row.emergency_contact_name,
      phone: row.emergency_contact_phone,
      relationship: row.emergency_contact_relationship,
    },
  };
}

function progressDetailsOf(row: HajjRegistrationRow) {
  return {
    status: parseRegistrationStatus(row.status) ?? 'new',
    statusReason: row.status_reason,
    packageId: row.package_id,
    packageName: row.package?.name ?? null,
    packageTripName: row.package?.trip?.name ?? null,
    roomType: row.room_type,
    nusukReference: row.nusuk_reference,
    hasNusukConfirmation: Boolean(row.nusuk_confirmation_path),
    tripId: row.trip_id,
    ...stepProgressOf(row),
    customerUpdatedAt: row.customer_updated_at,
  };
}

function detailsProgressOf(
  row: HajjRegistrationRow,
  listed: HajjListRpcRow | undefined,
): HajjDetailsProgress {
  return {
    travellerCount: row.reported_person_count ?? row.companion_count + 1,
    missing: toMissingItems(listed?.missing ?? null),
    detailsState: parseDetailsState(listed?.details_state),
    detailsFilled: listed?.details_filled ?? null,
    detailsTotal: listed?.details_total ?? null,
  };
}

export interface HajjDetailContext {
  seasonName: string;
  /** The same registration as the list shows it: that read holds the check of the details. */
  listed: HajjListRpcRow | undefined;
}

export function toRegistrationDetail(
  row: HajjRegistrationRow,
  { seasonName, listed }: HajjDetailContext,
): HajjRegistrationDetail {
  return {
    id: row.id,
    registrationNumber: row.registration_number,
    season: {
      id: row.season?.id ?? '',
      slug: row.season?.slug ?? '',
      name: seasonName,
      maxPersons: row.season?.max_persons ?? 1,
    },
    source: row.source,
    createdAt: row.created_at,
    consentAt: row.consent_at,
    companionCount: row.companion_count,
    ...contactDetailsOf(row),
    ...progressDetailsOf(row),
    ...detailsProgressOf(row, listed),
    persons: [...(row.persons ?? [])]
      .sort(inOrder)
      .map((person) => toDetailPerson(person, row.status)),
    customAnswers: customAnswersOf(row.season?.content, row.extras),
  };
}
