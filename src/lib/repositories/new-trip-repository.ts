import { roomTypeCountsService } from '@/lib/repositories/room-repository';
import { supabase } from '@/lib/supabase/client';

import type { TripType } from '@/lib/utils/trip-type';

// Card #853: what the new-trip wizard reads and writes besides the trip itself.

const RECENT_TRIPS = 5;

export interface CopyableTrip {
  id: string;
  trip_name: string;
  /** Cities of the standard hotels in travel order. */
  cities: string[];
  flightCount: number;
}

interface CopyableTripRow {
  id: string;
  trip_name: string;
  trip_accommodations: Array<{
    city: string | null;
    check_in_date: string | null;
    upgrade_of_id: string | null;
  }> | null;
  trip_flights: Array<{ id: string }> | null;
}

function toCopyableTrip(row: CopyableTripRow): CopyableTrip {
  const cities = (row.trip_accommodations ?? [])
    .filter((stay) => !stay.upgrade_of_id && stay.city)
    .sort((one, other) => (one.check_in_date ?? '').localeCompare(other.check_in_date ?? ''))
    .map((stay) => String(stay.city));
  return {
    id: row.id,
    trip_name: row.trip_name,
    cities,
    flightCount: row.trip_flights?.length ?? 0,
  };
}

export interface NewTripRoomType {
  room_type: string;
  places: number;
  count: number;
  /** Null = no price yet; absent = the trip has no prices. */
  price_per_person?: number | null;
}

// The trip page's rule: a room type without a price cannot be booked.
async function savePrice(accommodationId: string, roomType: NewTripRoomType): Promise<void> {
  const price = roomType.price_per_person ?? null;
  const { data, error } = await supabase
    .from('room_type_counts')
    .update({
      price_per_person: price,
      is_bookable: price !== null,
      updated_at: new Date().toISOString(),
    })
    .eq('accommodation_id', accommodationId)
    .eq('room_type', roomType.room_type)
    .select('id');
  if (error) {
    throw new Error(`Database error: ${error.message}`);
  }
  // Row level security hides a refused row instead of answering an error.
  if (!data?.length) {
    throw new Error(`Database error: no price saved for ${roomType.room_type}`);
  }
}

export const newTripService = {
  /** The latest trips of an organization that can start a new one. */
  async getCopyableTrips(organizationId: string, types: TripType[]): Promise<CopyableTrip[]> {
    const { data, error } = await supabase
      .from('trips')
      .select(
        'id, trip_name, trip_accommodations(city, check_in_date, upgrade_of_id), trip_flights(id)',
      )
      .eq('organization_id', organizationId)
      .in('type', types)
      .order('start_date', { ascending: false })
      .order('id', { ascending: true })
      .limit(RECENT_TRIPS);
    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }
    return (data as CopyableTripRow[]).map(toCopyableTrip);
  },

  /** The room types of one hotel, with the rooms themselves when a number is given. Safe to repeat. */
  async saveRoomTypes(accommodationId: string, roomTypes: NewTripRoomType[]): Promise<void> {
    await roomTypeCountsService.upsert(
      accommodationId,
      roomTypes.map(({ price_per_person: _price, ...counts }) => counts),
    );
    for (const roomType of roomTypes) {
      if (roomType.price_per_person !== undefined) {
        await savePrice(accommodationId, roomType);
      }
    }
  },

  /** Gives a new upgrade hotel the room types of its standard hotel, without rooms or prices. */
  async copyRoomTypes(fromAccommodationId: string, toAccommodationId: string): Promise<void> {
    const roomTypes = await roomTypeCountsService.getByAccommodationId(fromAccommodationId);
    await this.saveRoomTypes(
      toAccommodationId,
      roomTypes.map(({ room_type, places }) => ({ room_type, places: places ?? 1, count: 0 })),
    );
  },
};
