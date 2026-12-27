// Card #768: the objects of the personal Hajj package page. "Rpc" types are what the service-role
// functions of rihlaah-backend return; "View" types are what leaves the server: no storage path, no
// draft id and no id of the registration, season or organization.

export interface HajjPackagePerson {
  id: string;
  sort_order: number;
  /** Beyond the number of persons reported in step 1. */
  outside_count: boolean;
  is_main_applicant: boolean;
  person_type: 'adult' | 'child' | 'baby';
  relationship: string | null;
  first_name: string | null;
  last_name: string | null;
  gender: string | null;
  date_of_birth: string | null;
  nationality: string | null;
  email: string | null;
  phone: string | null;
  nusuk_account_email: string | null;
  passport_number: string | null;
  passport_expiry_date: string | null;
  room_type: string | null;
  has_passport_copy: boolean;
  has_photo: boolean;
  /** Null without an expiry date: nothing to check yet. */
  passport_valid: boolean | null;
}

export interface HajjPackageOption {
  id: string;
  name: string;
  nusuk_package_name: string | null;
  category: string | null;
  room_types: string[];
  sort_order: number;
  is_active: boolean;
}

export interface HajjPackageMissingItem {
  code: string;
  person_id?: string;
  field?: string;
  /** The place of a companion of whom nothing is known yet (`COMPANION_MISSING`). */
  sort_order?: number;
}

export interface HajjPackageContact {
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  phone: string | null;
}

export interface HajjPackageAddress {
  street: string | null;
  house_number: string | null;
  postal_code: string | null;
  city: string | null;
  country_code: string | null;
}

export interface HajjPackageEmergency {
  name: string | null;
  phone: string | null;
  relationship: string | null;
}

export type HajjPackageStatus = 'new' | 'package_bought' | 'no_package';

/**
 * Card #830: what the page shows: the package check, the question "now or later", or the details.
 */
export type HajjPackageStep = 'package_check' | 'choice' | 'details';

export interface HajjPackageRegistrationView {
  registration_number: string;
  status: HajjPackageStatus;
  step: HajjPackageStep;
  package_id: string | null;
  room_type: string | null;
  nusuk_reference: string | null;
  has_nusuk_confirmation: boolean;
  contact: HajjPackageContact;
  address: HajjPackageAddress;
  emergency: HajjPackageEmergency;
  max_persons: number;
  /** The persons of step 1, the main applicant included. */
  reported_person_count: number | null;
  package_reported_at: string | null;
  details_requested_at: string | null;
  details_submitted_at: string | null;
  submitted_at: string | null;
  customer_updated_at: string | null;
}

export interface HajjPackageTrip {
  name: string;
  start_date: string | null;
  end_date: string | null;
}

export interface HajjPackageRpcOpen {
  state: 'open';
  organization_id: string;
  season_id: string;
  registration: HajjPackageRegistrationView & { id: string; draft_id: string | null };
  persons: HajjPackagePerson[];
  packages: HajjPackageOption[];
  missing: HajjPackageMissingItem[] | null;
}

export interface HajjPackageRpcConverted {
  state: 'converted';
  organization_id: string;
  season_id: string;
  registration_number: string;
  trip: HajjPackageTrip | null;
}

export type HajjPackageRpcState = HajjPackageRpcOpen | HajjPackageRpcConverted;

export interface HajjPackageSeasonView {
  slug: string;
  label: string;
  expected_start_date: string | null;
  max_persons: number;
}

/** Name and contact details, for "ask your organization". */
export interface HajjPackageOrganizationView {
  name: string;
  email: string | null;
  phone: string | null;
}

interface HajjPackageContextView {
  season: HajjPackageSeasonView;
  organization: HajjPackageOrganizationView;
}

export interface HajjPackageOpenView extends HajjPackageContextView {
  state: 'open';
  registration: HajjPackageRegistrationView;
  persons: HajjPackagePerson[];
  packages: HajjPackageOption[];
  missing: HajjPackageMissingItem[];
}

export interface HajjPackageConvertedView extends HajjPackageContextView {
  state: 'converted';
  registration_number: string;
  trip: HajjPackageTrip | null;
}

export type HajjPackageView = HajjPackageOpenView | HajjPackageConvertedView;
