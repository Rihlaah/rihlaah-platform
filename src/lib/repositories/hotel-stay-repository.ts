import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { standardHotels, upgradeHotelsOf } from '@/lib/utils/upgrade-hotels';

import type { UpgradeStay } from '@/lib/booking-extras/upgrade-stay';
import type { PilgrimStay, TripHotel } from '@/lib/services/room-assignment/hotel-stays';

/**
 * Card #803: the upgrade hotels of a trip and the hotel of every pilgrim (server only). Both come
 * from backend card UPGR4; a database without them simply has no upgrade hotel.
 */

const MISSING_COLUMN_CODE = '42703';
const MISSING_FUNCTION_CODES = ['PGRST202', '42883'];

interface StayRow {
  pilgrim_id: string;
  stay_accommodation_id: string;
  booked_accommodation_id: string;
  actual_accommodation_id: string;
  has_bed: boolean;
  other_hotel_confirmed: boolean;
}

export async function fetchTripHotels(tripId: string): Promise<TripHotel[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('trip_accommodations')
    .select('id, upgrade_of_id')
    .eq('trip_id', tripId);
  if (error?.code === MISSING_COLUMN_CODE) {
    return [];
  }
  if (error) {
    throw new Error(`Fetch Trip Hotels Error: ${error.message}`);
  }
  const rows = (data ?? []) as Array<{ id: string; upgrade_of_id: string | null }>;
  return rows.map((row) => ({ id: row.id, upgradeOfId: row.upgrade_of_id }));
}

interface HotelRow {
  id: string;
  hotel_name: string | null;
  city: string | null;
  upgrade_of_id?: string | null;
}

/** Card #802: empty when the hotels cannot be read, so the profile form keeps working. */
export async function fetchUpgradeStays(tripId: string): Promise<UpgradeStay[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('trip_accommodations')
    // `*` so the read keeps working on a database without the upgrade column.
    .select('*')
    .eq('trip_id', tripId);
  if (error) {
    console.error('[hotel-stay-repository] could not read the upgrade hotels', error);
    return [];
  }
  const hotels = (data ?? []) as HotelRow[];
  return standardHotels(hotels).flatMap((standard) =>
    upgradeHotelsOf(hotels, standard.id).map((upgrade) => ({
      upgradeHotelId: upgrade.id,
      upgradeHotelName: upgrade.hotel_name ?? '',
      standardHotelName: standard.hotel_name ?? '',
      city: standard.city ?? '',
    })),
  );
}

function toPilgrimStay(row: StayRow): PilgrimStay {
  return {
    pilgrimId: row.pilgrim_id,
    stayAccommodationId: row.stay_accommodation_id,
    bookedAccommodationId: row.booked_accommodation_id,
    actualAccommodationId: row.actual_accommodation_id,
    hasBed: row.has_bed,
    otherHotelConfirmed: row.other_hotel_confirmed,
  };
}

/** One row per pilgrim of the trip for the given stay. */
export async function fetchPilgrimStays(tripId: string, stayId: string): Promise<PilgrimStay[]> {
  const { data, error } = await getSupabaseAdmin()
    .rpc('trip_pilgrim_stays', { p_trip_id: tripId })
    .eq('stay_accommodation_id', stayId);
  if (error && MISSING_FUNCTION_CODES.includes(error.code)) {
    return [];
  }
  if (error) {
    throw new Error(`Fetch Pilgrim Stays Error: ${error.message}`);
  }
  return ((data ?? []) as StayRow[]).map(toPilgrimStay);
}
