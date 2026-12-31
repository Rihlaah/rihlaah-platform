import type { PackageScope } from './hajj-package-repository';
import type { OverviewPackageRow } from '@/lib/services/hajj-overview/overview-rows';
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
    airlines(name, iata_code), ${airportEmbeds('city, iata_code')})`;

function failed(error: { message: string }): Error {
  return new Error(`packages overview read failed: ${error.message}`);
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
