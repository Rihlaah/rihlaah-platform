import { fetchTripHotels } from '@/lib/repositories/hotel-stay-repository';

import { fetchFrozenGuideRooms, fetchFrozenRoomOccupants } from './frozen-guide-rooms';
import { fetchRooms } from './hotel-run-loader';
import { isDeliberatelyElsewhere } from './hotel-stays';
import { fetchTripRunHotels } from './trip-run-hotels';
import { fetchUpgradeStay } from './upgrade-stay-fetch-service';

import type { FrozenRoomOccupant } from './frozen-guide-rooms';
import type { MirrorRoom } from './mirror-move-plan';

/** Card #866: the reads behind a move that also applies to the other hotels. */

export interface TripStayHotel {
  accommodationId: string;
  hotelName: string;
  /** The standard hotel of the stay; an upgrade hotel belongs to the same stay. */
  stayId: string;
}

/** The hotel of one pilgrim in a stay: where they have a room, otherwise the one they booked. */
export interface PilgrimHotel {
  accommodationId: string;
  /** They were placed there on purpose, although they booked another hotel of the stay. */
  otherHotelConfirmed: boolean;
}

/** Every hotel of the trip with its stay, the earliest check-in first. */
export async function fetchTripStayHotels(tripId: string): Promise<TripStayHotel[]> {
  const [hotels, links] = await Promise.all([fetchTripRunHotels(tripId), fetchTripHotels(tripId)]);
  const standardIds = new Map(links.map((link) => [link.id, link.upgradeOfId]));
  return hotels.map(({ accommodationId, hotelName }) => ({
    accommodationId,
    hotelName,
    stayId: standardIds.get(accommodationId) ?? accommodationId,
  }));
}

export async function fetchPilgrimHotel(
  pilgrimId: string,
  stayId: string,
  tripId: string,
): Promise<PilgrimHotel> {
  const upgradeStay = await fetchUpgradeStay(stayId, tripId);
  const stay = upgradeStay?.stays.find((entry) => entry.pilgrimId === pilgrimId);
  return stay
    ? {
        accommodationId: stay.actualAccommodationId,
        otherHotelConfirmed: isDeliberatelyElsewhere(stay),
      }
    : { accommodationId: stayId, otherHotelConfirmed: false };
}

function pilgrimIdsByRoom(occupants: FrozenRoomOccupant[]): Map<string, string[]> {
  const byRoom = new Map<string, string[]>();
  for (const { room_availability_id: roomId, pilgrim_id: pilgrimId } of occupants) {
    byRoom.set(roomId, [...(byRoom.get(roomId) ?? []), pilgrimId]);
  }
  return byRoom;
}

export async function fetchMirrorRooms(accommodationId: string): Promise<MirrorRoom[]> {
  const [rows, guideRooms] = await Promise.all([
    fetchRooms(accommodationId),
    fetchFrozenGuideRooms(accommodationId),
  ]);
  const guideRoomIds = new Set(guideRooms.map((room) => room.roomId));
  const pilgrimIds = pilgrimIdsByRoom(await fetchFrozenRoomOccupants(rows.map((row) => row.id)));
  return rows.map((row) => ({
    id: row.id,
    roomNumber: row.room_number,
    roomType: row.room_type,
    genderType: row.gender_type,
    pilgrimIds: pilgrimIds.get(row.id) ?? [],
    hasGuide: guideRoomIds.has(row.id),
  }));
}
