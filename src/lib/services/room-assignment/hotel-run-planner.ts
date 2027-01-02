import { planFrozenRooms } from './frozen-guide-rooms';
import {
  explainMissingRoomTypes,
  keptPilgrimIds,
  listUnplacedPilgrims,
  pilgrimIdsInOtherHotel,
  planHotelRun,
} from './hotel-stays';
import {
  attachBabiesBesideKept,
  attachBabiesBesideRoommates,
  seatKeptPilgrims,
} from './kept-room-occupants';
import { allocate, normalizeRoomType } from './room-matcher';

import type { FrozenRoomOccupant } from './frozen-guide-rooms';
import type { HotelRunInputs, RoomRow } from './hotel-run-loader';
import type {
  AllocationOutcome,
  AssignmentResult,
  PilgrimForAssignment,
  RoomAssignmentRunMode,
  RoomDefinition,
  RoomGenderUpdate,
  RoomTypePlaces,
  UnassignedReason,
} from './types';

/**
 * Step 2 of an automatic run (card #865): decide who goes where. Pure: it reads and writes
 * nothing, so a run that fails here leaves the hotel as it is.
 */

/** What a run removes before it writes: every open room, except the pilgrims that are kept. */
export interface HotelClearance {
  roomIds: string[];
  keptPilgrimIds: string[];
}

export interface HotelRunPlan {
  accommodationId: string;
  tripId: string;
  hasPilgrims: boolean;
  /** The stay has an upgrade hotel, so the booked hotels are read again before the insert. */
  hasUpgradeStay: boolean;
  /** Card #853: the rooms to create before anybody is placed in them. */
  roomsToAdd: RoomRow[];
  /** Null when the run deletes nothing. */
  clearance: HotelClearance | null;
  assignments: AssignmentResult[];
  roomGenderUpdates: RoomGenderUpdate[];
  /** The stored gender of every room, to put back when a write fails. */
  currentRoomGenders: RoomGenderUpdate[];
  unassigned: UnassignedReason[];
  /** The rooms that were offered to the matcher. */
  offeredRoomIds: string[];
}

function buildRoomDefinitions(rows: RoomRow[], placesByType: RoomTypePlaces): RoomDefinition[] {
  return rows.map((row) => ({
    id: row.id,
    room_number: row.room_number,
    room_type: row.room_type,
    capacity: placesByType[row.room_type] ?? 1,
    gender_type: null,
    occupants: [],
    ...(row.is_spare ? { is_spare: row.is_spare } : {}),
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

/** Who the run places, and who already has a room in the rooms it offers. */
export interface HotelPopulation {
  pool: PilgrimForAssignment[];
  seated: FrozenRoomOccupant[];
}

/** `rebuild`: everybody of this hotel, beside the pilgrims that are kept. */
function rebuildPopulation(inputs: HotelRunInputs): HotelPopulation {
  const { pilgrims, upgradeStay, accommodationId } = inputs;
  const keptIds = new Set(keptPilgrimIds(upgradeStay, accommodationId));
  return {
    pool: planHotelRun({ pilgrims, upgradeStay, accommodationId }).pool,
    seated: inputs.openRoomOccupants.filter((occupant) => keptIds.has(occupant.pilgrim_id)),
  };
}

/** `unplaced_only`: who has no room in the stay yet, beside everybody who has one here. */
function unplacedPopulation(inputs: HotelRunInputs): HotelPopulation {
  const { pilgrims, upgradeStay, accommodationId, openRoomOccupants } = inputs;
  const placedPilgrimIds = [
    ...openRoomOccupants.map((occupant) => occupant.pilgrim_id),
    ...pilgrimIdsInOtherHotel(upgradeStay, accommodationId),
  ];
  return {
    pool: listUnplacedPilgrims({ pilgrims, upgradeStay, accommodationId, placedPilgrimIds }),
    seated: openRoomOccupants,
  };
}

/** Pilgrims that already sit in a guide room are not in the pool and get no unplaced reason. */
export function hotelPopulation(inputs: HotelRunInputs): HotelPopulation {
  const { pool, seated } =
    inputs.mode === 'unplaced_only' ? unplacedPopulation(inputs) : rebuildPopulation(inputs);
  const frozenIds = new Set(inputs.frozenOccupants.map((occupant) => occupant.pilgrim_id));
  return { pool: pool.filter((pilgrim) => !frozenIds.has(pilgrim.id)), seated };
}

/** Who has a room in this hotel whatever the run does: in a guide room, or seated (card #866). */
export function survivingPlacements(inputs: HotelRunInputs): FrozenRoomOccupant[] {
  return [...inputs.frozenOccupants, ...hotelPopulation(inputs).seated];
}

function clearanceOf(inputs: HotelRunInputs, openRoomIds: string[]): HotelClearance | null {
  if (inputs.mode === 'unplaced_only') {
    return null;
  }
  return {
    roomIds: openRoomIds,
    keptPilgrimIds: keptPilgrimIds(inputs.upgradeStay, inputs.accommodationId),
  };
}

/** `unplaced_only` changes only the rooms that gain somebody; a rebuild changes every room. */
function genderUpdatesOf(
  mode: RoomAssignmentRunMode,
  allocation: AllocationOutcome,
  frozenUpdates: RoomGenderUpdate[],
): RoomGenderUpdate[] {
  if (mode === 'rebuild') {
    return [...allocation.roomGenderUpdates, ...frozenUpdates];
  }
  const joinedRoomIds = new Set(allocation.assignments.map((entry) => entry.room_availability_id));
  return allocation.roomGenderUpdates.filter((update) =>
    joinedRoomIds.has(update.room_availability_id),
  );
}

function seatOccupants(
  rooms: RoomDefinition[],
  seated: FrozenRoomOccupant[],
  pilgrims: PilgrimForAssignment[],
): void {
  const seatedIds = new Set(seated.map((occupant) => occupant.pilgrim_id));
  const seatedPilgrims = pilgrims.filter((pilgrim) => seatedIds.has(pilgrim.id));
  seatKeptPilgrims(rooms, seated, partitionPilgrims(seatedPilgrims).adults);
}

function allocateOpenRooms(
  inputs: HotelRunInputs,
  rooms: RoomDefinition[],
  { pool, seated }: HotelPopulation,
): AllocationOutcome {
  const { pilgrims, roomTypePlaces, roomRows } = inputs;
  seatOccupants(rooms, seated, pilgrims);
  const { adults, babies } = partitionPilgrims(pool);
  const allocation = allocate({ pilgrims: adults, rooms, roomTypePlaces });
  const placement = { kept: seated, pilgrims };
  const waitingBabies = attachBabiesBesideRoommates(babies, allocation, placement);
  attachBabiesBesideKept(waitingBabies, allocation, placement);
  if (inputs.upgradeStay) {
    const hotelRoomTypes = roomRows.map((row) => row.room_type);
    allocation.unassigned = explainMissingRoomTypes(allocation.unassigned, hotelRoomTypes);
  }
  return allocation;
}

export function planHotelAssignment(inputs: HotelRunInputs): HotelRunPlan {
  const { accommodationId, tripId, pilgrims, upgradeStay, frozenRooms } = inputs;
  const frozen = planFrozenRooms({ frozenRooms, occupants: inputs.frozenOccupants, pilgrims });
  const openRows = inputs.roomRows.filter((row) => !frozen.roomIds.has(row.id));
  const rooms = buildRoomDefinitions(openRows, inputs.roomTypePlaces);
  const allocation = allocateOpenRooms(inputs, rooms, hotelPopulation(inputs));
  const offeredRoomIds = rooms.map((room) => room.id);
  return {
    accommodationId,
    tripId,
    hasPilgrims: pilgrims.length > 0,
    hasUpgradeStay: upgradeStay !== null,
    roomsToAdd: [],
    clearance: clearanceOf(inputs, offeredRoomIds),
    assignments: allocation.assignments,
    roomGenderUpdates: genderUpdatesOf(inputs.mode, allocation, frozen.genderUpdates),
    currentRoomGenders: inputs.roomRows.map(({ id, gender_type }) => ({
      room_availability_id: id,
      gender_type,
    })),
    unassigned: allocation.unassigned,
    offeredRoomIds,
  };
}
