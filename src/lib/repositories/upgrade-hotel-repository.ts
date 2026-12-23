import { isUpgradeExtra } from '@/lib/booking-settings/booking-categories';
import { supabase } from '@/lib/supabase/client';

/**
 * Card #801: the hotels of a trip with their upgrade links, and what still refers to a hotel.
 * Reads run with the organiser's own client.
 */

export interface TripStayHotel {
  id: string;
  hotel_name: string | null;
  upgrade_of_id?: string | null;
}

export interface HotelReferences {
  hotelName: string;
  /** The standard hotel of the stay when an upgrade hotel is involved, else null. */
  standardName: string | null;
  upgradeNames: string[];
  extraNames: string[];
  bookingNumbers: string[];
}

export class HotelInUseError extends Error {
  constructor(readonly references: HotelReferences) {
    super('HOTEL_IN_USE');
    this.name = 'HotelInUseError';
  }
}

// PLACEHOLDER until the backend card (UPGR4) confirms how it refuses the delete.
const HOTEL_IN_USE_MARKERS = ['TRIP_ACCOMMODATION_IN_USE'];
const FOREIGN_KEY_VIOLATION = '23503';

/** The one place that recognises the database's refusal to delete a hotel. */
export function isHotelInUseRefusal(error: { message: string; code?: string }): boolean {
  return (
    error.code === FOREIGN_KEY_VIOLATION ||
    HOTEL_IN_USE_MARKERS.some((marker) => error.message.includes(marker))
  );
}

const UPGRADE_HOTEL_REFUSALS = [
  ['UPGRADE_HOTEL_OTHER_TRIP', 'otherTrip'],
  ['UPGRADE_HOTEL_NESTED', 'nested'],
] as const;

/** The message key (trips.upgradeHotel.errors) for a refused hotel save, else null. */
export function upgradeHotelErrorKey(message: string) {
  return UPGRADE_HOTEL_REFUSALS.find(([code]) => message.includes(code))?.[1] ?? null;
}

export async function fetchTripStayHotels(tripId: string): Promise<TripStayHotel[]> {
  const { data, error } = await supabase
    .from('trip_accommodations')
    .select('*')
    .eq('trip_id', tripId);
  if (error) {
    throw new Error(`Database error: ${(error as { message: string }).message}`);
  }
  return Array.isArray(data) ? (data as TripStayHotel[]) : [];
}

interface ExtraLink {
  name?: string;
  category?: string | null;
  price_per_person?: number;
  trip_accommodation_id?: string | null;
}

async function fetchTripExtras(tripId: string): Promise<ExtraLink[]> {
  const { data } = await supabase
    .from('trip_booking_settings')
    .select('extras_config_override')
    .eq('trip_id', tripId)
    .maybeSingle();
  const extras = (data as { extras_config_override?: unknown } | null)?.extras_config_override;
  return Array.isArray(extras) ? (extras as ExtraLink[]) : [];
}

/** The price per person of each upgrade hotel that an extra of the trip offers. */
export async function fetchUpgradePrices(tripId: string): Promise<Map<string, number>> {
  const extras = await fetchTripExtras(tripId);
  return new Map(
    extras
      .filter((extra) => isUpgradeExtra(extra) && extra.trip_accommodation_id)
      .map((extra) => [extra.trip_accommodation_id as string, extra.price_per_person ?? 0]),
  );
}

async function fetchBookingNumbersUsing(tripId: string, hotelId: string): Promise<string[]> {
  const { data } = await supabase
    .from('bookings')
    .select('booking_number, extras_selection')
    .eq('trip_id', tripId);
  const rows = (data ?? []) as Array<{ booking_number: string; extras_selection: unknown }>;
  return rows
    .filter(
      (row) =>
        Array.isArray(row.extras_selection) &&
        (row.extras_selection as ExtraLink[]).some(
          (extra) => extra.trip_accommodation_id === hotelId,
        ),
    )
    .map((row) => row.booking_number)
    .sort();
}

export async function fetchHotelReferences(
  tripId: string,
  hotelId: string,
): Promise<HotelReferences> {
  const [hotels, extras, bookingNumbers] = await Promise.all([
    fetchTripStayHotels(tripId),
    fetchTripExtras(tripId),
    fetchBookingNumbersUsing(tripId, hotelId),
  ]);
  const hotel = hotels.find((row) => row.id === hotelId);
  const standardId = hotel?.upgrade_of_id ?? hotelId;
  const upgrades = hotels.filter((row) => row.upgrade_of_id === standardId);
  const standard = hotels.find((row) => row.id === standardId);
  return {
    hotelName: hotel?.hotel_name ?? '',
    standardName: upgrades.length > 0 ? (standard?.hotel_name ?? null) : null,
    upgradeNames: upgrades.map((row) => row.hotel_name ?? ''),
    extraNames: extras
      .filter((extra) => extra.trip_accommodation_id === hotelId)
      .map((extra) => extra.name ?? ''),
    bookingNumbers,
  };
}
