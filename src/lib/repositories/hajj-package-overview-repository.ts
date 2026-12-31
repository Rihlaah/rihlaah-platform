import { HajjPackageRepositoryError } from '@/lib/services/hajj-packages/hajj-package-errors';

import type { PackageScope, PackageTarget } from './hajj-package-repository';
import type { OverviewPackageRow } from '@/lib/services/hajj-overview/overview-rows';
import type {
  EditorOverviewRow,
  OverviewSaveArgs,
} from '@/lib/services/hajj-overview-editor/overview-editor-rows';
import type { SupabaseClient } from '@supabase/supabase-js';

// The hotels, flights and prices of the packages of a Hajj season. These are queries of their own
// on purpose: the tables and the period columns are newer than the package screens, so no other
// read may depend on them.

const AIRPORT_EMBED = (way: 'outbound' | 'return', end: 'departure' | 'arrival', columns: string) =>
  `${way}_${end}_airport:airports!hajj_package_flights_${way}_${end}_airport_id_fkey(${columns})`;

const airportEmbeds = (columns: string): string =>
  [
    AIRPORT_EMBED('outbound', 'departure', columns),
    AIRPORT_EMBED('outbound', 'arrival', columns),
    AIRPORT_EMBED('return', 'departure', columns),
    AIRPORT_EMBED('return', 'arrival', columns),
  ].join(', ');

const PRICE_COLUMNS = 'price_1_person, price_2_person, price_3_person, price_4_person';
const TIME_COLUMNS = `outbound_departure_time, outbound_arrival_time, outbound_arrival_day_offset,
  return_departure_time, return_arrival_time, return_arrival_day_offset`;

const PUBLIC_COLUMNS = `id, name, category, room_types, start_date, end_date,
  hajj_package_stays(check_in_date, check_out_date, sort_order,
    accommodations(name, stars, image_url, distance_to_mosque_meters, cities(name))),
  hajj_package_flights(flight_price, note, sort_order, ${PRICE_COLUMNS}, ${TIME_COLUMNS},
    airlines(id, name, iata_code), ${airportEmbeds('city, iata_code')})`;

const EDITOR_COLUMNS = `start_date, end_date,
  hajj_package_stays(accommodation_id, check_in_date, check_out_date, sort_order,
    accommodations(name, city_id, cities(name))),
  hajj_package_flights(airline_id, flight_price, note, sort_order, ${PRICE_COLUMNS},
    outbound_departure_airport_id, outbound_arrival_airport_id,
    return_departure_airport_id, return_arrival_airport_id, ${TIME_COLUMNS},
    airlines(name), ${airportEmbeds('city, name')})`;

function failed(error: { code?: string; message: string }): HajjPackageRepositoryError {
  return new HajjPackageRepositoryError(error.code ?? '', error.message);
}

/** The active packages of a season with their stays and flights, in the order of the page. */
export async function listPublicOverviewRows(
  client: SupabaseClient,
  scope: PackageScope,
): Promise<OverviewPackageRow[]> {
  const { data, error } = await client
    .from('hajj_packages')
    .select(PUBLIC_COLUMNS)
    .eq('organization_id', scope.organizationId)
    .eq('season_id', scope.seasonId)
    .eq('is_active', true)
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true });
  if (error) {
    throw failed(error);
  }
  return (data ?? []) as unknown as OverviewPackageRow[];
}

/**
 * The logo per airline id. Its own read, never part of the columns above: a backend without
 * `airlines.image_url` must still answer the packages.
 */
export async function listAirlineImages(
  client: SupabaseClient,
  airlineIds: string[],
): Promise<Map<string, string>> {
  if (airlineIds.length === 0) {
    return new Map();
  }
  const { data, error } = await client
    .from('airlines')
    .select('id, image_url')
    .in('id', airlineIds);
  if (error) {
    throw failed(error);
  }
  const rows = (data ?? []) as { id: string; image_url: string | null }[];
  return new Map(rows.flatMap((row) => (row.image_url ? [[row.id, row.image_url]] : [])));
}

/** One package as its editor shows it, with the signed-in organiser's client. */
export async function findEditorOverviewRow(
  client: SupabaseClient,
  target: PackageTarget,
): Promise<EditorOverviewRow | null> {
  const { data, error } = await client
    .from('hajj_packages')
    .select(EDITOR_COLUMNS)
    .eq('organization_id', target.organizationId)
    .eq('season_id', target.seasonId)
    .eq('id', target.packageId)
    .maybeSingle();
  if (error) {
    throw failed(error);
  }
  return data as unknown as EditorOverviewRow | null;
}

/** Replaces period, stays and flights in one transaction. */
export async function saveOverview(
  client: SupabaseClient,
  packageId: string,
  args: OverviewSaveArgs,
): Promise<void> {
  const { error } = await client.rpc('rpc_save_hajj_package_overview', {
    p_package_id: packageId,
    ...args,
  });
  if (error) {
    throw failed(error);
  }
}
