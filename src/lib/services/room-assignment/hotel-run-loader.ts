import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { bookingsDecideRooms } from '@/lib/utils/room-count-mode';

import { fetchFrozenGuideRooms, fetchFrozenRoomOccupants } from './frozen-guide-rooms';
import { keptPilgrimIds } from './hotel-stays';
import { applyRoomChoices, fetchRoomChoices } from './room-choices';
import { fetchRoomCountMode } from './room-count-mode-fetch-service';
import { getRoomTypePlacesForAccommodation } from './room-type-counts-fetch-service';
import { fetchUpgradeStay } from './upgrade-stay-fetch-service';

import type { FrozenGuideRoom, FrozenRoomOccupant } from './frozen-guide-rooms';
import type { UpgradeStay } from './hotel-stays';
import type {
  PilgrimForAssignment,
  RoomAssignmentRunMode,
  RoomGenderType,
  RoomTypePlaces,
} from './types';
import type { RoomCountMode } from '@/lib/utils/room-count-mode';

/** Step 1 of an automatic run (card #865): read everything one hotel needs, write nothing. */

export interface RoomRow {
  id: string;
  room_number: string;
  room_type: string;
  gender_type: RoomGenderType | null;
  accommodation_id: string;
  /** Card #853: see `RoomDefinition`. */
  is_spare?: true;
}

interface TripPilgrimRow {
  pilgrim_id: string;
  booking_number: string;
  room_type_booked: string | null;
  co_bookers_together: boolean | null;
  pilgrims: { id: string; first_name: string; last_name: string; gender: string };
}

export interface HotelRunInputs {
  accommodationId: string;
  tripId: string;
  mode: RoomAssignmentRunMode;
  /** Card #853: with `from_bookings` the run adds the rooms that are missing. */
  roomCountMode: RoomCountMode;
  upgradeStay: UpgradeStay | null;
  roomRows: RoomRow[];
  /** Every pilgrim of the trip, with the room they chose. */
  pilgrims: PilgrimForAssignment[];
  roomTypePlaces: RoomTypePlaces;
  /** The rooms that hold a guide, and the pilgrims in them. */
  frozenRooms: FrozenGuideRoom[];
  frozenOccupants: FrozenRoomOccupant[];
  /** Who is in the other rooms now; not read when the run keeps nobody there. */
  openRoomOccupants: FrozenRoomOccupant[];
}

export async function fetchRooms(accommodationId: string): Promise<RoomRow[]> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('room_availability')
    .select('id, room_number, room_type, gender_type, accommodation_id')
    .eq('accommodation_id', accommodationId);

  if (error) {
    throw new Error(`Fetch Rooms Error: ${error.message}`);
  }
  return (data as RoomRow[] | null) || [];
}

export async function fetchPilgrims(tripId: string): Promise<PilgrimForAssignment[]> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('trip_pilgrims')
    .select(
      `pilgrim_id, booking_number, room_type_booked, co_bookers_together,
       pilgrims!inner (id, first_name, last_name, gender)`,
    )
    .eq('trip_id', tripId);

  if (error) {
    throw new Error(`Fetch Pilgrims Error: ${error.message}`);
  }
  return mapTripPilgrimsToAssignmentInput((data || []) as unknown as TripPilgrimRow[], tripId);
}

function mapTripPilgrimsToAssignmentInput(
  rows: TripPilgrimRow[],
  tripId: string,
): PilgrimForAssignment[] {
  return rows.map((row) => ({
    id: row.pilgrim_id,
    booking_number: row.booking_number,
    first_name: row.pilgrims.first_name,
    last_name: row.pilgrims.last_name,
    gender: normalizeGender(row.pilgrims.gender),
    room_type_booked: row.room_type_booked ?? '',
    trip_id: tripId,
    co_bookers_together: row.co_bookers_together ?? true,
    roommate_group: null,
    is_main_booker: false,
  }));
}

function normalizeGender(value: string | null | undefined): 'male' | 'female' {
  const lowered = (value || 'male').toLowerCase();
  return lowered === 'female' ? 'female' : 'male';
}

async function fetchPilgrimsWithChoices(tripId: string): Promise<PilgrimForAssignment[]> {
  const [pilgrims, choices] = await Promise.all([fetchPilgrims(tripId), fetchRoomChoices(tripId)]);
  return applyRoomChoices(pilgrims, choices);
}

function openRoomIds(roomRows: RoomRow[], frozenRooms: FrozenGuideRoom[]): string[] {
  const frozenRoomIds = new Set(frozenRooms.map((room) => room.roomId));
  return roomRows.map((row) => row.id).filter((roomId) => !frozenRoomIds.has(roomId));
}

/** The order of the rows decides between equal bookings: a second run has to count the same rooms. */
function inStableOrder(pilgrims: PilgrimForAssignment[]): PilgrimForAssignment[] {
  return [...pilgrims].sort((left, right) => left.id.localeCompare(right.id));
}

export async function loadHotelRunInputs(
  accommodationId: string,
  tripId: string,
  mode: RoomAssignmentRunMode,
): Promise<HotelRunInputs> {
  const [roomCountMode, upgradeStay, frozenRooms, roomRows, pilgrims, roomTypePlaces] =
    await Promise.all([
      fetchRoomCountMode(tripId),
      fetchUpgradeStay(accommodationId, tripId),
      fetchFrozenGuideRooms(accommodationId),
      fetchRooms(accommodationId),
      fetchPilgrimsWithChoices(tripId),
      getRoomTypePlacesForAccommodation(accommodationId),
    ]);
  const keepsSomebody =
    mode === 'unplaced_only' || keptPilgrimIds(upgradeStay, accommodationId).length > 0;
  const [frozenOccupants, openRoomOccupants] = await Promise.all([
    fetchFrozenRoomOccupants(frozenRooms.map((room) => room.roomId)),
    fetchFrozenRoomOccupants(keepsSomebody ? openRoomIds(roomRows, frozenRooms) : []),
  ]);
  return {
    accommodationId,
    tripId,
    mode,
    roomCountMode,
    upgradeStay,
    roomRows,
    pilgrims: bookingsDecideRooms(roomCountMode) ? inStableOrder(pilgrims) : pilgrims,
    roomTypePlaces,
    frozenRooms,
    frozenOccupants,
    openRoomOccupants,
  };
}
