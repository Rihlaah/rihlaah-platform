import { normalizeRoomType } from './room-matcher';

import type { FrozenRoomOccupant } from './frozen-guide-rooms';
import type { HotelPopulation } from './hotel-run-planner';
import type { PilgrimForAssignment, RoomTypePlaces } from './types';

/**
 * Card #866: who shares a room is decided once per run of a trip. For the hotel that is being
 * planned, everybody follows in this order: the room they have in the earliest other hotel, the
 * room they chose (card #865), and otherwise the rules of the matcher. Pure logic; the outcome is
 * the `roommate_group` the matcher already understands.
 */

/** Who has a room in one hotel. */
export type HotelPlacements = FrozenRoomOccupant[];

export interface TripRoommatesInput extends HotelPopulation {
  pilgrims: PilgrimForAssignment[];
  roomTypePlaces: RoomTypePlaces;
  /** The rooms of the other hotels, the earliest check-in first. */
  otherHotels: HotelPlacements[];
}

/** Pilgrim id -> what they have in common with their roommates: a room, or a choice. */
type Relation = Map<string, string>;
type GroupByPilgrim = Map<string, string>;

const KEY_SEPARATOR = '\u0000';
const DEFAULT_PLACES = 1;

function takesBed(pilgrim: PilgrimForAssignment): boolean {
  return pilgrim.room_type_booked.trim().length > 0;
}

function roomRelation(placements: HotelPlacements): Relation {
  return new Map(
    placements.map((entry) => [entry.pilgrim_id, `room:${entry.room_availability_id}`]),
  );
}

function choiceRelation(pilgrims: PilgrimForAssignment[]): Relation {
  return new Map(
    pilgrims.flatMap(({ id, roommate_group }) => (roommate_group ? [[id, roommate_group]] : [])),
  );
}

function groupPilgrims(
  pilgrims: PilgrimForAssignment[],
  keyOf: (pilgrim: PilgrimForAssignment) => string | undefined,
): Map<string, PilgrimForAssignment[]> {
  const groups = new Map<string, PilgrimForAssignment[]>();
  for (const pilgrim of pilgrims) {
    const key = keyOf(pilgrim);
    if (key !== undefined) {
      groups.set(key, [...(groups.get(key) ?? []), pilgrim]);
    }
  }
  return groups;
}

/** Beds the group of `host` needs in this hotel: who still gets a room, and who sleeps beside them. */
function bedsNeeded(host: PilgrimForAssignment, groups: GroupByPilgrim, input: TripRoommatesInput) {
  const waiting = input.pool.filter(
    (pilgrim) => takesBed(pilgrim) && groups.get(pilgrim.id) === groups.get(host.id),
  );
  const bedTakerIds = new Set(input.pilgrims.filter(takesBed).map((pilgrim) => pilgrim.id));
  const roomId = input.seated.find((entry) => entry.pilgrim_id === host.id)?.room_availability_id;
  const beside = input.seated.filter(
    (entry) => entry.room_availability_id === roomId && bedTakerIds.has(entry.pilgrim_id),
  );
  return waiting.length + beside.length;
}

/**
 * Gives everybody of one room or choice the same group. Who is not in a group yet joins a roommate
 * who is, as long as that group still fits in one room; the others start a group of their own.
 */
function joinRoommates(
  [key, members]: [string, PilgrimForAssignment[]],
  groups: GroupByPilgrim,
  input: TripRoommatesInput,
): void {
  const hosts = members.filter((member) => groups.has(member.id));
  for (const newcomer of members.filter((member) => !groups.has(member.id))) {
    const places = input.roomTypePlaces[newcomer.room_type_booked] ?? DEFAULT_PLACES;
    const host = hosts.find((candidate) => bedsNeeded(candidate, groups, input) < places);
    groups.set(newcomer.id, (host && groups.get(host.id)) ?? key);
  }
}

/** The sharing rules of the matcher: another booking only without "samenreizen" and mixed rooms. */
function mayShareRoom(roommates: PilgrimForAssignment[]): boolean {
  const bookings = new Set(roommates.map((pilgrim) => pilgrim.booking_number || pilgrim.id));
  const genders = new Set(roommates.map((pilgrim) => pilgrim.gender));
  const travelsTogether = roommates.some((pilgrim) => pilgrim.co_bookers_together);
  return bookings.size === 1 || (!travelsTogether && genders.size === 1);
}

/**
 * A room filled by hand can hold people who may not share one in a run, or who booked another room
 * type. Those only follow the roommates of their own type and booking.
 */
function splitByRules(bedTakers: PilgrimForAssignment[], groups: GroupByPilgrim): GroupByPilgrim {
  const byType = groupPilgrims(bedTakers, (pilgrim) => {
    const group = groups.get(pilgrim.id);
    return group && [group, normalizeRoomType(pilgrim.room_type_booked)].join(KEY_SEPARATOR);
  });
  const allowed: GroupByPilgrim = new Map();
  for (const [key, roommates] of byType) {
    const together = mayShareRoom(roommates);
    for (const pilgrim of roommates) {
      const ownKey = [key, pilgrim.booking_number || pilgrim.id].join(KEY_SEPARATOR);
      allowed.set(pilgrim.id, together ? key : ownKey);
    }
  }
  return allowed;
}

/** Whom a person without a bed sleeps beside in the earliest other hotel, somebody of their own booking first. */
function findRoommateOfBedless(
  bedless: PilgrimForAssignment,
  bedTakers: PilgrimForAssignment[],
  rooms: Relation[],
): PilgrimForAssignment | undefined {
  for (const room of rooms.filter((relation) => relation.has(bedless.id))) {
    const roommates = bedTakers.filter(({ id }) => room.get(id) === room.get(bedless.id));
    const ownBooking = roommates.find((mate) => mate.booking_number === bedless.booking_number);
    if (roommates.length > 0) {
      return ownBooking ?? roommates[0];
    }
  }
  return undefined;
}

/** The pilgrims of the trip with the roommates they get in this hotel. */
export function followTripRoommates(input: TripRoommatesInput): PilgrimForAssignment[] {
  const { pilgrims, otherHotels } = input;
  if (otherHotels.length === 0) {
    return pilgrims;
  }
  const bedTakers = pilgrims.filter(takesBed);
  const rooms = otherHotels.map(roomRelation);
  const groups: GroupByPilgrim = new Map();
  for (const relation of [...rooms, choiceRelation(bedTakers)]) {
    const byKey = groupPilgrims(bedTakers, (pilgrim) => relation.get(pilgrim.id));
    byKey.forEach((members, key) => joinRoommates([key, members], groups, input));
  }
  const allowed = splitByRules(bedTakers, groups);
  return pilgrims.map((pilgrim) => {
    const followed = takesBed(pilgrim) ? pilgrim : findRoommateOfBedless(pilgrim, bedTakers, rooms);
    return { ...pilgrim, roommate_group: (followed && allowed.get(followed.id)) ?? null };
  });
}
