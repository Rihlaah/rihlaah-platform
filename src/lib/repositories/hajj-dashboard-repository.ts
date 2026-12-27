import { HAJJ_TRIP_TYPE } from '@/lib/utils/trip-type';

import type {
  HajjCountRpcRow,
  HajjListRpcRow,
  HajjRegistrationRow,
  HajjSeasonRow,
} from '@/lib/services/hajj-dashboard/hajj-dashboard-rows';
import type { HajjListFilter } from '@/lib/services/hajj-dashboard/list-filters';
import type { SupabaseClient } from '@supabase/supabase-js';

// Card #683: reads of the organiser Hajj dashboard. Every function takes the SIGNED-IN user's client
// (cookie or bearer session), never the service role: RLS is the authorisation. An admin sees every
// organisation, so callers always pass the organisation they show.

const SEASON_COLUMNS =
  'id, label, slug, hijri_year, status, expected_start_date, expected_end_date, content, hajj_registrations(count)';

const REGISTRATION_COLUMNS = `id, registration_number, status, status_reason, source, created_at,
  consent_at, companion_count, contact_first_name, contact_last_name, contact_email, contact_phone,
  street, house_number, postal_code, city, country_code, emergency_contact_name,
  emergency_contact_phone, emergency_contact_relationship, package_id, package:hajj_packages(name, trip:trips(name:trip_name)), room_type, nusuk_reference,
  nusuk_confirmation_path, trip_id, package_check_requested_at, package_reminder_count,
  package_reported_at, reported_person_count, details_requested_at, details_reminder_count,
  details_submitted_at, customer_updated_at, extras,
  season:hajj_seasons(id, label, slug, hijri_year, max_persons, content),
  persons:hajj_registration_persons(id, sort_order, person_type, relationship, is_main_applicant,
    first_name, last_name, gender, date_of_birth, nationality, email, phone, nusuk_account_email,
    passport_number, passport_expiry_date, passport_path, photo_path, room_type,
    pilgrim_id, previous_pilgrim_id)`;

/** Everything is listed for a filter that is left out. */
export interface HajjRegistrationListParams extends Partial<HajjListFilter> {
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

/** Card #766: an organisation keeps its Hajj trips when the module is switched off. */
export async function fetchOrganizationHasHajjTrips(
  client: SupabaseClient,
  organizationId: string,
): Promise<boolean> {
  const { data, error } = await client
    .from('trips')
    .select('id')
    .eq('organization_id', organizationId)
    .eq('type', HAJJ_TRIP_TYPE)
    .limit(1);
  if (error) {
    throw failed('looking for Hajj trips', error);
  }
  return (data ?? []).length > 0;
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
    p_view: params.view ?? 'all',
  });
  if (error) {
    throw failed('listing the registrations', error);
  }
  return (data ?? []) as HajjListRpcRow[];
}

/** Card #764: one registration as the list shows it, with the check of its details. */
export async function fetchListedRegistration(
  client: SupabaseClient,
  seasonId: string,
  registrationId: string,
): Promise<HajjListRpcRow | undefined> {
  const { data, error } = await client.rpc('rpc_list_hajj_registrations', {
    p_season_id: seasonId,
    p_registration_ids: [registrationId],
  });
  if (error) {
    throw failed('checking the details of the registration', error);
  }
  return ((data ?? []) as HajjListRpcRow[])[0];
}

/** Card #764: how many registrations and travellers each view of a season holds. */
export async function countHajjRegistrationViews(
  client: SupabaseClient,
  { seasonId, search }: { seasonId: string; search: string },
): Promise<HajjCountRpcRow[]> {
  const { data, error } = await client.rpc('rpc_count_hajj_registrations', {
    p_season_id: seasonId,
    p_search: search === '' ? null : search,
  });
  if (error) {
    throw failed('counting the registrations', error);
  }
  return (data ?? []) as HajjCountRpcRow[];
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

const EXTRAS_PAGE_SIZE = 1000;

/** The `extras` of every registration of a season, by registration id (read as the signed-in user). */
export async function fetchHajjRegistrationExtras(
  client: SupabaseClient,
  seasonId: string,
): Promise<Map<string, unknown>> {
  const extrasById = new Map<string, unknown>();
  for (let from = 0; ; from += EXTRAS_PAGE_SIZE) {
    const { data, error } = await client
      .from('hajj_registrations')
      .select('id, extras')
      .eq('season_id', seasonId)
      .order('id')
      .range(from, from + EXTRAS_PAGE_SIZE - 1);
    if (error) {
      throw failed('reading the answers', error);
    }
    for (const row of data ?? []) {
      extrasById.set(row.id as string, row.extras);
    }
    if ((data ?? []).length < EXTRAS_PAGE_SIZE) {
      return extrasById;
    }
  }
}
