import type { HajjRegistrationStatus } from './registration-status';
import type { CustomAnswerLine } from '@/lib/services/hajj/custom-answers';
// Card #683: shapes of the organiser Hajj dashboard. These are what the browser receives, so they
// never hold a storage path, a draft id or any other internal column: the documents are booleans.

export const HAJJ_DASHBOARD_PAGE_SIZE = 50;

export type HajjGender = 'male' | 'female';

export interface HajjDashboardSeason {
  id: string;
  slug: string;
  /** The label with the month of the expected start ("Hadj mei 2027"). */
  name: string;
  registrationCount: number;
}

/** One thing a registration still misses before it can be placed on a trip. */
export interface HajjMissingItem {
  code: string;
  /** The field of an address or of a person, when the code is about one. */
  field: string | null;
}

export interface HajjRegistrationListRow {
  id: string;
  registrationNumber: string;
  /** The main booker's name; the contact name when there is no main booker. */
  name: string;
  email: string;
  phone: string;
  companionCount: number;
  hasPhoto: boolean;
  hasPassportCopy: boolean;
  createdAt: string;
  status: HajjRegistrationStatus;
  packageName: string | null;
  /** Null when unknown; an empty list is a complete registration. */
  missing: HajjMissingItem[] | null;
  /** The applicant changed something after the organiser last looked. */
  changedByCustomer: boolean;
  packageRequestSentAt: string | null;
  reminderCount: number;
  submittedAt: string | null;
}

export interface HajjRegistrationListResult {
  seasons: HajjDashboardSeason[];
  /** The season shown; null when the organisation has no season yet. */
  season: HajjDashboardSeason | null;
  rows: HajjRegistrationListRow[];
  total: number;
  /** 1-based. */
  page: number;
  pageSize: number;
}

/**
 * One document of the main booker: a stored file, missing while the season asks for it (the
 * organiser may add it), or not asked for in this season.
 */
export type HajjDocumentState = 'present' | 'addable' | 'not_requested';

export interface HajjMainBookerDocuments {
  photo: HajjDocumentState;
  passport: HajjDocumentState;
}

export interface HajjMainBooker {
  firstName: string;
  lastName: string;
  gender: HajjGender | null;
  email: string | null;
  phone: string | null;
  passportNumber: string | null;
  hasPhoto: boolean;
  hasPassportCopy: boolean;
  documents: HajjMainBookerDocuments;
}

export interface HajjRegistrationDetail {
  id: string;
  registrationNumber: string;
  season: { id: string; slug: string; name: string };
  createdAt: string;
  consentAt: string | null;
  companionCount: number;
  contact: { firstName: string; lastName: string; email: string; phone: string };
  /** Null when the registration has no main booker row. */
  mainBooker: HajjMainBooker | null;
  /** The organiser's own questions of the season with this registration's answers. */
  customAnswers: CustomAnswerLine[];
}
