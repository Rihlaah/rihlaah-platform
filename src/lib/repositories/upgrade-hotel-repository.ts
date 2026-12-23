import { isUpgradeExtra } from '@/lib/booking-settings/booking-categories';
import { supabase } from '@/lib/supabase/client';

/**
 * Card #801: the hotels of a trip with their upgrade links, and why a hotel cannot be deleted.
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

const HOTEL_IN_USE_CODES = [
  'ACCOMMODATION_HAS_UPGRADE_HOTEL',
  'ACCOMMODATION_USED_BY_BOOKING',
  'ACCOMMODATION_USED_BY_EXTRA',
];
const FOREIGN_KEY_VIOLATION = '23503';

/** The one place that recognises the database's refusal to delete a hotel. */
export function isHotelInUseRefusal(error: { message: string; code?: string }): boolean {
  return (
    error.code === FOREIGN_KEY_VIOLATION ||
    HOTEL_IN_USE_CODES.some((code) => error.message.includes(code))
  );
}

/** The `details` of an ACCOMMODATION_* refusal (backend card UPGR4). */
interface RefusalDetails {
  hotel_name?: string;
  upgrade_hotels?: string[];
  booking_numbers?: string[];
  extras?: string[];
}

function parseDetails(details: string | null | undefined): RefusalDetails {
  try {
    return (JSON.parse(details ?? '') as RefusalDetails | null) ?? {};
  } catch {
    return {};
  }
}

/** What blocks the delete; another foreign key only tells which hotel it is. */
export function hotelReferencesFrom(
  details: string | null | undefined,
  hotelName: string,
): HotelReferences {
  const parsed = parseDetails(details);
  const name = parsed.hotel_name ?? hotelName;
  const upgradeNames = parsed.upgrade_hotels ?? [];
  return {
    hotelName: name,
    standardName: upgradeNames.length > 0 ? name : null,
    upgradeNames,
    extraNames: parsed.extras ?? [],
    bookingNumbers: parsed.booking_numbers ?? [],
  };
}

const UPGRADE_HOTEL_REFUSALS = [
  ['UPGRADE_HOTEL_OTHER_TRIP', 'otherTrip'],
  ['UPGRADE_HOTEL_NESTED', 'nested'],
  ['UPGRADE_HOTEL_HAS_ROOM_ASSIGNMENTS', 'hasRoomAssignments'],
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
