// Card #683: the shape of a `hajj_seasons` row as the organisation's season screens read it.
import type { StoredHajjDocumentRequirement } from '@/lib/types/hajj';

export interface HajjSeasonRow {
  id: string;
  slug: string;
  label: string;
  hijri_year: number;
  status: string;
  expected_start_date: string;
  expected_end_date: string;
  registration_opens_at: string | null;
  registration_closes_at: string | null;
  contact: { whatsapp_number?: string | null; community_url?: string | null } | null;
  saudi_partner_names: string[] | null;
  privacy_url: string | null;
  passport_copy_requirement: StoredHajjDocumentRequirement;
  photo_requirement: StoredHajjDocumentRequirement;
  max_persons: number;
  features?: unknown;
  content?: unknown;
  hajj_registrations: Array<{ count: number }> | null;
}

/** What is written on INSERT and UPDATE: the form's columns, nothing else. */
export interface HajjSeasonPayload {
  label: string;
  hijri_year: number;
  expected_start_date: string;
  expected_end_date: string;
  registration_opens_at: string | null;
  registration_closes_at: string | null;
  contact: { whatsapp_number?: string; community_url?: string };
  saudi_partner_names: string[];
  privacy_url: string | null;
  passport_copy_requirement: StoredHajjDocumentRequirement;
  photo_requirement: StoredHajjDocumentRequirement;
  max_persons: number;
  features: Record<string, unknown>;
  /** The whole content to store: the stored keys plus the organiser's lists. */
  content?: Record<string, unknown>;
}
