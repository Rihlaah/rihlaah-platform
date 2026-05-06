import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { assignBabies, groupPilgrimsByRoomType, processRoomType } from './room-matcher';

import type {
  AssignmentResult,
  PilgrimForAssignment,
  RoomAssignmentOutcome,
  RoomDefinition,
} from './types';

interface RoomRow {
  id: string;
  room_number: string;
  room_type: string;
  capacity?: number;
}

interface TripPilgrimRow {
  pilgrim_id: string;
  booking_number: string;
  room_type_booked: string;
  pilgrims: { id: string; first_name: string; last_name: string; gender: string };
}

interface ExistingAssignmentRow {
  pilgrim_id: string;
  room_availability_id: string;
}

function parseCapacity(roomType: string): number {
  if (!roomType) {
    return 0;
  }
  const match = roomType.match(/(\d+)/);
  return match ? parseInt(match[1]) : 0;
}

async function fetchRooms(accommodationId: string): Promise<RoomRow[]> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('room_availability')
    .select('id, room_number, room_type')
    .eq('accommodation_id', accommodationId);

  if (error) {
    throw new Error(`Fetch Rooms Error: ${error.message}`);
  }
  return data || [];
}

async function fetchPilgrims(tripId: string): Promise<PilgrimForAssignment[]> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('trip_pilgrims')
    .select(
      `pilgrim_id, booking_number, room_type_booked,
       pilgrims!inner (id, first_name, last_name, gender)`,
    )
    .eq('trip_id', tripId);

  if (error) {
    throw new Error(`Fetch Pilgrims Error: ${error.message}`);
  }
  return mapToPilgrimAssignments((data || []) as unknown as TripPilgrimRow[], tripId);
}

function mapToPilgrimAssignments(rows: TripPilgrimRow[], tripId: string): PilgrimForAssignment[] {
  return rows.map((tp) => ({
    id: tp.pilgrim_id,
    booking_number: tp.booking_number,
    first_name: tp.pilgrims.first_name,
    last_name: tp.pilgrims.last_name,
    gender: (tp.pilgrims.gender || 'male').toLowerCase() as 'male' | 'female',
    room_type_booked: tp.room_type_booked,
    trip_id: tripId,
  }));
}

async function fetchExistingAssignments(accommodationId: string): Promise<ExistingAssignmentRow[]> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('room_assignments')
    .select('pilgrim_id, room_availability_id, room_availability!inner(accommodation_id)')
    .eq('room_availability.accommodation_id', accommodationId);

  if (error) {
    throw new Error(`Fetch Assignments Error: ${error.message}`);
  }
  return data || [];
}

async function saveAssignments(assignments: AssignmentResult[], assignedBy: string): Promise<void> {
  if (assignments.length === 0) {
    return;
  }

  const supabase = getSupabaseAdmin();
  const inserts = assignments.map((assignment) => ({
    room_availability_id: assignment.room_availability_id,
    pilgrim_id: assignment.pilgrim_id,
    assigned_by: assignedBy,
  }));

  const { error } = await supabase.from('room_assignments').insert(inserts);
  if (error) {
    throw new Error(`Save Assignments Error: ${error.message}`);
  }
}

function determineRoomGenderLock(
  occupantIds: string[],
  pilgrimMap: Map<string, PilgrimForAssignment>,
): { genderLock: 'male' | 'female' | 'mixed' | null; isLocked: boolean } {
  if (occupantIds.length === 0) {
    return { genderLock: null, isLocked: false };
  }

  const genders = occupantIds.map((id) => pilgrimMap.get(id)?.gender).filter(Boolean);
  const hasMan = genders.includes('male');
  const hasWoman = genders.includes('female');

  if (hasMan && hasWoman) {
    return { genderLock: 'mixed', isLocked: true };
  }
  return { genderLock: hasWoman ? 'female' : 'male', isLocked: false };
}

function buildRoomState(
  roomsData: RoomRow[],
  existingAssignments: ExistingAssignmentRow[],
  allPilgrims: PilgrimForAssignment[],
): RoomDefinition[] {
  const pilgrimMap = new Map(allPilgrims.map((pilgrim) => [pilgrim.id, pilgrim]));

  return roomsData.map((room) => {
    const occupants = existingAssignments
      .filter((assignment) => assignment.room_availability_id === room.id)
      .map((assignment) => assignment.pilgrim_id);
    const { genderLock, isLocked } = determineRoomGenderLock(occupants, pilgrimMap);

    return {
      id: room.id,
      room_number: room.room_number,
      room_type: room.room_type,
      capacity: room.capacity || parseCapacity(room.room_type),
      gender_lock: genderLock,
      is_locked: isLocked,
      occupants,
    };
  });
}

function filterUnassignedPilgrims(
  pilgrims: PilgrimForAssignment[],
  assignedIds: Set<string>,
): { standard: PilgrimForAssignment[]; babies: PilgrimForAssignment[] } {
  const unassigned = pilgrims.filter((pilgrim) => !assignedIds.has(pilgrim.id));
  return {
    standard: unassigned.filter((pilgrim) => pilgrim.room_type_booked != null),
    babies: unassigned.filter((pilgrim) => pilgrim.room_type_booked == null),
  };
}

function buildEmptyOutcome(): RoomAssignmentOutcome {
  return {
    success: true,
    message: 'Geen nieuwe pelgrims om in te delen.',
    assignedPilgrims: 0,
    unassignedPilgrims: [],
    unassignedPilgrimsWithReasons: [],
    rooms: [],
    errors: [],
  };
}

export async function performAutomaticRoomAssignment(
  accommodationId: string,
  tripId: string,
  assignedBy: string,
): Promise<RoomAssignmentOutcome> {
  try {
    const [rooms, pilgrims, existingAssignments] = await Promise.all([
      fetchRooms(accommodationId),
      fetchPilgrims(tripId),
      fetchExistingAssignments(accommodationId),
    ]);

    const assignedIds = new Set(existingAssignments.map((assignment) => assignment.pilgrim_id));
    const { standard, babies } = filterUnassignedPilgrims(pilgrims, assignedIds);

    if (standard.length === 0 && babies.length === 0) {
      return buildEmptyOutcome();
    }

    const roomState = buildRoomState(rooms, existingAssignments, pilgrims);
    const newAssignments: AssignmentResult[] = [];

    const pilgrimsByType = groupPilgrimsByRoomType(standard);
    for (const [roomType, typePilgrims] of Object.entries(pilgrimsByType)) {
      processRoomType({ roomType, pilgrims: typePilgrims, roomState, results: newAssignments });
    }

    if (babies.length > 0) {
      assignBabies({
        babyPilgrims: babies,
        newAssignments,
        existingAssignments,
        allPilgrims: pilgrims,
      });
    }

    if (newAssignments.length > 0) {
      await saveAssignments(newAssignments, assignedBy);
    }

    return {
      success: true,
      assignedPilgrims: newAssignments.length,
      unassignedPilgrims: [],
      unassignedPilgrimsWithReasons: [],
      rooms: [],
      errors: [],
    };
  } catch (error: unknown) {
    console.error('Error in AutomaticRoomAssignmentService:', error);
    throw error;
  }
}
