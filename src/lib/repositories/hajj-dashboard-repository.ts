import type {
  HajjListRpcRow,
  HajjRegistrationRow,
  HajjSeasonRow,
} from '@/lib/services/hajj-dashboard/hajj-dashboard-rows';
import type { SupabaseClient } from '@supabase/supabase-js';

// Card #683: reads of the organiser Hajj dashboard. Every function takes the SIGNED-IN user's client
// (cookie or bearer session), never the service role: RLS is the authorisation. An admin sees every
// organisation, so callers always pass the organisation they show.

const SEASON_COLUMNS =
  'id, label, slug, hijri_year, status, expected_start_date, expected_end_date, hajj_registrations(count)';

const REGISTRATION_COLUMNS = `id, registration_number, status, source, created_at, consent_at, companion_count,
  contact_first_name, contact_last_name, contact_email, contact_phone,
  season:hajj_seasons(id, label, slug, hijri_year, passport_copy_requirement, photo_requirement),
  persons:hajj_registration_persons(id, sort_order, is_main_applicant, first_name, last_name, gender,
    email, phone, passport_number, passport_path, photo_path)`;

export interface HajjRegistrationListParams {
  seasonId: string;
  search: string;
  limit: number;
  offset: number;
}

function failed(action: string, error: { message: string }): Error {
  return new Error(`Hajj dashboard: ${action} failed: ${error.message}`);
}

export async function fetchOrganizationHajjEnabled(
  client: SupabaseClient,
  organizationId: string,
): Promise<boolean> {
  const { data, error } = await client
    .from('organizations')
    .select('hajj_enabled')
    .eq('id', organizationId)
    .maybeSingle();
  if (error) {
    throw failed('reading the module flag', error);
  }
  return data?.hajj_enabled === true;
}

export async function fetchHajjSeasonRows(
  client: SupabaseClient,
  organizationId: string,
): Promise<HajjSeasonRow[]> {
  const { data, error } = await client
    .from('hajj_seasons')
    .select(SEASON_COLUMNS)
    .eq('organization_id', organizationId)
    .order('expected_start_date', { ascending: false });
  if (error) {
    throw failed('reading the seasons', error);
  }
  return (data ?? []) as unknown as HajjSeasonRow[];
}

export async function listHajjRegistrationRows(
  client: SupabaseClient,
  params: HajjRegistrationListParams,
): Promise<HajjListRpcRow[]> {
  const search = params.search.trim();
  const { data, error } = await client.rpc('rpc_list_hajj_registrations', {
    p_season_id: params.seasonId,
    p_search: search === '' ? null : search,
    p_limit: params.limit,
    p_offset: params.offset,
  });
  if (error) {
    throw failed('listing the registrations', error);
  }
  return (data ?? []) as HajjListRpcRow[];
}

export async function fetchHajjRegistrationRow(
  client: SupabaseClient,
  registrationId: string,
): Promise<HajjRegistrationRow | null> {
  const { data, error } = await client
    .from('hajj_registrations')
    .select(REGISTRATION_COLUMNS)
    .eq('id', registrationId)
    .maybeSingle();
  if (error) {
    throw failed('reading the registration', error);
  }
  return (data as unknown as HajjRegistrationRow | null) ?? null;
}
