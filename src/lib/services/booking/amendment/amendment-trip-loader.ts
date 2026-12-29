import {
  isBookableExtra,
  isUpgradeExtra,
  resolveMaxPerPerson,
} from '@/lib/booking-settings/booking-categories';
import { fetchPersonTypesForTrip } from '@/lib/repositories/person-type-settings-repository';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { UMRAH_TRIP_TYPE } from '@/lib/utils/trip-type';

import { AmendmentDataError } from './amendment-errors';

import type { ExtraOffer, RoomTypeOffer, TripOffer, TripSummary } from './amendment-types';
import type { UpgradeInfo } from '@/lib/booking-amendment/upgrade-rules';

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

/** The trip when it belongs to the organization, else null. Card #766: never a Hajj trip. */
export async function fetchOrganizationTrip(
  tripId: string,
  organizationId: string,
): Promise<TripRow | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('trips')
    .select(TRIP_COLUMNS)
    .eq('id', tripId)
    .eq('organization_id', organizationId)
    .eq('type', UMRAH_TRIP_TYPE)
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

interface HotelRow {
  id: string;
  hotel_name?: string | null;
  city?: string | null;
  upgrade_of_id?: string | null;
}

async function fetchTripHotelRows(client: AdminClient, tripId: string): Promise<HotelRow[]> {
  // `*` so the read keeps working on a database without the upgrade column.
  const { data, error } = await client
    .from('trip_accommodations')
    .select('*')
    .eq('trip_id', tripId);
  if (error) {
    throw new AmendmentDataError(`accommodations read failed: ${error.message}`);
  }
  return (data ?? []) as HotelRow[];
}

/**
 * Card #804: room types come from the standard hotels, never from an upgrade hotel.
 * Card #839: only what the booking page offers too, so bookable and priced above zero.
 */
async function fetchRoomTypeOffers(
  client: AdminClient,
  hotels: HotelRow[],
): Promise<RoomTypeOffer[]> {
  const accommodationIds = hotels.filter((hotel) => !hotel.upgrade_of_id).map((hotel) => hotel.id);
  if (accommodationIds.length === 0) {
    return [];
  }
  const { data, error } = await client
    .from('room_type_counts')
    .select('id, room_type, price_per_person')
    .in('accommodation_id', accommodationIds)
    .gt('price_per_person', 0)
    .eq('is_bookable', true)
    .order('room_type', { ascending: true })
    .order('id', { ascending: true });
  if (error) {
    throw new AmendmentDataError(`room types read failed: ${error.message}`);
  }
  return ((data ?? []) as RoomTypeOffer[]).map((row) => ({
    ...row,
    price_per_person: Number(row.price_per_person) || 0,
  }));
}

function upgradeInfo(raw: RawExtraConfig, hotels: HotelRow[]): UpgradeInfo | null {
  const hotel = hotels.find((row) => row.id === raw.trip_accommodation_id);
  return hotel?.upgrade_of_id
    ? {
        hotel_id: hotel.id,
        hotel_name: hotel.hotel_name ?? '',
        standard_hotel_id: hotel.upgrade_of_id,
        city: hotel.city ?? '',
      }
    : null;
}

/** An upgrade without its hotel on this trip cannot be booked. */
function isOfferable(raw: RawExtraConfig, upgrade: UpgradeInfo | null): boolean {
  return raw.is_active !== false && !(isUpgradeExtra(raw) && !upgrade);
}

function unitPriceOf(raw: RawExtraConfig): number {
  return Number(raw.unit_price ?? raw.price_per_person ?? 0) || 0;
}

function toExtraOffer(raw: RawExtraConfig, hotels: HotelRow[]): ExtraOffer | null {
  const code = raw.code || raw.name;
  const upgrade = isUpgradeExtra(raw) ? upgradeInfo(raw, hotels) : null;
  if (!code || !isOfferable(raw, upgrade)) {
    return null;
  }
  return {
    ...(upgrade && { upgrade }),
    code,
    name: raw.name || code,
    price_type: raw.price_type || 'per_person',
    unit_price: unitPriceOf(raw),
    max_per_person: resolveMaxPerPerson(raw),
  };
}

/** Same source as booking create: trip override, else the organization's config. */
async function fetchExtraOffers(
  client: AdminClient,
  trip: { id: string; organizationId: string },
  hotels: HotelRow[],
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
    .map((extra) => toExtraOffer(extra, hotels))
    .filter((offer): offer is ExtraOffer => offer !== null);
}

/** Today's room prices, extras and person types of a trip. */
export async function loadTripOffer(trip: TripRow): Promise<TripOffer> {
  const client = getSupabaseAdmin();
  const hotels = await fetchTripHotelRows(client, trip.id);
  const [roomTypes, extras, personTypes] = await Promise.all([
    fetchRoomTypeOffers(client, hotels),
    fetchExtraOffers(client, { id: trip.id, organizationId: trip.organization_id }, hotels),
    fetchPersonTypesForTrip(client, trip.organization_id, trip.id),
  ]);
  return {
    trip: toTripSummary(trip),
    roomTypes,
    extras,
    personTypes,
  };
}

export type { TripRow };
