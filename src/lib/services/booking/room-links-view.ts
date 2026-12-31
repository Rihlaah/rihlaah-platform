import { personsInRoom, personsWithoutChoice } from './room-choices-view';

import type { RoomChoicePerson } from './room-choices-view';
import type { BookedRoom } from '@/lib/types/booked-room';

/**
 * Card #867: which booked rooms of a booking get a letter on the room list. A
 * room is unlinked when at least one person with a bed in it is flagged. Pure,
 * no I/O.
 */

export interface RoomLinkState {
  room: BookedRoom;
  /** The persons with a bed in the room: the flag is set on all of them. */
  personIds: string[];
  persons: RoomChoicePerson[];
  unlinked: boolean;
}

export interface UnchosenLinkState {
  person: RoomChoicePerson;
  unlinked: boolean;
}

export function unlinkedPersonIds(
  pilgrims: ReadonlyArray<{ id: string; room_unlinked?: boolean | null }>,
): Set<string> {
  return new Set(pilgrims.filter((pilgrim) => pilgrim.room_unlinked).map((pilgrim) => pilgrim.id));
}

export function roomsWithLinkState(
  rooms: BookedRoom[],
  persons: RoomChoicePerson[],
  unlinkedIds: ReadonlySet<string>,
): RoomLinkState[] {
  return rooms.map((room) => {
    const inRoom = personsInRoom(persons, room);
    const personIds = inRoom.map((person) => person.id);
    const unlinked = personIds.some((id) => unlinkedIds.has(id));
    return { room, personIds, persons: inRoom, unlinked };
  });
}

export function unchosenWithLinkState(
  persons: RoomChoicePerson[],
  unlinkedIds: ReadonlySet<string>,
): UnchosenLinkState[] {
  return personsWithoutChoice(persons).map((person) => ({
    person,
    unlinked: unlinkedIds.has(person.id),
  }));
}

/** One booked room without a linked booking has nothing to stay close to. */
export function showsRoomsPart(roomCount: number, linkedBookingCount: number): boolean {
  return roomCount > 1 || (roomCount === 1 && linkedBookingCount > 0);
}
