// Card #683: the rows as the database returns them (contract (a), (b), (c) of the dashboard).
// Only the repository and the mapper know these shapes.

import type { HajjDocumentRequirement } from '@/lib/types/hajj';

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
  is_main_applicant: boolean;
  first_name: string;
  last_name: string;
  gender: 'male' | 'female' | null;
  email: string | null;
  phone: string | null;
  passport_number: string | null;
  passport_path: string | null;
  photo_path: string | null;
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
  season: {
    id: string;
    label: string;
    slug: string;
    hijri_year: number | null;
    passport_copy_requirement?: HajjDocumentRequirement | null;
    photo_requirement?: HajjDocumentRequirement | null;
    content?: unknown;
  } | null;
  extras?: unknown;
  persons: HajjRegistrationPersonRow[] | null;
}
