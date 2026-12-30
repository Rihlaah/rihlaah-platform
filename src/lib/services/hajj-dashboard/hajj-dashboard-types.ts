import type { HajjDetailsState, HajjListView } from './list-filters';
import type { HajjDisplayStatus, HajjRegistrationStatus } from './registration-status';
import type { CustomAnswerLine } from '@/lib/services/hajj/custom-answers';
import type { HajjPotentialComment } from '@/lib/services/hajj-potentials/potential-types';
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

/** Card #830: how far a registration is with the package check (step 1) and the details (step 2). */
export interface HajjStepProgress {
  packageCheckRequestedAt: string | null;
  packageReminderCount: number;
  packageReportedAt: string | null;
  /** The persons of step 1, the main applicant included. */
  reportedPersonCount: number | null;
  detailsRequestedAt: string | null;
  detailsReminderCount: number;
  detailsSubmittedAt: string | null;
}

export interface HajjRegistrationListRow extends HajjStepProgress {
  id: string;
  registrationNumber: string;
  /** The main booker's name; the contact name when there is no main booker. */
  name: string;
  email: string;
  phone: string;
  /** The reported number of persons, or else those of the registration. */
  travellerCount: number;
  createdAt: string;
  status: HajjRegistrationStatus;
  /** The status as shown; it is also the tab of the registration. */
  displayStatus: HajjDisplayStatus;
  packageName: string | null;
  /** Null when unknown; an empty list is a complete registration. */
  missing: HajjMissingItem[] | null;
  /** The applicant changed something after the organiser last looked. */
  changedByCustomer: boolean;
  detailsState: HajjDetailsState | null;
  /** How many of the asked details are filled in; null while no package is reported. */
  detailsFilled: number | null;
  detailsTotal: number | null;
}

/** Card #764: how many registrations and travellers a view holds. */
export interface HajjViewCount {
  registrations: number;
  travellers: number;
}

export type HajjViewCounts = Partial<Record<HajjListView, HajjViewCount>>;

export interface HajjRegistrationListResult {
  seasons: HajjDashboardSeason[];
  /** The season shown; null when the organisation has no season yet. */
  season: HajjDashboardSeason | null;
  rows: HajjRegistrationListRow[];
  total: number;
  /** Per view, with the search applied; the views that ask something ignore the search. */
  counts: HajjViewCounts;
  /** 1-based. */
  page: number;
  pageSize: number;
}

export interface HajjDetailPerson {
  id: string;
  isMainApplicant: boolean;
  personType: 'adult' | 'child';
  relationship: string | null;
  firstName: string;
  lastName: string;
  gender: HajjGender | null;
  /** Dates are `yyyy-mm-dd`. */
  dateOfBirth: string | null;
  nationality: string | null;
  email: string | null;
  phone: string | null;
  nusukAccountEmail: string | null;
  passportNumber: string | null;
  passportExpiryDate: string | null;
  roomType: string | null;
  hasPhoto: boolean;
  hasPassportCopy: boolean;
  /** Removed from the trip the registration is assigned to. */
  isOffTrip: boolean;
}

export interface HajjAddress {
  street: string | null;
  houseNumber: string | null;
  postalCode: string | null;
  city: string | null;
  countryCode: string | null;
}

export interface HajjEmergencyContact {
  name: string | null;
  phone: string | null;
  relationship: string | null;
}

/** Card #764: where the details of a registration stand, by the check the conversion uses. */
export type HajjDetailsProgress = Pick<
  HajjRegistrationListRow,
  'travellerCount' | 'missing' | 'detailsState' | 'detailsFilled' | 'detailsTotal'
>;

export interface HajjRegistrationDetail extends HajjStepProgress, HajjDetailsProgress {
  id: string;
  registrationNumber: string;
  season: { id: string; slug: string; name: string; maxPersons: number };
  status: HajjRegistrationStatus;
  /** The status as shown, the same as in the list. */
  displayStatus: HajjDisplayStatus;
  /** Why it has no package or was cancelled. */
  statusReason: string | null;
  source: string | null;
  createdAt: string;
  consentAt: string | null;
  companionCount: number;
  contact: { firstName: string; lastName: string; email: string; phone: string };
  address: HajjAddress;
  emergency: HajjEmergencyContact;
  packageId: string | null;
  packageName: string | null;
  /** The trip the package leads to. */
  packageTripName: string | null;
  roomType: string | null;
  nusukReference: string | null;
  hasNusukConfirmation: boolean;
  /** The trip the registration was placed on. */
  tripId: string | null;
  customerUpdatedAt: string | null;
  /** The main applicant first. */
  persons: HajjDetailPerson[];
  /** The organiser's own questions of the season with this registration's answers. */
  customAnswers: CustomAnswerLine[];
  /** Card #860: comments of the potential this registration came from, oldest first. */
  potentialComments?: HajjPotentialComment[];
}
