import 'server-only';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { HajjSeasonStatus, StoredHajjDocumentRequirement } from '@/lib/types/hajj';

// Public Hajj page reads (card #683). Service-role client, explicit columns.
// Table and column names follow rihlaah-backend's hajj migration.

export interface HajjOrganizationRow {
  id: string;
  slug: string;
  company_name: string | null;
  email: string | null;
  phone: string | null;
  hajj_enabled: boolean;
  address: string | null;
  postal_code: string | null;
  city: string | null;
  coc_number: string | null;
  vat_number: string | null;
}

export interface HajjOrganizationSettingsRow {
  checkout_template: string | null;
  favicon_url: string | null;
  branding_logo_url: string | null;
  branding_header_background_color: string | null;
  branding_background_color: string | null;
  branding_button_color: string | null;
  branding_text_color: string | null;
  branding_header_image_url: string | null;
  ga_measurement_id: string | null;
  gtm_container_id: string | null;
  meta_pixel_id: string | null;
}

export interface HajjSeasonRow {
  id: string;
  organization_id: string;
  label: string;
  slug: string;
  hijri_year: number;
  expected_start_date: string;
  expected_end_date: string;
  registration_opens_at: string | null;
  registration_closes_at: string | null;
  status: HajjSeasonStatus;
  min_age: number | null;
  max_persons: number;
  privacy_url: string | null;
  contact: { whatsapp_number?: string | null; community_url?: string | null } | null;
  saudi_partner_names: string[] | null;
  passport_copy_requirement: StoredHajjDocumentRequirement;
  photo_requirement: StoredHajjDocumentRequirement;
  content: unknown;
  features?: unknown;
}

const ORGANIZATION_COLUMNS =
  'id, slug, company_name, email, phone, hajj_enabled, address, postal_code, city, coc_number, vat_number';
const SETTINGS_COLUMNS =
  'checkout_template, favicon_url, branding_logo_url, branding_header_background_color, branding_background_color, branding_button_color, branding_text_color, branding_header_image_url, ga_measurement_id, gtm_container_id, meta_pixel_id';
const SEASON_COLUMNS =
  'id, organization_id, label, slug, hijri_year, expected_start_date, expected_end_date, registration_opens_at, registration_closes_at, status, min_age, max_persons, privacy_url, contact, saudi_partner_names, passport_copy_requirement, photo_requirement, content, features';

/** An active organization with the Hajj module on, or null. */
export async function findHajjOrganizationBySlug(
  organizationSlug: string,
): Promise<HajjOrganizationRow | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('organizations')
    .select(ORGANIZATION_COLUMNS)
    .eq('slug', organizationSlug)
    .eq('status', 'active')
    .eq('hajj_enabled', true)
    .maybeSingle<HajjOrganizationRow>();
  return error ? null : data;
}

/** Card #756: the same rule by id, for the site API (the organization of a site key). */
export async function findHajjOrganizationById(
  organizationId: string,
): Promise<HajjOrganizationRow | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('organizations')
    .select(ORGANIZATION_COLUMNS)
    .eq('id', organizationId)
    .eq('status', 'active')
    .eq('hajj_enabled', true)
    .maybeSingle<HajjOrganizationRow>();
  return error ? null : data;
}

export async function findHajjOrganizationSettings(
  organizationId: string,
): Promise<HajjOrganizationSettingsRow | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('organization_booking_settings')
    .select(SETTINGS_COLUMNS)
    .eq('organization_id', organizationId)
    .maybeSingle<HajjOrganizationSettingsRow>();
  return error ? null : data;
}

/** The season, whatever its status: the caller decides who may see a draft. */
export async function findHajjSeasonBySlug(
  organizationId: string,
  seasonSlug: string,
): Promise<HajjSeasonRow | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('hajj_seasons')
    .select(SEASON_COLUMNS)
    .eq('organization_id', organizationId)
    .eq('slug', seasonSlug)
    .maybeSingle<HajjSeasonRow>();
  return error ? null : data;
}

/** Card #756: the published seasons of an organization, by expected start date. Throws on a failed read. */
export async function findPublishedHajjSeasons(organizationId: string): Promise<HajjSeasonRow[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('hajj_seasons')
    .select(SEASON_COLUMNS)
    .eq('organization_id', organizationId)
    .eq('status', 'published')
    .order('expected_start_date', { ascending: true });
  if (error) {
    console.error('[hajj] published seasons read failed', error);
    throw new Error('published hajj seasons read failed');
  }
  return (data ?? []) as HajjSeasonRow[];
}
