import type { AssignmentResult, BookingGroup, PilgrimForAssignment, RoomDefinition } from './types';

export function groupPilgrimsByRoomType(
  pilgrims: PilgrimForAssignment[],
): Record<string, PilgrimForAssignment[]> {
  const map: Record<string, PilgrimForAssignment[]> = {};
  for (const pilgrim of pilgrims) {
    if (!pilgrim.room_type_booked) {
      continue;
    }
    if (!map[pilgrim.room_type_booked]) {
      map[pilgrim.room_type_booked] = [];
    }
    map[pilgrim.room_type_booked].push(pilgrim);
  }
  return map;
}

function determineGenderComposition(members: PilgrimForAssignment[]): 'male' | 'female' | 'mixed' {
  const hasMan = members.some((member) => member.gender === 'male');
  const hasWoman = members.some((member) => member.gender === 'female');
  if (hasMan && hasWoman) {
    return 'mixed';
  }
  return hasWoman ? 'female' : 'male';
}

export function createBookingGroups(pilgrims: PilgrimForAssignment[]): BookingGroup[] {
  const map: Record<string, PilgrimForAssignment[]> = {};
  for (const pilgrim of pilgrims) {
    const key = pilgrim.booking_number || `unknown_${pilgrim.id}`;
    if (!map[key]) {
      map[key] = [];
    }
    map[key].push(pilgrim);
  }

  return Object.entries(map).map(([bookingNumber, members]) => ({
    booking_number: bookingNumber,
    pilgrims: members,
    gender_composition: determineGenderComposition(members),
    original_size: members.length,
  }));
}

function isRoomEligibleForGroup(room: RoomDefinition, group: BookingGroup): boolean {
  const freeSpace = room.capacity - room.occupants.length;
  if (freeSpace < group.pilgrims.length) {
    return false;
  }
  if (room.is_locked) {
    return false;
  }
  if (room.occupants.length === 0) {
    return true;
  }
  if (group.gender_composition === 'mixed') {
    return false;
  }
  return room.gender_lock === group.gender_composition;
}

export function findBestRoomForGroup(
  group: BookingGroup,
  rooms: RoomDefinition[],
): RoomDefinition | null {
  const candidates = rooms.filter((room) => isRoomEligibleForGroup(room, group));
  if (candidates.length === 0) {
    return null;
  }

  candidates.sort((roomA, roomB) => {
    const aOccupied = roomA.occupants.length > 0 ? 1 : 0;
    const bOccupied = roomB.occupants.length > 0 ? 1 : 0;
    return bOccupied - aOccupied;
  });

  return candidates[0];
}

export function commitAssignment(
  group: BookingGroup,
  room: RoomDefinition,
  results: AssignmentResult[],
): void {
  for (const pilgrim of group.pilgrims) {
    room.occupants.push(pilgrim.id);
    results.push({ pilgrim_id: pilgrim.id, room_availability_id: room.id });
  }

  if (group.gender_composition === 'mixed') {
    room.gender_lock = 'mixed';
    room.is_locked = true;
  } else {
    room.gender_lock = group.gender_composition;
  }
}

function findAnyAvailableRoom(
  rooms: RoomDefinition[],
  genderComposition: 'male' | 'female' | 'mixed',
): RoomDefinition | undefined {
  return rooms.find(
    (room) =>
      !room.is_locked && (room.gender_lock === null || room.gender_lock === genderComposition),
  );
}

export function assignGroupToRoom(
  group: BookingGroup,
  rooms: RoomDefinition[],
  results: AssignmentResult[],
): void {
  if (group.pilgrims.length === 0) {
    return;
  }

  const bestRoom = findBestRoomForGroup(group, rooms);
  if (bestRoom) {
    commitAssignment(group, bestRoom, results);
    return;
  }

  splitAndAssignGroup(group, rooms, results);
}

function splitAndAssignGroup(
  group: BookingGroup,
  rooms: RoomDefinition[],
  results: AssignmentResult[],
): void {
  const anyRoom = findAnyAvailableRoom(rooms, group.gender_composition);
  if (!anyRoom || group.pilgrims.length === 0) {
    return;
  }

  const subGroup: BookingGroup = { ...group, pilgrims: group.pilgrims.slice(0, 1) };
  const placed = findBestRoomForGroup(subGroup, rooms);

  if (placed) {
    commitAssignment(subGroup, placed, results);
    const remaining: BookingGroup = { ...group, pilgrims: group.pilgrims.slice(1) };
    assignGroupToRoom(remaining, rooms, results);
  }
}

interface ProcessRoomTypeParams {
  roomType: string;
  pilgrims: PilgrimForAssignment[];
  roomState: RoomDefinition[];
  results: AssignmentResult[];
}

export function processRoomType(params: ProcessRoomTypeParams): void {
  const { roomType, pilgrims, roomState, results } = params;
  const eligibleRooms = roomState.filter((room) => room.room_type === roomType);
  const groups = createBookingGroups(pilgrims);
  groups.sort((groupA, groupB) => groupB.pilgrims.length - groupA.pilgrims.length);

  for (const group of groups) {
    assignGroupToRoom(group, eligibleRooms, results);
  }
}

function buildBookingToRoomMap(
  assignments: AssignmentResult[],
  allPilgrims: PilgrimForAssignment[],
): Map<string, string> {
  const map = new Map<string, string>();
  for (const assignment of assignments) {
    const pilgrim = allPilgrims.find((candidate) => candidate.id === assignment.pilgrim_id);
    if (pilgrim?.booking_number && !map.has(pilgrim.booking_number)) {
      map.set(pilgrim.booking_number, assignment.room_availability_id);
    }
  }
  return map;
}

interface AssignBabiesParams {
  babyPilgrims: PilgrimForAssignment[];
  newAssignments: AssignmentResult[];
  existingAssignments: AssignmentResult[];
  allPilgrims: PilgrimForAssignment[];
}

export function assignBabies(params: AssignBabiesParams): void {
  const { babyPilgrims, newAssignments, existingAssignments, allPilgrims } = params;
  const existingMap = buildBookingToRoomMap(existingAssignments, allPilgrims);
  const newMap = buildBookingToRoomMap(newAssignments, allPilgrims);

  for (const baby of babyPilgrims) {
    const bookingNumber = baby.booking_number || `unknown_${baby.id}`;
    const roomId = existingMap.get(bookingNumber) ?? newMap.get(bookingNumber);

    if (roomId) {
      newAssignments.push({ pilgrim_id: baby.id, room_availability_id: roomId });
    }
  }
}
