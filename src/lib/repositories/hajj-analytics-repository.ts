import type {
  HajjOrganizationRow,
  HajjOrganizationSettingsRow,
  HajjSeasonRow,
} from '@/lib/repositories/hajj-season-repository';
import type { HajjAnalyticsSummary } from '@/lib/services/hajj-analytics-dashboard/analytics-types';
import type { SupabaseClient } from '@supabase/supabase-js';

// Card #687: reads of the organiser's Hajj analytics. Every function takes the SIGNED-IN user's
// client, never the service role: RLS decides who sees which season's events.

const ORGANIZATION_COLUMNS = 'id, slug, company_name, email, phone, hajj_enabled';
const SETTINGS_COLUMNS = 'checkout_template';
const NO_SETTINGS: HajjOrganizationSettingsRow = {
  checkout_template: null,
  favicon_url: null,
  branding_logo_url: null,
  branding_header_background_color: null,
  branding_background_color: null,
  branding_button_color: null,
  branding_text_color: null,
  branding_header_image_url: null,
  ga_measurement_id: null,
  gtm_container_id: null,
  meta_pixel_id: null,
};
const SEASON_COLUMNS =
  'id, organization_id, label, slug, hijri_year, expected_start_date, expected_end_date, registration_opens_at, registration_closes_at, status, min_age, max_persons, privacy_url, contact, saudi_partner_names, passport_copy_requirement, photo_requirement, content, created_at';

export interface HajjAnalyticsSeasonSource {
  organization: HajjOrganizationRow;
  settings: HajjOrganizationSettingsRow | null;
  season: HajjSeasonRow;
  /** When the season was created: the default start of "Hele seizoen". */
  seasonCreatedAt: string;
}

export interface HajjAnalyticsSummaryParams {
  seasonId: string;
  from: Date;
  to: Date;
}

function failed(action: string, error: { message: string }): Error {
  return new Error(`Hajj analytics: ${action} failed: ${error.message}`);
}

async function readOrganization(client: SupabaseClient, organizationId: string) {
  const { data, error } = await client
    .from('organizations')
    .select(ORGANIZATION_COLUMNS)
    .eq('id', organizationId)
    .maybeSingle();
  if (error) {
    throw failed('reading the organisation', error);
  }
  return (data as HajjOrganizationRow | null) ?? null;
}

// Only the checkout template matters here (it decides which texts the public page shows).
async function readSettings(client: SupabaseClient, organizationId: string) {
  const { data, error } = await client
    .from('organization_booking_settings')
    .select(SETTINGS_COLUMNS)
    .eq('organization_id', organizationId)
    .maybeSingle();
  if (error) {
    throw failed('reading the organisation settings', error);
  }
  return data ? { ...NO_SETTINGS, checkout_template: data.checkout_template ?? null } : null;
}

async function readSeason(client: SupabaseClient, organizationId: string, seasonId: string) {
  const { data, error } = await client
    .from('hajj_seasons')
    .select(SEASON_COLUMNS)
    .eq('organization_id', organizationId)
    .eq('id', seasonId)
    .maybeSingle();
  if (error) {
    throw failed('reading the season', error);
  }
  return (data as (HajjSeasonRow & { created_at: string }) | null) ?? null;
}

/** The organisation, its template and one season, as the public page would resolve its texts. */
export async function fetchHajjAnalyticsSeasonSource(
  client: SupabaseClient,
  organizationId: string,
  seasonId: string,
): Promise<HajjAnalyticsSeasonSource | null> {
  const [organization, settings, season] = await Promise.all([
    readOrganization(client, organizationId),
    readSettings(client, organizationId),
    readSeason(client, organizationId, seasonId),
  ]);
  if (!organization || !season) {
    return null;
  }
  const { created_at: seasonCreatedAt, ...seasonRow } = season;
  return { organization, settings, season: seasonRow, seasonCreatedAt };
}

/** The summary of one season and range; null when the caller cannot see the season. */
export async function fetchHajjAnalyticsSummary(
  client: SupabaseClient,
  params: HajjAnalyticsSummaryParams,
): Promise<HajjAnalyticsSummary | null> {
  const { data, error } = await client.rpc('rpc_hajj_analytics_summary', {
    p_season_id: params.seasonId,
    p_from: params.from.toISOString(),
    p_to: params.to.toISOString(),
  });
  if (error) {
    throw failed('reading the summary', error);
  }
  return (data as HajjAnalyticsSummary | null) ?? null;
}
