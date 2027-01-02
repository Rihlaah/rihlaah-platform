import { getSupabaseAdmin } from '@/lib/supabase/admin';

export interface RoomOccupancyEntry {
  id: string;
  room_number: string;
  places: number;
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
}

interface RoomTypeCountRow {
  accommodation_id: string;
  room_type: string;
  places: number;
}

type RoomTypePlacesByType = Record<string, number>;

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

// Perf: batch fetch room_availability for ALL accommodations in one query
// instead of issuing one query per accommodation. Returns rows tagged with
// their accommodation_id so the caller can group them.
type RoomAvailabilityRowWithAccommodation = RoomAvailabilityRow & {
  accommodation_id: string;
};

async function fetchAllRoomAvailabilityForAccommodations(
  accommodationIds: string[],
): Promise<RoomAvailabilityRowWithAccommodation[]> {
  if (accommodationIds.length === 0) {
    return [];
  }

  const { data, error } = await getSupabaseAdmin()
    .from('room_availability')
    .select('id, room_number, room_type, accommodation_id')
    .in('accommodation_id', accommodationIds)
    .order('room_number', { ascending: true });

  if (error || !data) {
    return [];
  }

  return data as RoomAvailabilityRowWithAccommodation[];
}

// Capacity lives only in room_type_counts.places now; batch fetch it for
// all accommodations alongside the rooms query, same pattern as above.
async function fetchRoomTypeCountsForAccommodations(
  accommodationIds: string[],
): Promise<RoomTypeCountRow[]> {
  if (accommodationIds.length === 0) {
    return [];
  }

  const { data, error } = await getSupabaseAdmin()
    .from('room_type_counts')
    .select('accommodation_id, room_type, places')
    .in('accommodation_id', accommodationIds);

  if (error || !data) {
    return [];
  }

  return data as RoomTypeCountRow[];
}

function buildPlacesByAccommodation(rows: RoomTypeCountRow[]): Map<string, RoomTypePlacesByType> {
  const byAccommodation = new Map<string, RoomTypePlacesByType>();

  for (const row of rows) {
    const placesByType = byAccommodation.get(row.accommodation_id) ?? {};
    placesByType[row.room_type] = row.places;
    byAccommodation.set(row.accommodation_id, placesByType);
  }

  return byAccommodation;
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

/** Cards #680 and #869: a guide or app organizer in a room takes a place, like a pilgrim does. */
async function fetchPlacementsForRooms(
  table: 'room_guide_assignments' | 'room_organizer_assignments',
  roomIds: string[],
): Promise<RoomAssignmentRow[]> {
  const { data, error } = await getSupabaseAdmin()
    .from(table)
    .select('room_availability_id')
    .in('room_availability_id', roomIds);

  if (error || !data) {
    return [];
  }

  return data as RoomAssignmentRow[];
}

async function fetchPlacesTakenForRooms(roomIds: string[]): Promise<RoomAssignmentRow[]> {
  const taken = await Promise.all([
    fetchRoomAssignmentsForRooms(roomIds),
    fetchPlacementsForRooms('room_guide_assignments', roomIds),
    fetchPlacementsForRooms('room_organizer_assignments', roomIds),
  ]);
  return taken.flat();
}

function countAssignmentsForRoom(roomId: string, assignments: RoomAssignmentRow[]): number {
  return assignments.filter((assignment) => assignment.room_availability_id === roomId).length;
}

function buildRoomTypeMap(
  roomAvailability: RoomAvailabilityRow[],
  assignments: RoomAssignmentRow[],
  placesByType: RoomTypePlacesByType,
): { roomTypesMap: Map<string, RoomTypeOccupancy>; totalOccupied: number } {
  const roomTypesMap = new Map<string, RoomTypeOccupancy>();
  let totalOccupied = 0;

  for (const room of roomAvailability) {
    const places = placesByType[room.room_type] ?? 1;
    const currentOccupancy = countAssignmentsForRoom(room.id, assignments);
    const isFullyOccupied = currentOccupancy >= places;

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
      places,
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

interface OccupancyInputs {
  accommodation: Record<string, unknown>;
  roomsForAccommodation: RoomAvailabilityRow[];
  assignmentsForRooms: RoomAssignmentRow[];
  placesByType: RoomTypePlacesByType;
}

function buildOccupancyFromCollectedData({
  accommodation,
  roomsForAccommodation,
  assignmentsForRooms,
  placesByType,
}: OccupancyInputs): AccommodationOccupancy {
  if (roomsForAccommodation.length === 0) {
    return buildEmptyOccupancy(accommodation);
  }

  const { roomTypesMap, totalOccupied } = buildRoomTypeMap(
    roomsForAccommodation,
    assignmentsForRooms,
    placesByType,
  );

  const roomTypes = Array.from(roomTypesMap.values()).sort((first, second) =>
    first.room_type.localeCompare(second.room_type),
  );

  return {
    ...accommodation,
    total_rooms: roomsForAccommodation.length,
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

  // Perf: previously this fired one room_availability query and one
  // room_assignments query per accommodation (1 + 2N round-trips). Replaced
  // with a single bulk fetch for room_availability across all accommodations
  // and a single bulk fetch for room_assignments across all rooms. Total
  // round-trips: exactly 3, regardless of trip size.
  const accommodationIds = accommodations.map((accommodation) => accommodation.id as string);
  const [allRooms, roomTypeCounts] = await Promise.all([
    fetchAllRoomAvailabilityForAccommodations(accommodationIds),
    fetchRoomTypeCountsForAccommodations(accommodationIds),
  ]);
  const placesByAccommodation = buildPlacesByAccommodation(roomTypeCounts);

  const roomsByAccommodation = new Map<string, RoomAvailabilityRow[]>();
  for (const room of allRooms) {
    const bucket = roomsByAccommodation.get(room.accommodation_id) ?? [];
    bucket.push(room);
    roomsByAccommodation.set(room.accommodation_id, bucket);
  }

  const allRoomIds = allRooms.map((room) => room.id);
  const allAssignments = allRoomIds.length > 0 ? await fetchPlacesTakenForRooms(allRoomIds) : [];

  const assignmentsByRoom = new Map<string, RoomAssignmentRow[]>();
  for (const assignment of allAssignments) {
    const bucket = assignmentsByRoom.get(assignment.room_availability_id) ?? [];
    bucket.push(assignment);
    assignmentsByRoom.set(assignment.room_availability_id, bucket);
  }

  return accommodations.map((accommodation) => {
    const accommodationId = accommodation.id as string;
    const roomsForAccommodation = roomsByAccommodation.get(accommodationId) ?? [];
    // Flatten assignments for just this accommodation's rooms so buildRoomTypeMap
    // operates on the same shape as the per-accommodation path it replaces.
    const assignmentsForRooms = roomsForAccommodation.flatMap(
      (room) => assignmentsByRoom.get(room.id) ?? [],
    );
    return buildOccupancyFromCollectedData({
      accommodation,
      roomsForAccommodation,
      assignmentsForRooms,
      placesByType: placesByAccommodation.get(accommodationId) ?? {},
    });
  });
}
