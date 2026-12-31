import { sendAlert } from '@/lib/monitoring/alert';
import {
  REFUSAL_DUTCH_TEXT,
  TRIP_ARCHIVED_CODE,
  TRIP_ARCHIVED_MESSAGE,
} from '@/lib/services/trip/trip-refusals';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import {
  fetchFrozenGuideRooms,
  fetchFrozenRoomOccupants,
  planFrozenRooms,
} from './frozen-guide-rooms';
import {
  explainMissingRoomTypes,
  keptPilgrimIds,
  listKeptPilgrims,
  planHotelRun,
} from './hotel-stays';
import { attachBabiesBesideKept, seatKeptPilgrims } from './kept-room-occupants';
import { allocate, normalizeRoomType } from './room-matcher';
import { getRoomTypePlacesForAccommodation } from './room-type-counts-fetch-service';
import { replaceUnplacedReasons } from './unplaced-reasons-store';
import { fetchUpgradeStay } from './upgrade-stay-fetch-service';

import type { FrozenRoomOccupant, FrozenRoomsPlan } from './frozen-guide-rooms';
import type { UpgradeStay } from './hotel-stays';
import type {
  AllocationOutcome,
  AssignmentResult,
  PilgrimForAssignment,
  RoomAssignmentOutcome,
  RoomDefinition,
  RoomGenderType,
  RoomGenderUpdate,
  RoomTypePlaces,
} from './types';

interface RoomRow {
  id: string;
  room_number: string;
  room_type: string;
  gender_type: RoomGenderType | null;
  accommodation_id: string;
}

interface TripPilgrimRow {
  pilgrim_id: string;
  booking_number: string;
  room_type_booked: string | null;
  co_bookers_together: boolean | null;
  pilgrims: { id: string; first_name: string; last_name: string; gender: string };
}

async function fetchRooms(accommodationId: string): Promise<RoomRow[]> {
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

async function fetchPilgrims(tripId: string): Promise<PilgrimForAssignment[]> {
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

/**
 * Wipes the accommodation's pilgrim assignments, except those of the frozen guide rooms and of
 * the pilgrims that are kept.
 */
async function wipeExistingAssignmentsForAccommodation(
  accommodationId: string,
  frozenRoomIds: ReadonlySet<string>,
  keptIds: string[],
): Promise<string[]> {
  const supabase = getSupabaseAdmin();
  const { data: roomRows, error: fetchError } = await supabase
    .from('room_availability')
    .select('id')
    .eq('accommodation_id', accommodationId);
  if (fetchError) {
    throw new Error(`Fetch Room IDs Error: ${fetchError.message}`);
  }
  const roomIds = (roomRows || []).map((row) => row.id).filter((id) => !frozenRoomIds.has(id));
  if (roomIds.length === 0) {
    return roomIds;
  }
  const wipe = supabase.from('room_assignments').delete().in('room_availability_id', roomIds);
  const { error: deleteError } = await (keptIds.length > 0
    ? wipe.not('pilgrim_id', 'in', `(${keptIds.join(',')})`)
    : wipe);
  if (deleteError) {
    throw new Error(`Wipe Assignments Error: ${deleteError.message}`);
  }
  return roomIds;
}

async function persistAssignments(
  assignments: AssignmentResult[],
  assignedBy: string | null,
): Promise<void> {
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

/**
 * The database refuses the whole insert for one pilgrim who booked another hotel meanwhile, so the
 * stays are read once more right before it.
 */
async function stillBookedHere(
  assignments: AssignmentResult[],
  accommodationId: string,
  tripId: string,
): Promise<AssignmentResult[]> {
  const upgradeStay = await fetchUpgradeStay(accommodationId, tripId);
  const pilgrims = assignments.map((assignment) => ({ id: assignment.pilgrim_id }));
  const { pool } = planHotelRun({ pilgrims, upgradeStay, accommodationId });
  const bookedHere = new Set(pool.map((pilgrim) => pilgrim.id));
  return assignments.filter((assignment) => bookedHere.has(assignment.pilgrim_id));
}

async function persistRoomGenderTypes(updates: RoomGenderUpdate[]): Promise<void> {
  const supabase = getSupabaseAdmin();
  for (const update of updates) {
    const { error } = await supabase
      .from('room_availability')
      .update({ gender_type: update.gender_type })
      .eq('id', update.room_availability_id);
    if (error) {
      throw new Error(`Update Room Gender Error: ${error.message}`);
    }
  }
}

function buildRoomDefinitions(rows: RoomRow[], placesByType: RoomTypePlaces): RoomDefinition[] {
  return rows.map((row) => ({
    id: row.id,
    room_number: row.room_number,
    room_type: row.room_type,
    capacity: placesByType[row.room_type] ?? 1,
    gender_type: null,
    occupants: [],
  }));
}

function partitionPilgrims(pilgrims: PilgrimForAssignment[]): {
  adults: PilgrimForAssignment[];
  babies: PilgrimForAssignment[];
} {
  const adults: PilgrimForAssignment[] = [];
  const babies: PilgrimForAssignment[] = [];
  for (const pilgrim of pilgrims) {
    if (pilgrim.room_type_booked && pilgrim.room_type_booked.trim().length > 0) {
      adults.push({ ...pilgrim, room_type_booked: normalizeRoomType(pilgrim.room_type_booked) });
    } else {
      babies.push(pilgrim);
    }
  }
  return { adults, babies };
}

function buildEmptyOutcome(): RoomAssignmentOutcome {
  return {
    success: true,
    message: REFUSAL_DUTCH_TEXT.noPilgrimsToAssign,
    assignedPilgrims: 0,
    unassignedPilgrims: [],
    unassignedPilgrimsWithReasons: [],
    rooms: [],
    errors: [],
  };
}

const ACCESS_DENIED_ERROR = REFUSAL_DUTCH_TEXT.noRoomAccess;

/**
 * The outcome for a caller who may not run the assignment (card #283):
 * nothing was wiped or written. `message` carries the guard's public reason
 * ('Unauthorized' / 'Forbidden'); `errors` the user-facing text.
 */
export function buildDeniedOutcome(reason: string): RoomAssignmentOutcome {
  return {
    success: false,
    message: reason,
    assignedPilgrims: 0,
    unassignedPilgrims: [],
    unassignedPilgrimsWithReasons: [],
    rooms: [],
    errors: [ACCESS_DENIED_ERROR],
  };
}

/** The outcome on an archived trip (card #467): nothing was wiped or written. */
export function buildArchivedOutcome(): RoomAssignmentOutcome {
  return { ...buildDeniedOutcome(TRIP_ARCHIVED_CODE), errors: [TRIP_ARCHIVED_MESSAGE] };
}

function buildSuccessOutcome(
  allocation: AllocationOutcome,
  rooms: RoomDefinition[],
): RoomAssignmentOutcome {
  return {
    success: true,
    assignedPilgrims: allocation.assignments.length,
    unassignedPilgrims: allocation.unassigned.map((reason) => reason.pilgrim_id),
    unassignedPilgrimsWithReasons: allocation.unassigned,
    rooms: rooms.map((room) => room.id),
    errors: [],
  };
}

interface AllocationInputs {
  roomRows: RoomRow[];
  pilgrims: PilgrimForAssignment[];
  roomTypePlaces: RoomTypePlaces;
  frozen: FrozenRoomsPlan;
  upgradeStay: UpgradeStay | null;
  accommodationId: string;
  /** Assignments that survived the wipe in rooms that are not frozen. */
  keptOccupants: FrozenRoomOccupant[];
}

/**
 * Allocates the pilgrims that are not placed yet over the rooms that are not frozen. With no
 * frozen room that is every pilgrim over every room, exactly as before card #680.
 */
function allocateOutsideFrozenRooms({
  roomRows,
  pilgrims,
  roomTypePlaces,
  frozen,
  upgradeStay,
  accommodationId,
  keptOccupants,
}: AllocationInputs) {
  const rooms = buildRoomDefinitions(
    roomRows.filter((row) => !frozen.roomIds.has(row.id)),
    roomTypePlaces,
  );
  const keptIds = new Set(keptPilgrimIds(upgradeStay, accommodationId));
  seatKeptPilgrims(
    rooms,
    keptOccupants,
    partitionPilgrims(pilgrims.filter((pilgrim) => keptIds.has(pilgrim.id))).adults,
  );
  const { pool: hotelPool } = planHotelRun({ pilgrims, upgradeStay, accommodationId });
  const pool = hotelPool.filter((pilgrim) => !frozen.occupantIds.has(pilgrim.id));
  const { adults, babies } = partitionPilgrims(pool);
  const allocation = allocate({ pilgrims: adults, rooms, roomTypePlaces });
  const kept = keptOccupants.filter((occupant) => keptIds.has(occupant.pilgrim_id));
  attachBabiesBesideKept(babies, allocation, { kept, pilgrims });
  if (upgradeStay) {
    const hotelRoomTypes = roomRows.map((row) => row.room_type);
    allocation.unassigned = explainMissingRoomTypes(allocation.unassigned, hotelRoomTypes);
  }
  return { allocation, rooms };
}

/**
 * Clears the hotel for a new run and reads what the run needs. The stays are read before the wipe:
 * they derive the actual hotel from the current assignments.
 */
async function wipeAndLoadInputs(accommodationId: string, tripId: string) {
  const upgradeStay = await fetchUpgradeStay(accommodationId, tripId);
  const frozenRooms = await fetchFrozenGuideRooms(accommodationId);
  const frozenRoomIds = frozenRooms.map((room) => room.roomId);
  const keptIds = keptPilgrimIds(upgradeStay, accommodationId);
  const openRoomIds = await wipeExistingAssignmentsForAccommodation(
    accommodationId,
    new Set(frozenRoomIds),
    keptIds,
  );
  const [roomRows, pilgrims, roomTypePlaces, occupants, keptOccupants] = await Promise.all([
    fetchRooms(accommodationId),
    fetchPilgrims(tripId),
    getRoomTypePlacesForAccommodation(accommodationId),
    fetchFrozenRoomOccupants(frozenRoomIds),
    fetchFrozenRoomOccupants(keptIds.length > 0 ? openRoomIds : []),
  ]);
  return {
    upgradeStay,
    frozenRooms,
    roomRows,
    pilgrims,
    roomTypePlaces,
    occupants,
    keptOccupants,
  };
}

export interface KeptPilgrimName {
  pilgrimId: string;
  firstName: string;
  lastName: string;
  bookedAccommodationId: string;
  actualAccommodationId: string;
}

/**
 * Card #803: who a new run of this stay leaves in another hotel than booked. The caller checks
 * the organizer's access to the accommodation first.
 */
export async function fetchKeptPilgrims(
  accommodationId: string,
  tripId: string,
): Promise<KeptPilgrimName[]> {
  const [upgradeStay, pilgrims] = await Promise.all([
    fetchUpgradeStay(accommodationId, tripId),
    fetchPilgrims(tripId),
  ]);
  return listKeptPilgrims(pilgrims, upgradeStay).map(({ pilgrim, ...hotels }) => ({
    pilgrimId: pilgrim.id,
    firstName: pilgrim.first_name,
    lastName: pilgrim.last_name,
    ...hotels,
  }));
}

export async function performAutomaticRoomAssignment(
  accommodationId: string,
  tripId: string,
  /** Stored as `assigned_by`; null when an admin acts through an org grant. */
  assignedBy: string | null,
): Promise<RoomAssignmentOutcome> {
  try {
    const inputs = await wipeAndLoadInputs(accommodationId, tripId);
    const { pilgrims, frozenRooms, occupants } = inputs;
    if (pilgrims.length === 0) {
      await replaceUnplacedReasons(accommodationId, []);
      return buildEmptyOutcome();
    }
    const frozen = planFrozenRooms({ frozenRooms, occupants, pilgrims });
    const { allocation, rooms } = allocateOutsideFrozenRooms({
      ...inputs,
      frozen,
      accommodationId,
    });
    const toInsert = inputs.upgradeStay
      ? await stillBookedHere(allocation.assignments, accommodationId, tripId)
      : allocation.assignments;
    await persistAssignments(toInsert, assignedBy);
    await persistRoomGenderTypes([...allocation.roomGenderUpdates, ...frozen.genderUpdates]);
    await replaceUnplacedReasons(accommodationId, allocation.unassigned);
    return buildSuccessOutcome(allocation, rooms);
  } catch (error) {
    void sendAlert({
      severity: 'P3',
      eventKey: 'actions.run-automatic-room-assignment.unhandled',
      title: 'Unhandled error running automatic room assignment',
      tripId,
      context: { accommodationId },
    });
    throw error;
  }
}
