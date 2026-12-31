import { REFUSAL_DUTCH_TEXT } from '@/lib/services/trip/trip-refusals';

import { genderLockRefusal } from './manual-assignment-rules';
import { normalizeRoomType } from './room-matcher';

import type { Gender, RoomGenderType } from './types';

/**
 * Card #866: what a pilgrim's new situation in one hotel means for another hotel of the trip. Pure
 * logic; whether the chosen room accepts the pilgrim is checked when the move is made.
 */

export interface MirrorRoom {
  id: string;
  roomNumber: string;
  roomType: string;
  genderType: RoomGenderType | null;
  pilgrimIds: string[];
  /** A room with a guide is never an empty room. The guides themselves do not count as roommates. */
  hasGuide: boolean;
}

export interface MirrorPilgrim {
  id: string;
  gender: Gender;
  needsBed: boolean;
}

/** The situation after the move, in the hotel where the organizer made it. */
export type MoveSituation =
  | { kind: 'unplaced' }
  | { kind: 'alone'; roomType: string }
  | { kind: 'with_roommates'; roommateIds: string[] };

export type MirrorPlan =
  | { kind: 'unchanged' }
  | { kind: 'skipped_not_assigned' }
  | { kind: 'move'; roomId: string }
  | { kind: 'take_out'; roomIds: string[] }
  | { kind: 'not_possible'; reason: string };

const UNCHANGED: MirrorPlan = { kind: 'unchanged' };

const notPossible = (reason: string): MirrorPlan => ({ kind: 'not_possible', reason });

function roomsOf(pilgrimId: string, rooms: MirrorRoom[]): MirrorRoom[] {
  return rooms.filter((room) => room.pilgrimIds.includes(pilgrimId));
}

function isAlone(room: MirrorRoom | undefined): boolean {
  return room?.pilgrimIds.length === 1;
}

export function describeSituation(pilgrimId: string, rooms: MirrorRoom[]): MoveSituation {
  const [room] = roomsOf(pilgrimId, rooms);
  if (!room) {
    return { kind: 'unplaced' };
  }
  const roommateIds = room.pilgrimIds.filter((id) => id !== pilgrimId);
  return roommateIds.length > 0
    ? { kind: 'with_roommates', roommateIds }
    : { kind: 'alone', roomType: room.roomType };
}

function planTakeOut(pilgrim: MirrorPilgrim, rooms: MirrorRoom[]): MirrorPlan {
  const roomIds = roomsOf(pilgrim.id, rooms).map((room) => room.id);
  return roomIds.length > 0 ? { kind: 'take_out', roomIds } : UNCHANGED;
}

function planJoinRoommates(
  roommateIds: string[],
  pilgrim: MirrorPilgrim,
  rooms: MirrorRoom[],
): MirrorPlan {
  const [room, ...otherRooms] = rooms.filter(({ pilgrimIds }) =>
    roommateIds.some((id) => pilgrimIds.includes(id)),
  );
  if (!room) {
    return notPossible(REFUSAL_DUTCH_TEXT.roommatesWithoutRoom);
  }
  if (otherRooms.length > 0) {
    return notPossible(REFUSAL_DUTCH_TEXT.roommatesApart);
  }
  return room.pilgrimIds.includes(pilgrim.id) ? UNCHANGED : { kind: 'move', roomId: room.id };
}

function compareByNumber(left: MirrorRoom, right: MirrorRoom): number {
  return left.roomNumber.localeCompare(right.roomNumber, 'nl', { numeric: true });
}

/** An empty room can still be locked for men or women by the last automatic run. */
function acceptsGender({ genderType }: MirrorRoom, { gender, needsBed }: MirrorPilgrim): boolean {
  return !needsBed || genderLockRefusal(genderType, gender) === null;
}

function planEmptyRoom(roomType: string, pilgrim: MirrorPilgrim, rooms: MirrorRoom[]): MirrorPlan {
  if (isAlone(roomsOf(pilgrim.id, rooms)[0])) {
    return UNCHANGED;
  }
  const emptyRooms = rooms
    .filter((room) => room.pilgrimIds.length === 0 && !room.hasGuide)
    .filter((room) => normalizeRoomType(room.roomType) === normalizeRoomType(roomType))
    .sort(compareByNumber);
  // Without a suitable one the first is tried, so the refusal of that room is the reason.
  const room = emptyRooms.find((empty) => acceptsGender(empty, pilgrim)) ?? emptyRooms[0];
  return room
    ? { kind: 'move', roomId: room.id }
    : notPossible(REFUSAL_DUTCH_TEXT.noEmptyRoomOfType);
}

/** A room with only a guide does not make a hotel assigned. */
function isNotAssigned(rooms: MirrorRoom[]): boolean {
  return rooms.every((room) => room.pilgrimIds.length === 0);
}

/**
 * What has to happen in another hotel, given its rooms. A hotel that is not assigned yet is left
 * alone: the automatic run follows the roommates of the assigned hotels later.
 */
export function planMirrorMove(
  situation: MoveSituation,
  pilgrim: MirrorPilgrim,
  rooms: MirrorRoom[],
): MirrorPlan {
  if (isNotAssigned(rooms)) {
    return { kind: 'skipped_not_assigned' };
  }
  switch (situation.kind) {
    case 'unplaced':
      return planTakeOut(pilgrim, rooms);
    case 'alone':
      return planEmptyRoom(situation.roomType, pilgrim, rooms);
    case 'with_roommates':
      return planJoinRoommates(situation.roommateIds, pilgrim, rooms);
  }
}
