import { HajjPackageRepositoryError } from '@/lib/services/hajj-packages/hajj-package-errors';
import { HAJJ_TRIP_TYPE } from '@/lib/utils/trip-type';

import type {
  HajjPackagePayload,
  HajjPackageRow,
  HajjPackageTripRow,
} from '@/lib/services/hajj-packages/hajj-package-rows';
import type { SupabaseClient } from '@supabase/supabase-js';

// Card #765: reads and writes of the packages of a Hajj season. Every function takes the SIGNED-IN
// user's client, never the service role: RLS decides. Every statement names the organisation and
// the season, so a package of another season is never touched.

const TRIP_COLUMNS = 'id, trip_name, start_date, end_date';
const PACKAGE_COLUMNS = `id, name, nusuk_package_name, category, room_types, trip_id, sort_order,
  is_active, trips(${TRIP_COLUMNS}), hajj_registrations(count)`;

export interface PackageScope {
  organizationId: string;
  seasonId: string;
}

export interface PackageTarget extends PackageScope {
  packageId: string;
}

export type HajjPackagePatch = HajjPackagePayload | { is_active: boolean };

function failed(error: { code?: string; message: string }): HajjPackageRepositoryError {
  return new HajjPackageRepositoryError(error.code ?? '', error.message);
}

export async function listPackageRows(
  client: SupabaseClient,
  scope: PackageScope,
): Promise<HajjPackageRow[]> {
  const { data, error } = await client
    .from('hajj_packages')
    .select(PACKAGE_COLUMNS)
    .eq('organization_id', scope.organizationId)
    .eq('season_id', scope.seasonId)
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true });
  if (error) {
    throw failed(error);
  }
  return (data ?? []) as unknown as HajjPackageRow[];
}

export async function findPackageRow(
  client: SupabaseClient,
  target: PackageTarget,
): Promise<HajjPackageRow | null> {
  const { data, error } = await client
    .from('hajj_packages')
    .select(PACKAGE_COLUMNS)
    .eq('organization_id', target.organizationId)
    .eq('season_id', target.seasonId)
    .eq('id', target.packageId)
    .maybeSingle();
  if (error) {
    throw failed(error);
  }
  return (data as unknown as HajjPackageRow | null) ?? null;
}

export async function insertPackageRow(
  client: SupabaseClient,
  scope: PackageScope,
  payload: HajjPackagePayload,
): Promise<HajjPackageRow> {
  const { data, error } = await client
    .from('hajj_packages')
    .insert({ ...payload, organization_id: scope.organizationId, season_id: scope.seasonId })
    .select(PACKAGE_COLUMNS)
    .single();
  if (error) {
    throw failed(error);
  }
  return data as unknown as HajjPackageRow;
}

/** Null when no row was changed: RLS refused the write. */
export async function updatePackageRow(
  client: SupabaseClient,
  target: PackageTarget,
  patch: HajjPackagePatch,
): Promise<HajjPackageRow | null> {
  const { data, error } = await client
    .from('hajj_packages')
    .update(patch)
    .eq('organization_id', target.organizationId)
    .eq('season_id', target.seasonId)
    .eq('id', target.packageId)
    .select(PACKAGE_COLUMNS)
    .maybeSingle();
  if (error) {
    throw failed(error);
  }
  return (data as unknown as HajjPackageRow | null) ?? null;
}

/** False when no row was deleted: RLS refused. A package in use is a foreign key error. */
export async function deletePackageRow(
  client: SupabaseClient,
  target: PackageTarget,
): Promise<boolean> {
  const { data, error } = await client
    .from('hajj_packages')
    .delete()
    .eq('organization_id', target.organizationId)
    .eq('season_id', target.seasonId)
    .eq('id', target.packageId)
    .select('id')
    .maybeSingle();
  if (error) {
    throw failed(error);
  }
  return data !== null;
}

/** The trips a package can be linked to: the Hajj trips of the organisation. */
export async function listHajjTripRows(
  client: SupabaseClient,
  organizationId: string,
): Promise<HajjPackageTripRow[]> {
  const { data, error } = await client
    .from('trips')
    .select(TRIP_COLUMNS)
    .eq('organization_id', organizationId)
    .eq('type', HAJJ_TRIP_TYPE)
    .order('start_date', { ascending: true });
  if (error) {
    throw failed(error);
  }
  return (data ?? []) as unknown as HajjPackageTripRow[];
}
