import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { getRoomTypePlacesForAccommodation } from './room-type-counts-fetch-service';

import type { ManualAssignmentContext } from './manual-assignment-rules';
import type { Gender, RoomGenderType } from './types';
import type { ArchivableTrip } from '@/lib/helpers/trip-archive';

/**
 * Loads everything the manual-assignment rules need, with the service-role
 * client (the caller is authorised by `assertAccommodationOwnership` first).
 */

const DEFAULT_ROOM_PLACES = 1;

export interface AssignmentRoom {
  id: string;
  room_type: string;
  gender_type: RoomGenderType | null;
  accommodation_id: string;
}

export interface AssignmentTripPilgrim {
  id: string;
  room_type_booked: string | null;
  gender: Gender;
}

interface TripPilgrimRow {
  id: string;
  room_type_booked: string | null;
  pilgrims: { gender: string | null } | null;
}

export async function fetchAssignmentRoom(
  roomAvailabilityId: string,
): Promise<AssignmentRoom | null> {
  const { data } = await getSupabaseAdmin()
    .from('room_availability')
    .select('id, room_type, gender_type, accommodation_id')
    .eq('id', roomAvailabilityId)
    .maybeSingle();
  return (data as AssignmentRoom | null) ?? null;
}

export async function fetchAccommodationTripId(accommodationId: string): Promise<string | null> {
  const { data } = await getSupabaseAdmin()
    .from('trip_accommodations')
    .select('trip_id')
    .eq('id', accommodationId)
    .maybeSingle();
  return (data as { trip_id: string } | null)?.trip_id ?? null;
}

function toAssignmentTripPilgrim(row: TripPilgrimRow): AssignmentTripPilgrim {
  return {
    id: row.id,
    room_type_booked: row.room_type_booked,
    gender: row.pilgrims?.gender?.toLowerCase() === 'female' ? 'female' : 'male',
  };
}

export async function fetchAssignmentTripPilgrim(
  tripId: string,
  pilgrimId: string,
): Promise<AssignmentTripPilgrim | null> {
  const { data } = await getSupabaseAdmin()
    .from('trip_pilgrims')
    .select('id, room_type_booked, pilgrims!inner(gender)')
    .eq('trip_id', tripId)
    .eq('pilgrim_id', pilgrimId)
    .maybeSingle();
  return data ? toAssignmentTripPilgrim(data as unknown as TripPilgrimRow) : null;
}

export function needsBed(roomTypeBooked: string | null): boolean {
  return Boolean(roomTypeBooked && roomTypeBooked.trim().length > 0);
}

async function fetchRoomOccupantIds(roomAvailabilityId: string): Promise<string[]> {
  const { data } = await getSupabaseAdmin()
    .from('room_assignments')
    .select('pilgrim_id')
    .eq('room_availability_id', roomAvailabilityId);
  return ((data as { pilgrim_id: string }[] | null) ?? []).map((row) => row.pilgrim_id);
}

/** Cards #680 and #869: every guide and app organizer placed in the room takes one bed. */
async function countPlacementsInRoom(
  table: 'room_guide_assignments' | 'room_organizer_assignments',
  roomAvailabilityId: string,
): Promise<number> {
  const { data } = await getSupabaseAdmin()
    .from(table)
    .select('id')
    .eq('room_availability_id', roomAvailabilityId);
  return ((data as { id: string }[] | null) ?? []).length;
}

async function countBedUsingPilgrimsInRoom(
  tripId: string,
  roomAvailabilityId: string,
): Promise<number> {
  const occupantIds = await fetchRoomOccupantIds(roomAvailabilityId);
  if (occupantIds.length === 0) {
    return 0;
  }
  const { data } = await getSupabaseAdmin()
    .from('trip_pilgrims')
    .select('room_type_booked')
    .eq('trip_id', tripId)
    .in('pilgrim_id', occupantIds);
  const rows = (data as { room_type_booked: string | null }[] | null) ?? [];
  return rows.filter((row) => needsBed(row.room_type_booked)).length;
}

/** Beds taken in the room: the bed-taking pilgrims, the guides and the app organizers. */
export async function countBedUsersInRoom(
  tripId: string,
  roomAvailabilityId: string,
): Promise<number> {
  const beds = await Promise.all([
    countBedUsingPilgrimsInRoom(tripId, roomAvailabilityId),
    countPlacementsInRoom('room_guide_assignments', roomAvailabilityId),
    countPlacementsInRoom('room_organizer_assignments', roomAvailabilityId),
  ]);
  return beds.reduce((total, taken) => total + taken, 0);
}

export interface ContextSources {
  trip: ArchivableTrip;
  tripId: string;
  room: AssignmentRoom;
  tripPilgrim: AssignmentTripPilgrim;
}

export async function buildManualAssignmentContext(
  sources: ContextSources,
): Promise<ManualAssignmentContext> {
  const { trip, tripId, room, tripPilgrim } = sources;
  const [placesByType, bedUsersInRoom] = await Promise.all([
    getRoomTypePlacesForAccommodation(room.accommodation_id),
    countBedUsersInRoom(tripId, room.id),
  ]);
  return {
    trip,
    roomGenderType: room.gender_type,
    roomPlaces: placesByType[room.room_type] ?? DEFAULT_ROOM_PLACES,
    bedUsersInRoom,
    pilgrimGender: tripPilgrim.gender,
    pilgrimNeedsBed: needsBed(tripPilgrim.room_type_booked),
  };
}
