import { getSupabaseAdmin } from '@/lib/supabase/admin';

export interface RoomOccupancyEntry {
  id: string;
  room_number: string;
  max_occupancy: number;
  current_occupancy: number;
  is_fully_occupied: boolean;
}

export interface RoomTypeOccupancy {
  room_type: string;
  total_rooms_of_type: number;
  occupied_rooms_of_type: number;
  rooms: RoomOccupancyEntry[];
}

export interface AccommodationOccupancy {
  id: string;
  hotel_name: string;
  total_rooms: number;
  total_occupied: number;
  room_types: RoomTypeOccupancy[];
  [key: string]: unknown;
}

interface RoomAvailabilityRow {
  id: string;
  room_number: string;
  room_type: string;
  max_occupancy: number;
}

interface RoomAssignmentRow {
  room_availability_id: string;
}

async function fetchAccommodationsForTrip(
  tripId: string,
): Promise<Record<string, unknown>[] | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('trip_accommodations')
    .select('*')
    .eq('trip_id', tripId)
    .order('check_in_date', { ascending: true });

  if (error) {
    throw new Error(`Database error: ${error.message}`);
  }

  return data ?? null;
}

async function fetchRoomAvailabilityForAccommodation(
  accommodationId: string,
): Promise<RoomAvailabilityRow[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('room_availability')
    .select('id, room_number, room_type, max_occupancy')
    .eq('accommodation_id', accommodationId)
    .order('room_number', { ascending: true });

  if (error || !data) {
    return [];
  }

  return data as RoomAvailabilityRow[];
}

async function fetchRoomAssignmentsForRooms(roomIds: string[]): Promise<RoomAssignmentRow[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('room_assignments')
    .select('room_availability_id')
    .in('room_availability_id', roomIds);

  if (error || !data) {
    return [];
  }

  return data as RoomAssignmentRow[];
}

function countAssignmentsForRoom(roomId: string, assignments: RoomAssignmentRow[]): number {
  return assignments.filter((assignment) => assignment.room_availability_id === roomId).length;
}

function buildRoomTypeMap(
  roomAvailability: RoomAvailabilityRow[],
  assignments: RoomAssignmentRow[],
): { roomTypesMap: Map<string, RoomTypeOccupancy>; totalOccupied: number } {
  const roomTypesMap = new Map<string, RoomTypeOccupancy>();
  let totalOccupied = 0;

  for (const room of roomAvailability) {
    const currentOccupancy = countAssignmentsForRoom(room.id, assignments);
    const isFullyOccupied = currentOccupancy >= room.max_occupancy;

    if (isFullyOccupied) {
      totalOccupied++;
    }

    if (!roomTypesMap.has(room.room_type)) {
      roomTypesMap.set(room.room_type, {
        room_type: room.room_type,
        total_rooms_of_type: 0,
        occupied_rooms_of_type: 0,
        rooms: [],
      });
    }

    const roomTypeData = roomTypesMap.get(room.room_type)!;
    roomTypeData.total_rooms_of_type++;
    if (isFullyOccupied) {
      roomTypeData.occupied_rooms_of_type++;
    }
    roomTypeData.rooms.push({
      id: room.id,
      room_number: room.room_number,
      max_occupancy: room.max_occupancy,
      current_occupancy: currentOccupancy,
      is_fully_occupied: isFullyOccupied,
    });
  }

  return { roomTypesMap, totalOccupied };
}

function buildEmptyOccupancy(accommodation: Record<string, unknown>): AccommodationOccupancy {
  return {
    ...accommodation,
    total_rooms: 0,
    total_occupied: 0,
    room_types: [],
  } as unknown as AccommodationOccupancy;
}

async function calculateOccupancyForAccommodation(
  accommodation: Record<string, unknown>,
): Promise<AccommodationOccupancy> {
  const accommodationId = accommodation.id as string;
  const roomAvailability = await fetchRoomAvailabilityForAccommodation(accommodationId);

  if (roomAvailability.length === 0) {
    return buildEmptyOccupancy(accommodation);
  }

  const roomIds = roomAvailability.map((room) => room.id);
  const assignments = await fetchRoomAssignmentsForRooms(roomIds);

  const { roomTypesMap, totalOccupied } = buildRoomTypeMap(roomAvailability, assignments);
  const roomTypes = Array.from(roomTypesMap.values()).sort((first, second) =>
    first.room_type.localeCompare(second.room_type),
  );

  return {
    ...accommodation,
    total_rooms: roomAvailability.length,
    total_occupied: totalOccupied,
    room_types: roomTypes,
  } as AccommodationOccupancy;
}

export async function getRoomOccupancyForTrip(
  tripId: string,
): Promise<AccommodationOccupancy[] | null> {
  const accommodations = await fetchAccommodationsForTrip(tripId);

  if (!accommodations || accommodations.length === 0) {
    return null;
  }

  const results = await Promise.all(
    accommodations.map((accommodation) =>
      calculateOccupancyForAccommodation(accommodation).catch(() =>
        buildEmptyOccupancy(accommodation),
      ),
    ),
  );

  return results;
}
