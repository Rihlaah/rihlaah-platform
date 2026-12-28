import type { HajjMissingItem } from './hajj-dashboard-types';

// Card #770: the message key (under `hajj.dashboard.missing`) of one thing a registration misses,
// from the codes of the database.

const CODE_KEYS: Record<string, string> = {
  PACKAGE_MISSING: 'package',
  PACKAGE_TRIP_MISSING: 'packageTrip',
  NUSUK_REFERENCE_MISSING: 'nusukReference',
  NUSUK_CONFIRMATION_MISSING: 'nusukConfirmation',
  ADDRESS_MISSING: 'address',
  PASSPORT_NOT_VALID: 'passportValidity',
  EMERGENCY_CONTACT_MISSING: 'emergencyContact',
  NUSUK_ACCOUNT_EMAIL_MISSING: 'nusukAccountEmail',
  DUPLICATE_PILGRIM: 'duplicatePilgrim',
  COMPANION_MISSING: 'companion',
  COMPANION_OUTSIDE_COUNT: 'outsideCount',
};

const PERSON_FIELD_KEYS: Record<string, string> = {
  first_name: 'firstName',
  last_name: 'lastName',
  gender: 'gender',
  date_of_birth: 'dateOfBirth',
  nationality: 'nationality',
  passport_number: 'passportNumber',
  passport_expiry_date: 'passportExpiry',
  passport_copy: 'passportCopy',
  photo: 'photo',
  room_type: 'roomType',
};

const OTHER_KEY = 'other';
const PERSON_FIELD_CODE = 'PERSON_FIELD_MISSING';

export function missingKeyOf(item: HajjMissingItem): string {
  const key =
    item.code === PERSON_FIELD_CODE ? PERSON_FIELD_KEYS[item.field ?? ''] : CODE_KEYS[item.code];
  return key ?? OTHER_KEY;
}
