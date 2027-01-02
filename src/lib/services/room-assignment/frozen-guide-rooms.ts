import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { Gender, PilgrimForAssignment, RoomGenderType, RoomGenderUpdate } from './types';

/**
 * Card #680: a room that holds a guide is FROZEN during the automatic room assignment. The run
 * neither wipes its pilgrim assignments nor offers the room to the matcher, and its pilgrims
 * count as placed. Its `gender_type` is derived from the guides and the bed-taking pilgrims in
 * it together, so the lock keeps matching the people who sleep there.
 *
 * Card #869: a room with an app organizer is frozen the same way. That person has no gender.
 */

const GUIDE_ROOMS_SELECT =
  'room_availability_id, guide:guides(gender), room_availability!inner(accommodation_id)';

export interface FrozenGuideRoom {
  roomId: string;
  /** Raw `guides.gender` of every guide in the room: 'male' | 'female' | 'other' | null. */
  guideGenders: Array<string | null>;
}

export interface FrozenRoomOccupant {
  room_availability_id: string;
  pilgrim_id: string;
}

export interface FrozenRoomsPlan {
  roomIds: Set<string>;
  genderUpdates: RoomGenderUpdate[];
}

interface GuideRoomRow {
  room_availability_id: string;
  guide: { gender: string | null } | null;
}

function groupGuideGendersByRoom(
  rows: GuideRoomRow[],
  organizerRoomIds: string[],
): FrozenGuideRoom[] {
  const gendersByRoom = new Map<string, Array<string | null>>(
    organizerRoomIds.map((roomId) => [roomId, []]),
  );
  for (const row of rows) {
    const genders = gendersByRoom.get(row.room_availability_id) ?? [];
    genders.push(row.guide?.gender ?? null);
    gendersByRoom.set(row.room_availability_id, genders);
  }
  return [...gendersByRoom].map(([roomId, guideGenders]) => ({ roomId, guideGenders }));
}

async function fetchOrganizerRoomIds(accommodationId: string): Promise<string[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('room_organizer_assignments')
    .select('room_availability_id, room_availability!inner(accommodation_id)')
    .eq('room_availability.accommodation_id', accommodationId);
  if (error) {
    throw new Error(`Fetch Organizer Rooms Error: ${error.message}`);
  }
  const rows = (data ?? []) as unknown as Array<{ room_availability_id: string }>;
  return rows.map((row) => row.room_availability_id);
}

/** The rooms of the accommodation that hold at least one guide or app organizer. */
export async function fetchFrozenGuideRooms(accommodationId: string): Promise<FrozenGuideRoom[]> {
  const [{ data, error }, organizerRoomIds] = await Promise.all([
    getSupabaseAdmin()
      .from('room_guide_assignments')
      .select(GUIDE_ROOMS_SELECT)
      .eq('room_availability.accommodation_id', accommodationId),
    fetchOrganizerRoomIds(accommodationId),
  ]);
  if (error) {
    throw new Error(`Fetch Guide Rooms Error: ${error.message}`);
  }
  return groupGuideGendersByRoom((data ?? []) as unknown as GuideRoomRow[], organizerRoomIds);
}

/** The pilgrims that sit in the frozen rooms; no query when no room is frozen. */
export async function fetchFrozenRoomOccupants(
  frozenRoomIds: string[],
): Promise<FrozenRoomOccupant[]> {
  if (frozenRoomIds.length === 0) {
    return [];
  }
  const { data, error } = await getSupabaseAdmin()
    .from('room_assignments')
    .select('room_availability_id, pilgrim_id')
    .in('room_availability_id', frozenRoomIds);
  if (error) {
    throw new Error(`Fetch Frozen Occupants Error: ${error.message}`);
  }
  return (data ?? []) as FrozenRoomOccupant[];
}

function knownGuideGenders(guideGenders: Array<string | null>): Gender[] {
  const lowered = guideGenders.map((gender) => gender?.toLowerCase());
  return lowered.filter((gender): gender is Gender => gender === 'male' || gender === 'female');
}

/**
 * 'Male' / 'Female' when every known gender in the room agrees, 'Mixed' when both occur, null
 * when nobody has a known gender (the room's current value is then left alone). A guide whose
 * gender is 'other' or not filled in is ignored.
 */
export function deriveFrozenRoomGenderType(
  guideGenders: Array<string | null>,
  pilgrimGenders: Gender[],
): RoomGenderType | null {
  const genders = new Set([...knownGuideGenders(guideGenders), ...pilgrimGenders]);
  if (genders.size === 0) {
    return null;
  }
  if (genders.size > 1) {
    return 'Mixed';
  }
  return genders.has('female') ? 'Female' : 'Male';
}

function takesBed(pilgrim: PilgrimForAssignment): boolean {
  return pilgrim.room_type_booked.trim().length > 0;
}

function bedTakingGendersInRoom(
  roomId: string,
  occupants: FrozenRoomOccupant[],
  pilgrimsById: Map<string, PilgrimForAssignment>,
): Gender[] {
  return occupants
    .filter((occupant) => occupant.room_availability_id === roomId)
    .map((occupant) => pilgrimsById.get(occupant.pilgrim_id))
    .filter(
      (pilgrim): pilgrim is PilgrimForAssignment => pilgrim !== undefined && takesBed(pilgrim),
    )
    .map((pilgrim) => pilgrim.gender);
}

function buildGenderUpdates(
  frozenRooms: FrozenGuideRoom[],
  occupants: FrozenRoomOccupant[],
  pilgrims: PilgrimForAssignment[],
): RoomGenderUpdate[] {
  const pilgrimsById = new Map(pilgrims.map((pilgrim) => [pilgrim.id, pilgrim]));
  return frozenRooms.flatMap((room) => {
    const pilgrimGenders = bedTakingGendersInRoom(room.roomId, occupants, pilgrimsById);
    const genderType = deriveFrozenRoomGenderType(room.guideGenders, pilgrimGenders);
    return genderType ? [{ room_availability_id: room.roomId, gender_type: genderType }] : [];
  });
}

interface FrozenRoomsInput {
  frozenRooms: FrozenGuideRoom[];
  occupants: FrozenRoomOccupant[];
  pilgrims: PilgrimForAssignment[];
}

export function planFrozenRooms({
  frozenRooms,
  occupants,
  pilgrims,
}: FrozenRoomsInput): FrozenRoomsPlan {
  return {
    roomIds: new Set(frozenRooms.map((room) => room.roomId)),
    genderUpdates: buildGenderUpdates(frozenRooms, occupants, pilgrims),
  };
}
