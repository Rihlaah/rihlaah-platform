import 'server-only';

import type { HajjPackageContext } from './package-repository';
import type {
  HajjPackageOpenView,
  HajjPackagePerson,
  HajjPackageRpcOpen,
  HajjPackageRpcState,
  HajjPackageView,
} from './package-types';

// Card #768: what of a database answer leaves the server. Every field is named here, so that a
// field the database adds later (a storage path, say) is never passed on by itself.

const REGISTRATION_FIELDS = [
  'registration_number',
  'status',
  'step',
  'package_id',
  'room_type',
  'nusuk_reference',
  'has_nusuk_confirmation',
  'max_persons',
  'reported_person_count',
  'package_reported_at',
  'details_requested_at',
  'details_submitted_at',
  'submitted_at',
  'customer_updated_at',
] as const;

const PERSON_FIELDS = [
  'id',
  'sort_order',
  'outside_count',
  'is_main_applicant',
  'person_type',
  'relationship',
  'first_name',
  'last_name',
  'gender',
  'date_of_birth',
  'nationality',
  'email',
  'phone',
  'nusuk_account_email',
  'passport_number',
  'passport_expiry_date',
  'room_type',
  'has_passport_copy',
  'has_photo',
  'passport_valid',
] as const satisfies readonly (keyof HajjPackagePerson)[];

const PACKAGE_FIELDS = [
  'id',
  'name',
  'nusuk_package_name',
  'category',
  'room_types',
  'sort_order',
  'is_active',
] as const;

function pick<Source extends object, Key extends keyof Source>(
  source: Source,
  keys: readonly Key[],
): Pick<Source, Key> {
  return Object.fromEntries(keys.map((key) => [key, source[key]])) as Pick<Source, Key>;
}

function registrationView({ registration }: HajjPackageRpcOpen) {
  return {
    ...pick(registration, REGISTRATION_FIELDS),
    contact: pick(registration.contact, ['first_name', 'last_name', 'email', 'phone']),
    address: pick(registration.address, [
      'street',
      'house_number',
      'postal_code',
      'city',
      'country_code',
    ]),
    emergency: pick(registration.emergency, ['name', 'phone', 'relationship']),
  };
}

function openView(state: HajjPackageRpcOpen, context: HajjPackageContext): HajjPackageOpenView {
  // Null means "not visible to this caller", never "nothing is missing".
  if (!state.missing) {
    throw new Error('the list of missing details is not available');
  }
  return {
    state: 'open',
    ...context,
    registration: registrationView(state),
    persons: state.persons.map((person) => pick(person, PERSON_FIELDS)),
    packages: state.packages.map((option) => pick(option, PACKAGE_FIELDS)),
    missing: state.missing.map((item) => pick(item, ['code', 'person_id', 'field', 'sort_order'])),
  };
}

export function toPackageView(
  state: HajjPackageRpcState,
  context: HajjPackageContext,
): HajjPackageView {
  if (state.state === 'open') {
    return openView(state, context);
  }
  return {
    state: 'converted',
    ...context,
    registration_number: state.registration_number,
    trip: state.trip ? pick(state.trip, ['name', 'start_date', 'end_date']) : null,
  };
}
