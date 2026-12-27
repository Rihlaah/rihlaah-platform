// Cards #772 and #773: converting a Hajj registration to pilgrims on a trip. The `…Rpc` types are
// the JSON of the database functions; the others are what the organiser API answers. No server-only
// imports: the screens use these too.

export type HajjMatchedBy = 'previous' | 'email' | 'passport' | 'name';
export type HajjDocumentCopyKind = 'passport' | 'pasfoto' | 'nusuk_confirmation';
export type HajjRemovalReason = 'wrong_trip' | 'dropped_out';

export interface HajjConversionTripRpc {
  id: string;
  name: string;
  start_date: string | null;
  end_date: string | null;
}

export interface HajjConversionMissingRpc {
  code: string;
  field?: string | null;
  person_id?: string | null;
  /** Card #764: the place of a companion the database knows nothing of. */
  sort_order?: number | null;
}

export interface HajjPreviewPersonRpc {
  person_id: string;
  first_name: string | null;
  last_name: string | null;
  is_main_applicant: boolean;
  room_type: string | null;
  matched_pilgrim: {
    id: string;
    first_name: string | null;
    last_name: string | null;
    matched_by: HajjMatchedBy;
  } | null;
  already_on_trip: boolean;
}

export interface HajjConversionPreviewRpc {
  status: string;
  trip: HajjConversionTripRpc | null;
  persons: HajjPreviewPersonRpc[];
  missing: HajjConversionMissingRpc[];
}

export interface HajjConvertedPersonRpc {
  person_id: string;
  pilgrim_id: string;
  is_main_applicant: boolean;
  email: string | null;
  matched_by: HajjMatchedBy | 'new';
  already_on_trip: boolean;
}

export interface HajjConversionDocumentRpc {
  person_id: string;
  pilgrim_id: string;
  kind: HajjDocumentCopyKind;
  source_path: string;
}

export interface HajjConversionRpc {
  registration_id: string;
  trip: HajjConversionTripRpc;
  persons: HajjConvertedPersonRpc[];
  documents: HajjConversionDocumentRpc[];
}

export interface HajjRemovalRpc {
  registration_id: string;
  status: string;
  remaining_travellers: number;
}

/** Card #773: what the removal dialog has to know before it confirms. */
export interface HajjTravellerInfo {
  hajjTraveller: boolean;
  /** The last one of the registration on the trip: the organiser then gives the reason. */
  lastTraveller: boolean;
}

export interface HajjConversionTrip {
  id: string;
  name: string;
  startDate: string | null;
  endDate: string | null;
}

/** What only the organiser can solve; the customer is never asked for it. */
export const HAJJ_ORGANIZER_CODES = [
  'PACKAGE_TRIP_MISSING',
  'DUPLICATE_PILGRIM',
  'STATUS_NOT_PACKAGE_BOUGHT',
];

/** The most registrations one bulk request takes; the browser sends the rest after it. */
export const MAX_BULK_CONVERSIONS = 50;

/** One thing that stops the conversion; `personName` when it is about one traveller. */
export interface HajjMissingDetail {
  code: string;
  field: string | null;
  personId: string | null;
  personName: string | null;
  /** The place of a companion of whom nothing is known yet. */
  sortOrder: number | null;
  /** With a passport that is not valid long enough: until when it is. */
  expiryDate: string | null;
}

/** An account of their own, or linked to the main applicant's. */
export type HajjPreviewAccount = 'own' | 'linked';

export interface HajjPreviewPerson {
  personId: string;
  name: string;
  firstName: string;
  email: string | null;
  /** `partner`, `child`, …; null for the main applicant or when unknown. */
  relationship: string | null;
  isMainApplicant: boolean;
  roomType: string | null;
  match: { name: string; by: HajjMatchedBy; nameDiffers: boolean } | null;
  alreadyOnTrip: boolean;
  account: HajjPreviewAccount;
}

export interface HajjConversionPreview {
  registrationNumber: string;
  /** The main applicant. */
  name: string;
  seasonId: string;
  packageName: string | null;
  /** The room type everyone shares; null when it is chosen per person or unknown. */
  roomType: string | null;
  trip: HajjConversionTrip | null;
  persons: HajjPreviewPerson[];
  missing: HajjMissingDetail[];
}

/** `present`: the pilgrim has this file from an earlier conversion. */
export type HajjDocumentOutcome = 'copied' | 'present' | 'failed';
/**
 * `invited`: the start mail goes out now. `later`: it follows as soon as the trip gives access. `linked`: without an e-mail
 * address, so on the main applicant's login. `no_email`: there was no login to link to.
 * `no_account_pages`: the app of the login has no account pages, so no invitation was sent.
 * `app_disabled`: the company's app is disabled, so no account was made.
 */
export type HajjAccountOutcome =
  | 'invited'
  | 'later'
  | 'ready'
  | 'linked'
  | 'no_email'
  | 'no_account_pages'
  | 'app_disabled'
  | 'failed';
export type HajjAllocationMailOutcome = 'sent' | 'failed' | 'no_address';

export interface HajjConvertedPerson {
  personId: string;
  name: string;
  firstName: string;
  isMainApplicant: boolean;
  account: HajjAccountOutcome;
  alreadyOnTrip: boolean;
}

export interface HajjConvertedDocument {
  personId: string;
  name: string;
  kind: HajjDocumentCopyKind;
  outcome: HajjDocumentOutcome;
}

export interface HajjConversionResult {
  registrationNumber: string;
  trip: HajjConversionTrip;
  persons: HajjConvertedPerson[];
  documents: HajjConvertedDocument[];
  mail: HajjAllocationMailOutcome;
  /** Where the mail about the trip went, or should have gone. */
  mailAddress: string | null;
}

export type HajjBulkConversionItem = { id: string; registrationNumber: string | null } & (
  | { outcome: 'converted'; result: HajjConversionResult }
  | { outcome: 'incomplete'; missing: HajjMissingDetail[] }
  | { outcome: 'refused'; message: string }
);

export interface HajjBulkConversionResponse {
  results: HajjBulkConversionItem[];
  /** The ids this request had no time for; send them again. */
  remaining: string[];
}
