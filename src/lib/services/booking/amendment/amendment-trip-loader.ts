import { isBookableExtra, resolveMaxPerPerson } from '@/lib/booking-settings/booking-categories';
import { fetchPersonTypesForTrip } from '@/lib/repositories/person-type-settings-repository';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { AmendmentDataError } from './amendment-errors';

import type { ExtraOffer, RoomTypeOffer, TripOffer, TripSummary } from './amendment-types';

type AdminClient = ReturnType<typeof getSupabaseAdmin>;

interface TripRow {
  id: string;
  trip_name: string | null;
  start_date: string | null;
  end_date: string | null;
  status: string | null;
  organization_id: string;
}

interface RawExtraConfig {
  trip_accommodation_id?: string | null;
  code?: string;
  name?: string;
  price_type?: string;
  unit_price?: number;
  price_per_person?: number;
  is_active?: boolean;
  category?: string | null;
  max_per_person?: number | null;
}

const TRIP_COLUMNS = 'id, trip_name, start_date, end_date, status, organization_id';

export function toTripSummary(row: TripRow): TripSummary {
  return {
    id: row.id,
    name: row.trip_name ?? '',
    start_date: row.start_date,
    end_date: row.end_date,
    status: row.status,
  };
}

/** The trip when it belongs to the organization, else null. */
export async function fetchOrganizationTrip(
  tripId: string,
  organizationId: string,
): Promise<TripRow | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('trips')
    .select(TRIP_COLUMNS)
    .eq('id', tripId)
    .eq('organization_id', organizationId)
    .maybeSingle();
  if (error) {
    throw new AmendmentDataError(`trip read failed: ${error.message}`);
  }
  return (data as TripRow | null) ?? null;
}

export async function fetchTripAccommodationIds(
  client: AdminClient,
  tripId: string,
): Promise<string[]> {
  const { data, error } = await client
    .from('trip_accommodations')
    .select('id')
    .eq('trip_id', tripId);
  if (error) {
    throw new AmendmentDataError(`accommodations read failed: ${error.message}`);
  }
  return ((data ?? []) as Array<{ id: string }>).map((row) => row.id);
}

async function fetchRoomTypeOffers(client: AdminClient, tripId: string): Promise<RoomTypeOffer[]> {
  const accommodationIds = await fetchTripAccommodationIds(client, tripId);
  if (accommodationIds.length === 0) {
    return [];
  }
  const { data, error } = await client
    .from('room_type_counts')
    .select('id, room_type, price_per_person')
    .in('accommodation_id', accommodationIds)
    .order('room_type', { ascending: true });
  if (error) {
    throw new AmendmentDataError(`room types read failed: ${error.message}`);
  }
  return ((data ?? []) as RoomTypeOffer[]).map((row) => ({
    ...row,
    price_per_person: Number(row.price_per_person) || 0,
  }));
}

function toExtraOffer(raw: RawExtraConfig): ExtraOffer | null {
  const code = raw.code || raw.name;
  if (!code || raw.is_active === false) {
    return null;
  }
  return {
    code,
    name: raw.name || code,
    price_type: raw.price_type || 'per_person',
    unit_price: Number(raw.unit_price ?? raw.price_per_person ?? 0) || 0,
    max_per_person: resolveMaxPerPerson(raw),
  };
}

/** Same source as booking create: trip override, else the organization's config. */
async function fetchExtraOffers(
  client: AdminClient,
  trip: { id: string; organizationId: string },
): Promise<ExtraOffer[]> {
  const [tripSettings, orgSettings] = await Promise.all([
    client
      .from('trip_booking_settings')
      .select('extras_config_override')
      .eq('trip_id', trip.id)
      .maybeSingle(),
    client
      .from('organization_booking_settings')
      .select('extras_config')
      .eq('organization_id', trip.organizationId)
      .maybeSingle(),
  ]);
  const raw = tripSettings.data?.extras_config_override || orgSettings.data?.extras_config;
  const list: RawExtraConfig[] = Array.isArray(raw) ? raw : [];
  return list
    .filter(isBookableExtra)
    .map(toExtraOffer)
    .filter((offer): offer is ExtraOffer => offer !== null);
}

/** Today's room prices, extras and person types of a trip. */
export async function loadTripOffer(trip: TripRow): Promise<TripOffer> {
  const client = getSupabaseAdmin();
  const [roomTypes, extras, personTypes] = await Promise.all([
    fetchRoomTypeOffers(client, trip.id),
    fetchExtraOffers(client, { id: trip.id, organizationId: trip.organization_id }),
    fetchPersonTypesForTrip(client, trip.organization_id, trip.id),
  ]);
  return { trip: toTripSummary(trip), roomTypes, extras, personTypes };
}

export type { TripRow };
