import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { HotelRunPlan } from './hotel-run-planner';
import type { UndoStep } from './hotel-run-restore';

/**
 * Card #853: the rooms a run adds because the bookings need them. `room_type_counts.count` follows
 * the real number of rooms with a plain update: `bulk_upsert_room_type_counts` removes every room
 * type that is not in its input, and with it the price.
 */

/** Room type -> number of rooms. */
type RoomCounts = Map<string, number>;

/** The ids travel in the request URL, which is limited in length. */
const ROOM_IDS_PER_REQUEST = 100;

function inRequests(roomIds: string[]): string[][] {
  const size = ROOM_IDS_PER_REQUEST;
  return Array.from({ length: Math.ceil(roomIds.length / size) }, (_, index) =>
    roomIds.slice(index * size, (index + 1) * size),
  );
}

function addTo(counts: RoomCounts, roomTypes: string[]): RoomCounts {
  const total = new Map(counts);
  roomTypes.forEach((roomType) => total.set(roomType, (total.get(roomType) ?? 0) + 1));
  return total;
}

async function readStoredCounts(accommodationId: string, roomTypes: string[]): Promise<RoomCounts> {
  const { data, error } = await getSupabaseAdmin()
    .from('room_type_counts')
    .select('room_type, count')
    .eq('accommodation_id', accommodationId)
    .in('room_type', roomTypes);
  if (error) {
    throw new Error(`Read Room Type Counts Error: ${error.message}`);
  }
  const rows = (data ?? []) as Array<{ room_type: string; count: number }>;
  return new Map(rows.map((row) => [row.room_type, row.count]));
}

async function countRealRooms(accommodationId: string, roomTypes: string[]): Promise<RoomCounts> {
  const { data, error } = await getSupabaseAdmin()
    .from('room_availability')
    .select('room_type')
    .eq('accommodation_id', accommodationId)
    .in('room_type', roomTypes);
  if (error) {
    throw new Error(`Count Rooms Error: ${error.message}`);
  }
  const rows = (data ?? []) as Array<{ room_type: string }>;
  return addTo(
    new Map(),
    rows.map((row) => row.room_type),
  );
}

async function writeCounts(accommodationId: string, counts: RoomCounts): Promise<void> {
  for (const [roomType, count] of counts) {
    const { error } = await getSupabaseAdmin()
      .from('room_type_counts')
      .update({ count, updated_at: new Date().toISOString() })
      .eq('accommodation_id', accommodationId)
      .eq('room_type', roomType);
    if (error) {
      throw new Error(`Update Room Type Count Error: ${error.message}`);
    }
  }
}

async function readRoomIdsIn(
  table: 'room_assignments' | 'room_guide_assignments' | 'room_organizer_assignments',
  roomIds: string[],
): Promise<string[]> {
  const { data, error } = await getSupabaseAdmin()
    .from(table)
    .select('room_availability_id')
    .in('room_availability_id', roomIds);
  if (error) {
    throw new Error(`Read Occupied Rooms Error: ${error.message}`);
  }
  const rows = (data ?? []) as Array<{ room_availability_id: string }>;
  return rows.map((row) => row.room_availability_id);
}

async function deleteRooms(roomIds: string[]): Promise<void> {
  for (const ids of inRequests(roomIds)) {
    const { error } = await getSupabaseAdmin().from('room_availability').delete().in('id', ids);
    if (error) {
      throw new Error(`Remove Added Rooms Error: ${error.message}`);
    }
  }
}

/** The rooms of `roomIds` with a pilgrim, a guide or an app organizer. */
async function readOccupiedRooms(roomIds: string[]): Promise<Set<string>> {
  const occupied: string[] = [];
  for (const ids of inRequests(roomIds)) {
    occupied.push(...(await readRoomIdsIn('room_assignments', ids)));
    occupied.push(...(await readRoomIdsIn('room_guide_assignments', ids)));
    occupied.push(...(await readRoomIdsIn('room_organizer_assignments', ids)));
  }
  return new Set(occupied);
}

/** A room somebody was placed in by hand meanwhile stays: deleting it would delete that too. */
async function removeAddedRooms(
  { accommodationId, roomsToAdd }: HotelRunPlan,
  storedCounts: RoomCounts,
): Promise<void> {
  const roomIds = roomsToAdd.map((room) => room.id);
  const occupied = await readOccupiedRooms(roomIds);
  await deleteRooms(roomIds.filter((roomId) => !occupied.has(roomId)));
  const kept = roomsToAdd.filter((room) => occupied.has(room.id)).map((room) => room.room_type);
  await writeCounts(accommodationId, addTo(storedCounts, kept));
}

async function insertRooms({ roomsToAdd }: HotelRunPlan): Promise<void> {
  const rows = roomsToAdd.map(({ id, accommodation_id, room_number, room_type }) => ({
    id,
    accommodation_id,
    room_number,
    room_type,
    is_available: true,
  }));
  const { error } = await getSupabaseAdmin().from('room_availability').insert(rows);
  if (error) {
    throw new Error(`Add Rooms Error: ${error.message}`);
  }
}

/** Two runs at once give a room the same number: the database refuses the second one as a whole. */
export async function addRooms(plan: HotelRunPlan, undo: UndoStep[]): Promise<void> {
  const { accommodationId, roomsToAdd } = plan;
  if (roomsToAdd.length === 0) {
    return;
  }
  const roomTypes = [...new Set(roomsToAdd.map((room) => room.room_type))];
  const storedCounts = await readStoredCounts(accommodationId, roomTypes);
  undo.push(() => removeAddedRooms(plan, storedCounts));
  await insertRooms(plan);
  await writeCounts(accommodationId, await countRealRooms(accommodationId, roomTypes));
}
