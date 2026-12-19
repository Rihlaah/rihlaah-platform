import { HajjSeasonRepositoryError } from '@/lib/services/hajj-seasons/hajj-season-errors';

import type {
  HajjSeasonPayload,
  HajjSeasonRow,
} from '@/lib/services/hajj-seasons/hajj-season-rows';
import type { SupabaseClient } from '@supabase/supabase-js';

// Card #683: reads and writes of an organisation's Hajj seasons. Every function takes the
// SIGNED-IN user's client, never the service role: RLS decides (an organiser writes, an admin only
// reads). Every statement names the organisation, so an admin acting for one never touches another.

const SEASON_COLUMNS = `id, slug, label, hijri_year, status, expected_start_date, expected_end_date,
  registration_opens_at, registration_closes_at, contact, saudi_partner_names, privacy_url,
  passport_copy_requirement, photo_requirement, max_persons, features, content, hajj_registrations(count)`;

export type HajjSeasonPatch = Partial<HajjSeasonPayload> | { status: 'draft' | 'published' };

function failed(error: { code?: string; message: string }): HajjSeasonRepositoryError {
  return new HajjSeasonRepositoryError(error.code ?? '', error.message);
}

export async function listSeasonRows(
  client: SupabaseClient,
  organizationId: string,
): Promise<HajjSeasonRow[]> {
  const { data, error } = await client
    .from('hajj_seasons')
    .select(SEASON_COLUMNS)
    .eq('organization_id', organizationId)
    .order('expected_start_date', { ascending: false });
  if (error) {
    throw failed(error);
  }
  return (data ?? []) as unknown as HajjSeasonRow[];
}

export async function findSeasonRow(
  client: SupabaseClient,
  organizationId: string,
  seasonId: string,
): Promise<HajjSeasonRow | null> {
  const { data, error } = await client
    .from('hajj_seasons')
    .select(SEASON_COLUMNS)
    .eq('organization_id', organizationId)
    .eq('id', seasonId)
    .maybeSingle();
  if (error) {
    throw failed(error);
  }
  return (data as unknown as HajjSeasonRow | null) ?? null;
}

export async function findOrganizationSlug(
  client: SupabaseClient,
  organizationId: string,
): Promise<string | null> {
  const { data, error } = await client
    .from('organizations')
    .select('slug')
    .eq('id', organizationId)
    .maybeSingle();
  if (error) {
    throw failed(error);
  }
  return data?.slug ?? null;
}

/** The slug is left out on purpose: the database builds it. */
export async function insertSeasonRow(
  client: SupabaseClient,
  organizationId: string,
  payload: HajjSeasonPayload,
): Promise<HajjSeasonRow> {
  const { data, error } = await client
    .from('hajj_seasons')
    .insert({ ...payload, organization_id: organizationId })
    .select(SEASON_COLUMNS)
    .single();
  if (error) {
    throw failed(error);
  }
  return data as unknown as HajjSeasonRow;
}

/** Null when no row was changed: the season is not visible or RLS refused the write. */
export async function updateSeasonRow(
  client: SupabaseClient,
  target: { organizationId: string; seasonId: string },
  patch: HajjSeasonPatch,
): Promise<HajjSeasonRow | null> {
  const { data, error } = await client
    .from('hajj_seasons')
    .update(patch)
    .eq('organization_id', target.organizationId)
    .eq('id', target.seasonId)
    .select(SEASON_COLUMNS)
    .maybeSingle();
  if (error) {
    throw failed(error);
  }
  return (data as unknown as HajjSeasonRow | null) ?? null;
}
