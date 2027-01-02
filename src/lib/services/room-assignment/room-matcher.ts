import type {
  AllocationInput,
  AllocationOutcome,
  AssignmentResult,
  CohesionUnit,
  PilgrimForAssignment,
  PlacementInput,
  RoomDefinition,
  RoomGenderType,
  RoomGenderUpdate,
  RoomTypePlaces,
  UnassignedReason,
  UnassignedReasonCode,
  UnitGender,
} from './types';

/** A blank booked room type expresses no preference: every room type fits. */
export const NO_ROOM_TYPE_PREFERENCE = '';

/** Smallest capacity a room type can be chunked on when places are unknown. */
const FALLBACK_PLACES = 1;

export function normalizeRoomType(roomType: string | null | undefined): string {
  return roomType && roomType.trim().length > 0 ? roomType : NO_ROOM_TYPE_PREFERENCE;
}

function groupBy<T>(items: T[], keyFn: (item: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const key = keyFn(item);
    const bucket = map.get(key);
    if (bucket) {
      bucket.push(item);
    } else {
      map.set(key, [item]);
    }
  }
  return map;
}

function comparePilgrimsByName(left: PilgrimForAssignment, right: PilgrimForAssignment): number {
  const byName = left.last_name.localeCompare(right.last_name);
  if (byName !== 0) {
    return byName;
  }
  return left.id.localeCompare(right.id);
}

function interleaveByGender(pilgrims: PilgrimForAssignment[]): PilgrimForAssignment[] {
  const males = pilgrims
    .filter((candidate) => candidate.gender === 'male')
    .sort(comparePilgrimsByName);
  const females = pilgrims
    .filter((candidate) => candidate.gender === 'female')
    .sort(comparePilgrimsByName);
  const interleaved: PilgrimForAssignment[] = [];
  const longer = Math.max(males.length, females.length);
  for (let i = 0; i < longer; i += 1) {
    if (i < males.length) {
      interleaved.push(males[i]);
    }
    if (i < females.length) {
      interleaved.push(females[i]);
    }
  }
  return interleaved;
}

function orderPilgrimsForUnit(
  pilgrims: PilgrimForAssignment[],
  together: boolean,
): PilgrimForAssignment[] {
  const isMixed =
    pilgrims.some((candidate) => candidate.gender === 'male') &&
    pilgrims.some((candidate) => candidate.gender === 'female');
  if (together && isMixed) {
    return interleaveByGender(pilgrims);
  }
  return [...pilgrims].sort(comparePilgrimsByName);
}

function deriveUnitGender(pilgrims: PilgrimForAssignment[], together: boolean): UnitGender {
  const hasMale = pilgrims.some((pilgrim) => pilgrim.gender === 'male');
  const hasFemale = pilgrims.some((pilgrim) => pilgrim.gender === 'female');
  if (together && hasMale && hasFemale) {
    return 'mixed';
  }
  return hasFemale ? 'female' : 'male';
}

function bookingKey(pilgrim: PilgrimForAssignment): string {
  return pilgrim.booking_number || `unknown_${pilgrim.id}`;
}

function makeUnit(pilgrims: PilgrimForAssignment[], together: boolean): CohesionUnit {
  return {
    booking_number: bookingKey(pilgrims[0]),
    co_bookers_together: together,
    booked_type: normalizeRoomType(pilgrims[0].room_type_booked),
    gender: deriveUnitGender(pilgrims, together),
    pilgrims: orderPilgrimsForUnit(pilgrims, together),
  };
}

function splitBookingByFlag(pilgrims: PilgrimForAssignment[]): {
  together: PilgrimForAssignment[];
  apart: PilgrimForAssignment[];
} {
  const together: PilgrimForAssignment[] = [];
  const apart: PilgrimForAssignment[] = [];
  for (const pilgrim of pilgrims) {
    (pilgrim.co_bookers_together ? together : apart).push(pilgrim);
  }
  return { together, apart };
}

function splitApartByGender(pilgrims: PilgrimForAssignment[]): PilgrimForAssignment[][] {
  const buckets = groupBy(pilgrims, (pilgrim) => pilgrim.gender);
  return Array.from(buckets.values());
}

function bookingToUnits(pilgrims: PilgrimForAssignment[]): CohesionUnit[] {
  const { together, apart } = splitBookingByFlag(pilgrims);
  const units: CohesionUnit[] = [];
  if (together.length > 0) {
    units.push(makeUnit(together, true));
  }
  for (const bucket of splitApartByGender(apart)) {
    units.push(makeUnit(bucket, false));
  }
  return units;
}

/**
 * A unit shares one booked room type: after an amendment one booking can hold a
 * double and a single, and the first person's type must not decide for all (#650).
 */
function bookingRoomTypeKey(pilgrim: PilgrimForAssignment): string {
  return `${bookingKey(pilgrim)}\u0000${normalizeRoomType(pilgrim.room_type_booked)}`;
}

export function buildCohesionUnits(pilgrims: PilgrimForAssignment[]): CohesionUnit[] {
  const byBooking = groupBy(pilgrims, bookingRoomTypeKey);
  const units: CohesionUnit[] = [];
  for (const bookingPilgrims of byBooking.values()) {
    units.push(...bookingToUnits(bookingPilgrims));
  }
  return sortUnitsForPlacement(units);
}

function sortUnitsForPlacement(units: CohesionUnit[]): CohesionUnit[] {
  return [...units].sort(compareUnitsForPlacement);
}

function compareUnitsForPlacement(left: CohesionUnit, right: CohesionUnit): number {
  if (right.pilgrims.length !== left.pilgrims.length) {
    return right.pilgrims.length - left.pilgrims.length;
  }
  if (left.co_bookers_together !== right.co_bookers_together) {
    return left.co_bookers_together ? -1 : 1;
  }
  if (left.booked_type !== right.booked_type) {
    return left.booked_type.localeCompare(right.booked_type);
  }
  return left.booking_number.localeCompare(right.booking_number);
}

function chunkUnitForCapacity(unit: CohesionUnit, capacity: number): CohesionUnit[] {
  if (capacity <= 0 || unit.pilgrims.length <= capacity) {
    return [unit];
  }
  const chunks: CohesionUnit[] = [];
  for (let i = 0; i < unit.pilgrims.length; i += capacity) {
    const slice = unit.pilgrims.slice(i, i + capacity);
    chunks.push({
      booking_number: unit.booking_number,
      co_bookers_together: unit.co_bookers_together,
      booked_type: unit.booked_type,
      gender: deriveUnitGender(slice, unit.co_bookers_together),
      pilgrims: slice,
    });
  }
  return chunks;
}

function roomHasBookingExclusivity(room: RoomDefinition): boolean {
  return room.occupants.some((occupant) => occupant.co_bookers_together);
}

function distinctBookingNumbers(room: RoomDefinition): Set<string> {
  return new Set(room.occupants.map((occupant) => occupant.booking_number));
}

function genderMatchesRoom(unitGender: UnitGender, roomGender: RoomGenderType | null): boolean {
  if (roomGender === null) {
    return true;
  }
  if (unitGender === 'mixed') {
    return roomGender === 'Mixed';
  }
  if (unitGender === 'male') {
    return roomGender === 'Male';
  }
  return roomGender === 'Female';
}

function roomHasCapacity(room: RoomDefinition, needed: number): boolean {
  return room.capacity - room.occupants.length >= needed;
}

function roomTypeMatches(room: RoomDefinition, bookedType: string): boolean {
  return bookedType === NO_ROOM_TYPE_PREFERENCE || room.room_type === bookedType;
}

function isExclusivityCompatible(room: RoomDefinition, unit: CohesionUnit): boolean {
  if (room.occupants.length === 0) {
    return true;
  }
  if (roomHasBookingExclusivity(room) || unit.co_bookers_together) {
    return (
      distinctBookingNumbers(room).has(unit.booking_number) &&
      distinctBookingNumbers(room).size === 1
    );
  }
  return true;
}

export function isRoomCompatibleForUnit(room: RoomDefinition, unit: CohesionUnit): boolean {
  if (!roomTypeMatches(room, unit.booked_type)) {
    return false;
  }
  if (!roomHasCapacity(room, unit.pilgrims.length)) {
    return false;
  }
  if (!genderMatchesRoom(unit.gender, room.gender_type)) {
    return false;
  }
  return isExclusivityCompatible(room, unit);
}

function compareRoomsForBestFit(left: RoomDefinition, right: RoomDefinition): number {
  const leftFree = left.capacity - left.occupants.length;
  const rightFree = right.capacity - right.occupants.length;
  if (leftFree !== rightFree) {
    return leftFree - rightFree;
  }
  if (left.is_spare !== right.is_spare) {
    return left.is_spare ? 1 : -1;
  }
  return left.room_number.localeCompare(right.room_number);
}

export function findBestFitRoom(
  unit: CohesionUnit,
  rooms: RoomDefinition[],
): RoomDefinition | null {
  const candidates = rooms.filter((room) => isRoomCompatibleForUnit(room, unit));
  if (candidates.length === 0) {
    return null;
  }
  return [...candidates].sort(compareRoomsForBestFit)[0];
}

function deriveRoomGender(room: RoomDefinition): RoomGenderType {
  const hasMale = room.occupants.some((occupant) => occupant.gender === 'male');
  const hasFemale = room.occupants.some((occupant) => occupant.gender === 'female');
  if (hasMale && hasFemale) {
    return 'Mixed';
  }
  return hasFemale ? 'Female' : 'Male';
}

function commitUnit(unit: CohesionUnit, room: RoomDefinition, results: AssignmentResult[]): void {
  for (const pilgrim of unit.pilgrims) {
    room.occupants.push(pilgrim);
    results.push({ pilgrim_id: pilgrim.id, room_availability_id: room.id });
  }
  room.gender_type = deriveRoomGender(room);
}

function placeUnitChunks(
  chunks: CohesionUnit[],
  rooms: RoomDefinition[],
  results: AssignmentResult[],
): { placedAll: boolean; unplaced: CohesionUnit[] } {
  const unplaced: CohesionUnit[] = [];
  for (const chunk of chunks) {
    const room = findBestFitRoom(chunk, rooms);
    if (!room) {
      unplaced.push(chunk);
      continue;
    }
    commitUnit(chunk, room, results);
  }
  return { placedAll: unplaced.length === 0, unplaced };
}

function configuredPlaces(roomTypePlaces: RoomTypePlaces, roomType: string): number | undefined {
  return Object.hasOwn(roomTypePlaces, roomType) ? roomTypePlaces[roomType] : undefined;
}

function maxCapacityAmongMatchingRooms(bookedType: string, rooms: RoomDefinition[]): number {
  const matching = rooms.filter((room) => roomTypeMatches(room, bookedType));
  if (matching.length === 0) {
    return FALLBACK_PLACES;
  }
  return Math.max(...matching.map((room) => room.capacity));
}

function pickCapacityForChunking(unit: CohesionUnit, input: PlacementInput): number {
  const places = configuredPlaces(input.roomTypePlaces, unit.booked_type);
  return places ?? maxCapacityAmongMatchingRooms(unit.booked_type, input.rooms);
}

export function placeUnits(input: PlacementInput): CohesionUnit[] {
  const unplaced: CohesionUnit[] = [];
  for (const unit of input.units) {
    const capacity = pickCapacityForChunking(unit, input);
    const chunks = chunkUnitForCapacity(unit, capacity);
    const outcome = placeUnitChunks(chunks, input.rooms, input.results);
    if (!outcome.placedAll) {
      unplaced.push(...outcome.unplaced);
    }
  }
  return unplaced;
}

function flattenUnitsToPilgrims(units: CohesionUnit[]): PilgrimForAssignment[] {
  return units.flatMap((unit) => unit.pilgrims);
}

function pilgrimToSingletonUnit(pilgrim: PilgrimForAssignment): CohesionUnit {
  return {
    booking_number: bookingKey(pilgrim),
    co_bookers_together: pilgrim.co_bookers_together,
    booked_type: normalizeRoomType(pilgrim.room_type_booked),
    gender: pilgrim.gender,
    pilgrims: [pilgrim],
  };
}

function canRoomAcceptSameBookingRemainder(
  room: RoomDefinition,
  pilgrim: PilgrimForAssignment,
): boolean {
  if (room.occupants.length === 0) {
    return false;
  }
  const bookings = distinctBookingNumbers(room);
  if (bookings.size !== 1 || !bookings.has(pilgrim.booking_number)) {
    return false;
  }
  return isRoomCompatibleForUnit(room, pilgrimToSingletonUnit(pilgrim));
}

function canRoomAcceptCrossBookingRemainder(
  room: RoomDefinition,
  pilgrim: PilgrimForAssignment,
): boolean {
  if (room.occupants.length === 0) {
    return false;
  }
  if (pilgrim.co_bookers_together || roomHasBookingExclusivity(room)) {
    return false;
  }
  return isRoomCompatibleForUnit(room, pilgrimToSingletonUnit(pilgrim));
}

interface PlacementAttempt {
  pilgrim: PilgrimForAssignment;
  rooms: RoomDefinition[];
  results: AssignmentResult[];
  predicate: (room: RoomDefinition) => boolean;
}

function placePilgrimWithPredicate(attempt: PlacementAttempt): boolean {
  const candidates = attempt.rooms.filter(attempt.predicate);
  if (candidates.length === 0) {
    return false;
  }
  const room = [...candidates].sort(compareRoomsForBestFit)[0];
  commitUnit(pilgrimToSingletonUnit(attempt.pilgrim), room, attempt.results);
  return true;
}

export function fillWithinBooking(
  remainders: PilgrimForAssignment[],
  rooms: RoomDefinition[],
  results: AssignmentResult[],
): PilgrimForAssignment[] {
  const stillUnplaced: PilgrimForAssignment[] = [];
  for (const pilgrim of remainders) {
    const placed = placePilgrimWithPredicate({
      pilgrim,
      rooms,
      results,
      predicate: (room) => canRoomAcceptSameBookingRemainder(room, pilgrim),
    });
    if (!placed) {
      stillUnplaced.push(pilgrim);
    }
  }
  return stillUnplaced;
}

export function fillBetweenBookings(
  remainders: PilgrimForAssignment[],
  rooms: RoomDefinition[],
  results: AssignmentResult[],
): PilgrimForAssignment[] {
  const stillUnplaced: PilgrimForAssignment[] = [];
  for (const pilgrim of remainders) {
    const placed = placePilgrimWithPredicate({
      pilgrim,
      rooms,
      results,
      predicate: (room) => canRoomAcceptCrossBookingRemainder(room, pilgrim),
    });
    if (!placed) {
      stillUnplaced.push(pilgrim);
    }
  }
  return stillUnplaced;
}

/** What the roommates (card #865) are placed in and written to. */
type RoommatePlacement = Omit<PlacementInput, 'units'>;

interface RoommateOutcome {
  /** Groups that fit in a room of their type, but found none: never split over other rooms. */
  refusedGroups: CohesionUnit[];
  /** What is left of the groups that are larger than every room of their type. */
  unplacedChunks: CohesionUnit[];
}

/** One group of roommates: placed whole, with the real mix of its members as its gender. */
function makeRoommateUnit(roommates: PilgrimForAssignment[]): CohesionUnit {
  return {
    booking_number: bookingKey(roommates[0]),
    co_bookers_together: roommates.some((pilgrim) => pilgrim.co_bookers_together),
    booked_type: normalizeRoomType(roommates[0].room_type_booked),
    gender: deriveUnitGender(roommates, true),
    pilgrims: [...roommates].sort(comparePilgrimsByName),
  };
}

function isSameRoommateGroup(left: PilgrimForAssignment, right: PilgrimForAssignment): boolean {
  return left.roommate_group === right.roommate_group;
}

/** Men and women share a room as roommates, or as one booking that travels together. */
function mayMixWithOccupants(room: RoomDefinition, pilgrim: PilgrimForAssignment): boolean {
  return room.occupants.every(
    (occupant) =>
      isSameRoommateGroup(occupant, pilgrim) ||
      (occupant.co_bookers_together && pilgrim.co_bookers_together),
  );
}

function canJoinRoommate(room: RoomDefinition, pilgrim: PilgrimForAssignment): boolean {
  if (!room.occupants.some((occupant) => isSameRoommateGroup(occupant, pilgrim))) {
    return false;
  }
  const candidate = mayMixWithOccupants(room, pilgrim) ? { ...room, gender_type: null } : room;
  return isRoomCompatibleForUnit(candidate, pilgrimToSingletonUnit(pilgrim));
}

/** Seats everybody beside a roommate who already has a room; returns who is still waiting. */
function joinSeatedRoommates(
  pilgrims: PilgrimForAssignment[],
  { rooms, results }: RoommatePlacement,
): PilgrimForAssignment[] {
  return [...pilgrims].sort(comparePilgrimsByName).filter((pilgrim) => {
    const room = rooms.find((candidate) => canJoinRoommate(candidate, pilgrim));
    if (!room) {
      return true;
    }
    commitUnit(pilgrimToSingletonUnit(pilgrim), room, results);
    return false;
  });
}

function holdsOtherRoommatesOfBooking(room: RoomDefinition, unit: CohesionUnit): boolean {
  return room.occupants.some(
    (occupant) =>
      occupant.booking_number === unit.booking_number &&
      occupant.roommate_group !== null &&
      !isSameRoommateGroup(occupant, unit.pilgrims[0]),
  );
}

/** Two rooms of one booking stay two rooms, unless there is nowhere else to go. */
function findRoomForRoommates(unit: CohesionUnit, rooms: RoomDefinition[]): RoomDefinition | null {
  const separateRooms = rooms.filter((room) => !holdsOtherRoommatesOfBooking(room, unit));
  return findBestFitRoom(unit, separateRooms) ?? findBestFitRoom(unit, rooms);
}

function placeWholeGroups(
  groups: CohesionUnit[],
  { rooms, results }: RoommatePlacement,
): CohesionUnit[] {
  return groups.filter((group) => {
    const room = findRoomForRoommates(group, rooms);
    if (!room) {
      return true;
    }
    commitUnit(group, room, results);
    return false;
  });
}

function placeRoommates(
  pilgrims: PilgrimForAssignment[],
  placement: RoommatePlacement,
): RoommateOutcome {
  const waiting = joinSeatedRoommates(pilgrims, placement);
  const byGroup = groupBy(waiting, (pilgrim) => String(pilgrim.roommate_group));
  const groups = sortUnitsForPlacement([...byGroup.values()].map(makeRoommateUnit));
  const fitsInARoom = (group: CohesionUnit) =>
    group.pilgrims.length <= maxCapacityAmongMatchingRooms(group.booked_type, placement.rooms);
  const unplacedChunks = groups
    .filter((group) => !fitsInARoom(group))
    .flatMap((group) => placeUnits({ ...placement, units: buildCohesionUnits(group.pilgrims) }));
  return {
    refusedGroups: placeWholeGroups(groups.filter(fitsInARoom), placement),
    unplacedChunks,
  };
}

/**
 * A chosen room of the own booking with a free place of the booked type. The sharing rule already
 * limits who travels together to rooms of their own booking; the gender of the room only counts
 * when somebody in it does not travel together.
 */
function canJoinChosenRoom(room: RoomDefinition, pilgrim: PilgrimForAssignment): boolean {
  if (!room.occupants.some((occupant) => occupant.roommate_group !== null)) {
    return false;
  }
  const travelsTogether = room.occupants.every((occupant) => occupant.co_bookers_together);
  const candidate = travelsTogether ? { ...room, gender_type: null } : room;
  return isRoomCompatibleForUnit(candidate, pilgrimToSingletonUnit(pilgrim));
}

/** Seats who made no choice in a chosen room of their booking; returns who is still waiting. */
function joinChosenRooms(
  pilgrims: PilgrimForAssignment[],
  { rooms, results }: RoommatePlacement,
): PilgrimForAssignment[] {
  const joined = new Set(
    pilgrims
      .filter((pilgrim) => pilgrim.co_bookers_together)
      .sort(comparePilgrimsByName)
      .filter((pilgrim) =>
        placePilgrimWithPredicate({
          pilgrim,
          rooms,
          results,
          predicate: (room) => canJoinChosenRoom(room, pilgrim),
        }),
      ),
  );
  return pilgrims.filter((pilgrim) => !joined.has(pilgrim));
}

function classifyUnassignedReason(
  pilgrim: PilgrimForAssignment,
  rooms: RoomDefinition[],
): UnassignedReasonCode {
  const bookedType = normalizeRoomType(pilgrim.room_type_booked);
  const sameType = rooms.filter((room) => roomTypeMatches(room, bookedType));
  if (sameType.length === 0) {
    return 'NO_ROOM_OF_TYPE';
  }
  if (sameType.every((room) => !roomHasCapacity(room, 1))) {
    return 'CAPACITY_EXHAUSTED';
  }
  if (sameType.every((room) => roomHasBookingExclusivity(room))) {
    return 'BOOKING_EXCLUSIVITY_CONFLICT';
  }
  return 'NO_ROOM_FOR_GENDER';
}

function buildUnassignedReason(
  pilgrim: PilgrimForAssignment,
  rooms: RoomDefinition[],
): UnassignedReason {
  return {
    pilgrim_id: pilgrim.id,
    reason_code: classifyUnassignedReason(pilgrim, rooms),
    room_type: normalizeRoomType(pilgrim.room_type_booked),
    gender: pilgrim.gender,
  };
}

function captureRoomGenderUpdates(rooms: RoomDefinition[]): RoomGenderUpdate[] {
  return rooms.map((room) => ({
    room_availability_id: room.id,
    gender_type: room.gender_type,
  }));
}

function buildUnassignedReasons(
  unplaced: PilgrimForAssignment[],
  rooms: RoomDefinition[],
): UnassignedReason[] {
  return unplaced.map((pilgrim) => buildUnassignedReason(pilgrim, rooms));
}

/** A group is not split, so "no room for this gender" can mean: no room with places for all. */
function buildRefusedGroupReasons(
  group: CohesionUnit,
  rooms: RoomDefinition[],
): UnassignedReason[] {
  const placesForAll = rooms.some(
    (room) =>
      roomTypeMatches(room, group.booked_type) && roomHasCapacity(room, group.pilgrims.length),
  );
  return buildUnassignedReasons(group.pilgrims, rooms).map((reason) =>
    reason.reason_code === 'NO_ROOM_FOR_GENDER' && !placesForAll
      ? { ...reason, reason_code: 'BOOKING_EXCLUSIVITY_CONFLICT' }
      : reason,
  );
}

export function allocate(input: AllocationInput): AllocationOutcome {
  const { pilgrims, rooms, roomTypePlaces } = input;
  const assignments: AssignmentResult[] = [];
  const placement = { rooms, results: assignments, roomTypePlaces };
  const roommates = pilgrims.filter((pilgrim) => pilgrim.roommate_group !== null);
  const { refusedGroups, unplacedChunks } = placeRoommates(roommates, placement);
  const withoutChoice = pilgrims.filter((pilgrim) => pilgrim.roommate_group === null);
  const units = buildCohesionUnits(joinChosenRooms(withoutChoice, placement));
  const unplacedUnits = placeUnits({ ...placement, units });
  const phase1Remainders = flattenUnitsToPilgrims([...unplacedChunks, ...unplacedUnits]);
  const afterPhase1 = fillWithinBooking(phase1Remainders, rooms, assignments);
  const afterPhase2 = fillBetweenBookings(afterPhase1, rooms, assignments);
  return {
    assignments,
    unassigned: [
      ...refusedGroups.flatMap((group) => buildRefusedGroupReasons(group, rooms)),
      ...buildUnassignedReasons(afterPhase2, rooms),
    ],
    roomGenderUpdates: captureRoomGenderUpdates(rooms),
  };
}

export function attachBabiesToBookingRooms(
  babies: PilgrimForAssignment[],
  outcome: AllocationOutcome,
  allPilgrims: PilgrimForAssignment[],
): void {
  const pilgrimsById = new Map(allPilgrims.map((pilgrim) => [pilgrim.id, pilgrim]));
  const bookingToRoom = mapBookingsToRooms(outcome.assignments, pilgrimsById);
  for (const baby of babies) {
    const roomId = bookingToRoom.get(baby.booking_number);
    if (roomId) {
      outcome.assignments.push({ pilgrim_id: baby.id, room_availability_id: roomId });
    }
  }
}

/** The room of the main booker, or the first room of the booking when they have none here. */
function mapBookingsToRooms(
  assignments: AssignmentResult[],
  pilgrimsById: Map<string, PilgrimForAssignment>,
): Map<string, string> {
  const map = new Map<string, string>();
  for (const assignment of assignments) {
    const pilgrim = pilgrimsById.get(assignment.pilgrim_id);
    if (pilgrim && (pilgrim.is_main_booker || !map.has(pilgrim.booking_number))) {
      map.set(pilgrim.booking_number, assignment.room_availability_id);
    }
  }
  return map;
}
