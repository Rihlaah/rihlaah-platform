import { fetchTripHotels } from '@/lib/repositories/hotel-stay-repository';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { fetchKeptPilgrims } from './room-assignment-service';
import { fetchTripRunHotels } from './trip-run-hotels';

import type { KeptPilgrimName } from './room-assignment-service';
import type { TripRunHotelRow } from './trip-run-hotels';
import type { TripRunHotel, TripRunKeptPilgrim, TripRunOverview } from './trip-run-types';

/**
 * Card #866: what the organizer reads before a run of the whole trip: which hotels it assigns,
 * which it skips and who stays in another hotel than booked. The caller checks the access first.
 */

async function hasRoomAssignments(accommodationId: string): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin()
    .from('room_assignments')
    .select('id, room_availability!inner(accommodation_id)')
    .eq('room_availability.accommodation_id', accommodationId)
    .limit(1);
  if (error) {
    throw new Error(`Fetch Hotel Assignments Error: ${error.message}`);
  }
  return (data ?? []).length > 0;
}

async function toOverviewHotel(hotel: TripRunHotelRow): Promise<TripRunHotel> {
  const hasAssignments = hotel.hasAvailability && (await hasRoomAssignments(hotel.accommodationId));
  return { ...hotel, hasAssignments };
}

async function fetchRoomNumber(kept: KeptPilgrimName): Promise<string | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('room_assignments')
    .select('room_availability!inner(accommodation_id, room_number)')
    .eq('pilgrim_id', kept.pilgrimId)
    .eq('room_availability.accommodation_id', kept.actualAccommodationId)
    .limit(1);
  if (error) {
    throw new Error(`Fetch Kept Room Error: ${error.message}`);
  }
  const [row] = (data ?? []) as unknown as Array<{
    room_availability: { room_number: string | null };
  }>;
  return row?.room_availability.room_number ?? null;
}

async function toKeptPilgrim(
  kept: KeptPilgrimName,
  nameOf: (accommodationId: string) => string,
): Promise<TripRunKeptPilgrim> {
  return {
    pilgrimId: kept.pilgrimId,
    name: `${kept.firstName} ${kept.lastName}`,
    bookedHotelName: nameOf(kept.bookedAccommodationId),
    hotelName: nameOf(kept.actualAccommodationId),
    roomNumber: await fetchRoomNumber(kept),
  };
}

async function fetchKeptOfTrip(
  tripId: string,
  hotels: TripRunHotelRow[],
): Promise<TripRunKeptPilgrim[]> {
  const tripHotels = await fetchTripHotels(tripId);
  const stayIds = new Set(tripHotels.flatMap(({ upgradeOfId }) => upgradeOfId ?? []));
  const kept = await Promise.all([...stayIds].map((stayId) => fetchKeptPilgrims(stayId, tripId)));
  const names = new Map(hotels.map((hotel) => [hotel.accommodationId, hotel.hotelName]));
  return Promise.all(kept.flat().map((entry) => toKeptPilgrim(entry, (id) => names.get(id) ?? '')));
}

export async function fetchTripRunOverview(tripId: string): Promise<TripRunOverview> {
  const hotels = await fetchTripRunHotels(tripId);
  const [overviewHotels, kept] = await Promise.all([
    Promise.all(hotels.map(toOverviewHotel)),
    fetchKeptOfTrip(tripId, hotels),
  ]);
  return { hotels: overviewHotels, kept };
}
