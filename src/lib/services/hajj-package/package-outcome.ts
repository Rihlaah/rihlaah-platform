// Card #768: what the package page's service answers: a value, or a refusal that both route families
// turn into their own error shape. A refusal holds codes and keys only, never a value of the request.

export type HajjPackageRefusalCode =
  | 'NOT_FOUND'
  | 'REGISTRATION_CONVERTED'
  | 'PACKAGE_ALREADY_REPORTED'
  | 'PACKAGE_NOT_REPORTED'
  | 'INVALID'
  | 'DUPLICATE'
  | 'INTERNAL';

/** The sentence of a refusal: a key below `hajj.public.package.api`. */
export type HajjPackageReason =
  | 'notFound'
  | 'converted'
  | 'alreadyReported'
  | 'notReported'
  | 'personCount'
  | 'invalid'
  | 'packageGone'
  | 'roomType'
  | 'personType'
  | 'tooManyPersons'
  | 'documentPath'
  | 'duplicatePassport'
  | 'duplicateNusukEmail'
  | 'fileInvalid'
  | 'confirmationType'
  | 'confirmationSize'
  | 'uploadFailed';

export interface HajjPackageRefusal {
  code: HajjPackageRefusalCode;
  reason: HajjPackageReason;
  /** The body field that is wrong. */
  field?: string;
  /** A Dutch Nusuk refusal of a file, translated by whoever answers. */
  nusukMessage?: string;
}

export interface HajjPackageRefused {
  ok: false;
  refusal: HajjPackageRefusal;
}

export type HajjPackageOutcome<Value> = { ok: true; value: Value } | HajjPackageRefused;

export function accepted<Value>(value: Value): HajjPackageOutcome<Value> {
  return { ok: true, value };
}

export function refused(refusal: HajjPackageRefusal): HajjPackageRefused {
  return { ok: false, refusal };
}

export const NOT_FOUND_REFUSAL: HajjPackageRefusal = { code: 'NOT_FOUND', reason: 'notFound' };
export const CONVERTED_REFUSAL: HajjPackageRefusal = {
  code: 'REGISTRATION_CONVERTED',
  reason: 'converted',
};

function invalid(reason: HajjPackageReason, field?: string): HajjPackageRefusal {
  return { code: 'INVALID', reason, ...(field ? { field } : {}) };
}

function duplicate(reason: HajjPackageReason, field: string): HajjPackageRefusal {
  return { code: 'DUPLICATE', reason, field };
}

/** The error messages the database functions raise. */
const DATABASE_REFUSALS: Readonly<Record<string, HajjPackageRefusal>> = {
  TOKEN_INVALID: NOT_FOUND_REFUSAL,
  REGISTRATION_NOT_FOUND: NOT_FOUND_REFUSAL,
  REGISTRATION_CONVERTED: CONVERTED_REFUSAL,
  PACKAGE_ALREADY_REPORTED: { code: 'PACKAGE_ALREADY_REPORTED', reason: 'alreadyReported' },
  PACKAGE_NOT_REPORTED: { code: 'PACKAGE_NOT_REPORTED', reason: 'notReported' },
  INVALID_PERSON_COUNT: invalid('personCount', 'person_count'),
  INVALID_PAYLOAD: invalid('invalid'),
  PACKAGE_NOT_FOUND: invalid('packageGone', 'package_id'),
  INVALID_ROOM_TYPE: invalid('roomType', 'room_type'),
  INVALID_PERSON_TYPE: invalid('personType', 'companions'),
  TOO_MANY_PERSONS: invalid('tooManyPersons', 'companions'),
  INVALID_DOCUMENT_PATH: invalid('documentPath'),
  DUPLICATE_PASSPORT: duplicate('duplicatePassport', 'passport_number'),
  DUPLICATE_NUSUK_EMAIL: duplicate('duplicateNusukEmail', 'nusuk_account_email'),
};

export function databaseRefusal(message: string): HajjPackageRefusal | null {
  return Object.hasOwn(DATABASE_REFUSALS, message) ? DATABASE_REFUSALS[message] : null;
}
