// Card #683: the rows as the database returns them (contract (a), (b), (c) of the dashboard).
// Only the repository and the mapper know these shapes.

export interface HajjSeasonRow {
  id: string;
  label: string;
  slug: string;
  hijri_year: number | null;
  status: string;
  expected_start_date: string | null;
  expected_end_date: string | null;
  content?: unknown;
  hajj_registrations: { count: number }[] | null;
}

export interface HajjMissingRow {
  code: string;
  field?: string | null;
  person_id?: string | null;
}

export interface HajjListRpcRow {
  registration_id: string;
  registration_number: string;
  status: string;
  created_at: string;
  contact_first_name: string;
  contact_last_name: string;
  contact_email: string;
  contact_phone: string;
  companion_count: number;
  main_person_id: string | null;
  main_first_name: string | null;
  main_last_name: string | null;
  main_gender: 'male' | 'female' | null;
  main_passport_number: string | null;
  has_passport_copy: boolean;
  has_photo: boolean;
  total_count: number | string;
  status_reason: string | null;
  package_name: string | null;
  package_request_sent_at: string | null;
  reminder_count: number;
  submitted_at: string | null;
  changed_by_customer: boolean;
  /** Null when the database would not tell; never to be read as "complete". */
  missing: HajjMissingRow[] | null;
}

export interface HajjRegistrationPersonRow {
  id: string;
  sort_order: number | null;
  person_type: string;
  relationship: string | null;
  is_main_applicant: boolean;
  first_name: string;
  last_name: string;
  gender: 'male' | 'female' | null;
  email: string | null;
  phone: string | null;
  date_of_birth: string | null;
  nationality: string | null;
  nusuk_account_email: string | null;
  passport_number: string | null;
  passport_expiry_date: string | null;
  passport_path: string | null;
  photo_path: string | null;
  room_type: string | null;
  /** The traveller on the trip; null before the conversion and once off the trip. */
  pilgrim_id: string | null;
  /** The pilgrim this person was converted to; stays when they leave the trip. */
  previous_pilgrim_id: string | null;
}

export interface HajjRegistrationRow {
  id: string;
  registration_number: string;
  status: string;
  source: string | null;
  created_at: string;
  consent_at: string | null;
  companion_count: number;
  contact_first_name: string;
  contact_last_name: string;
  contact_email: string;
  contact_phone: string;
  status_reason: string | null;
  street: string | null;
  house_number: string | null;
  postal_code: string | null;
  city: string | null;
  country_code: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  emergency_contact_relationship: string | null;
  package_id: string | null;
  room_type: string | null;
  nusuk_reference: string | null;
  nusuk_confirmation_path: string | null;
  trip_id: string | null;
  package_request_sent_at: string | null;
  reminder_count: number;
  submitted_at: string | null;
  customer_updated_at: string | null;
  season: {
    id: string;
    label: string;
    slug: string;
    hijri_year: number | null;
    max_persons: number;
    content?: unknown;
  } | null;
  extras?: unknown;
  persons: HajjRegistrationPersonRow[] | null;
}
