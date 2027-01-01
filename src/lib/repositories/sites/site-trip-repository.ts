import 'server-only';

import { todayInTimeZone } from '@/lib/helpers/trip-archive';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { UMRAH_TRIP_TYPE } from '@/lib/utils/trip-type';
import { standardHotels } from '@/lib/utils/upgrade-hotels';

import { rowOrThrow, rowsOrThrow } from './site-read-result';

import type { OrgSettings, TripSettings } from '@/lib/services/booking/booking-page-config';
import type { RoomTypeRecord } from '@/lib/services/booking/room-type-grouping';

// Card #756: the trip reads of the site API. Every read is scoped to the
// organization of the site key, names its columns, and matches a trip by its
// exact slug (no trip_code or name fallback as the booking page has).
// Card #766: a Hajj trip is never on a site.

export interface SiteTripRow {
  id: string;
  slug: string | null;
  trip_name: string;
  trip_code: string | null;
  start_date: string;
  end_date: string;
  description: string | null;
}

export interface SiteAccommodationRow {
  id: string;
  city: string | null;
  hotel_name: string | null;
  check_in_date: string | null;
  /** Card #854: read for the night counts of the texts; not part of the public API. */
  first_night_date?: string | null;
  check_out_date: string | null;
  check_in_time: string | null;
  check_out_time: string | null;
  time_zone: string | null;
  /** Card #801: set on an upgrade hotel; template variables skip it. */
  upgrade_of_id?: string | null;
}

export type SiteRoomTypeRow = RoomTypeRecord & {
  price_label: string | null;
};

const TRIP_COLUMNS = 'id, slug, trip_name, trip_code, start_date, end_date, description';
const OPEN_TRIP_COLUMNS = `${TRIP_COLUMNS}, trip_booking_settings!inner(enable_booking_url, trip_is_bookable, is_sold_out, modal_config_override)`;
const TRIP_SETTINGS_COLUMNS =
  'modal_config_override, longinfo_override, faq, persons_config_override, deposit_enabled, deposit_percentage, roomtypes_config_override, extras_config_override, payment_providers, enable_booking_url, trip_is_bookable, is_sold_out';
const ORG_SETTINGS_COLUMNS =
  'branding_background_color, branding_header_background_color, branding_logo_url, branding_secondary_color, branding_header_image_url, branding_text_color, branding_button_color, modal_config, longinfo_default, faq_default, persons_config, deposit_enabled_default, deposit_percentage_default, roomtypes_config, default_room_config, extras_config, payment_providers_default';
const ACCOMMODATION_COLUMNS =
  'id, city, hotel_name, check_in_date, first_night_date, check_out_date, check_in_time, check_out_time, time_zone, upgrade_of_id';
const ROOM_TYPE_COLUMNS =
  'id, accommodation_id, room_type, price_per_person, is_bookable, places, price_label, description_1, description_2, description_3';

export interface OpenTripRow extends SiteTripRow {
  trip_booking_settings: {
    enable_booking_url: boolean | null;
    trip_is_bookable: boolean | null;
    is_sold_out: boolean | null;
    modal_config_override: unknown;
  };
}

/** What `findOpenTripRows` leaves out unless asked: trips that departed, trips whose booking is switched off. */
export interface TripListScope {
  includePast?: boolean;
  includeClosed?: boolean;
}

/**
 * Trips of the organization by start date. By default only those with both booking switches on that have not
 * departed (the list a site always got); the scope widens it to past trips and/or trips that are not bookable.
 */
export async function findOpenTripRows(
  organizationId: string,
  scope: TripListScope = {},
): Promise<OpenTripRow[]> {
  let query = getSupabaseAdmin()
    .from('trips')
    .select(OPEN_TRIP_COLUMNS)
    .eq('organization_id', organizationId)
    .eq('type', UMRAH_TRIP_TYPE);
  if (!scope.includeClosed) {
    query = query.eq('trip_booking_settings.enable_booking_url', true);
    if (!scope.includePast) {
      query = query.eq('trip_booking_settings.trip_is_bookable', true);
    }
  }
  if (!scope.includePast) {
    query = query.gt('start_date', todayInTimeZone());
  }
  const result = await query.order('start_date', { ascending: true });
  return rowsOrThrow<OpenTripRow>(result, 'open trips');
}

export async function findTripBySlug(input: {
  organizationId: string;
  slug: string;
}): Promise<SiteTripRow | null> {
  const result = await getSupabaseAdmin()
    .from('trips')
    .select(TRIP_COLUMNS)
    .eq('organization_id', input.organizationId)
    .eq('slug', input.slug)
    .eq('type', UMRAH_TRIP_TYPE)
    .limit(1)
    .maybeSingle();
  return rowOrThrow<SiteTripRow>(result, 'trip by slug');
}

export async function findTripSettings(tripId: string): Promise<TripSettings | null> {
  const result = await getSupabaseAdmin()
    .from('trip_booking_settings')
    .select(TRIP_SETTINGS_COLUMNS)
    .eq('trip_id', tripId)
    .maybeSingle();
  return rowOrThrow<TripSettings>(result, 'trip settings');
}

export async function findOrganizationBookingSettings(
  organizationId: string,
): Promise<OrgSettings | null> {
  const result = await getSupabaseAdmin()
    .from('organization_booking_settings')
    .select(ORG_SETTINGS_COLUMNS)
    .eq('organization_id', organizationId)
    .maybeSingle();
  return rowOrThrow<OrgSettings>(result, 'organization settings');
}

export async function findAccommodations(tripId: string): Promise<SiteAccommodationRow[]> {
  const result = await getSupabaseAdmin()
    .from('trip_accommodations')
    .select(ACCOMMODATION_COLUMNS)
    .eq('trip_id', tripId)
    .order('check_in_date', { ascending: true });
  return rowsOrThrow<SiteAccommodationRow>(result, 'accommodations');
}

/** The rows the booking page offers: priced above zero and bookable. */
export async function findOfferedRoomTypes(accommodationIds: string[]): Promise<SiteRoomTypeRow[]> {
  if (accommodationIds.length === 0) {
    return [];
  }
  const result = await getSupabaseAdmin()
    .from('room_type_counts')
    .select(ROOM_TYPE_COLUMNS)
    .in('accommodation_id', accommodationIds)
    .gt('price_per_person', 0)
    .eq('is_bookable', true);
  return rowsOrThrow<SiteRoomTypeRow>(result, 'room types');
}

/** Every room_type_counts id of the trip's accommodations, bookable or not. */
export async function findTripRoomTypeIds(tripId: string): Promise<Set<string>> {
  const accommodations = rowsOrThrow<{ id: string }>(
    await getSupabaseAdmin().from('trip_accommodations').select('id').eq('trip_id', tripId),
    'trip accommodation ids',
  );
  if (accommodations.length === 0) {
    return new Set();
  }
  const rooms = rowsOrThrow<{ id: string }>(
    await getSupabaseAdmin()
      .from('room_type_counts')
      .select('id')
      .in(
        'accommodation_id',
        accommodations.map((accommodation) => accommodation.id),
      ),
    'trip room type ids',
  );
  return new Set(rooms.map((room) => room.id));
}

/** The lowest bookable price per person of each trip (trips without one are absent). */
export async function findMinPricePerTrip(tripIds: string[]): Promise<Map<string, number>> {
  const minPrices = new Map<string, number>();
  if (tripIds.length === 0) {
    return minPrices;
  }
  const accommodations = rowsOrThrow<{ id: string; trip_id: string; upgrade_of_id?: string }>(
    await getSupabaseAdmin()
      .from('trip_accommodations')
      .select('id, trip_id, upgrade_of_id')
      .in('trip_id', tripIds),
    'accommodations of trips',
  );
  // Card #802: the price of a trip comes from its standard hotels only.
  const tripOf = new Map(standardHotels(accommodations).map((row) => [row.id, row.trip_id]));
  const rooms = await findOfferedRoomTypes([...tripOf.keys()]);
  for (const room of rooms) {
    const tripId = tripOf.get(room.accommodation_id);
    const current = tripId ? minPrices.get(tripId) : undefined;
    if (tripId && (current === undefined || Number(room.price_per_person) < current)) {
      minPrices.set(tripId, Number(room.price_per_person));
    }
  }
  return minPrices;
}
