import { resolvePersonTypes } from '@/lib/types/person-type';

import { countInRoom, findBookedRoom } from './booked-rooms';
import { withoutPlaceholderName } from './completion-person-values';
import { roomPlacesFor } from './pricing/person-type-lookup';

import type { BookedRoom, RoomChoice } from '@/lib/types/booked-room';
import type { PersonTypeConfig, PersonTypeConfigInput } from '@/lib/types/person-type';

/** Card #865: who shares which booked room, as the booking page shows it. Pure, no I/O. */

export interface RoomChoicePilgrim {
  id: string;
  first_name: string | null;
  last_name: string | null;
  type: string;
  person_type_label: string | null;
  preferred_roomtype: string | null;
  preferred_room_number?: number | null;
  /** From organizer-booking-detail; 0 = no bed. */
  room_places?: number | null;
}

export interface RoomChoicePerson {
  /** The booking_pilgrims id. */
  id: string;
  /** Empty while no name is filled in. */
  name: string;
  isMain: boolean;
  hasBed: boolean;
  /** Without a booked room type no room can be chosen. */
  roomType: string | null;
  /** The saved choice, only while that room is booked. */
  savedNumber: number | null;
}

/** Choices changed on the screen and not saved yet, per person. */
export type RoomDraft = Record<string, number | null>;

export interface RoomChoiceChange {
  booking_pilgrim_id: string;
  room_number: number | null;
}

export interface RoomBoard {
  rooms: BookedRoom[];
  persons: RoomChoicePerson[];
  draft: RoomDraft;
}

function nameOf(pilgrim: RoomChoicePilgrim): string {
  return [pilgrim.first_name, pilgrim.last_name]
    .map(withoutPlaceholderName)
    .filter(Boolean)
    .join(' ');
}

function savedNumberOf(pilgrim: RoomChoicePilgrim, rooms: BookedRoom[]): number | null {
  const choice = {
    roomType: pilgrim.preferred_roomtype ?? '',
    roomNumber: pilgrim.preferred_room_number ?? null,
  };
  return findBookedRoom(rooms, choice) ? choice.roomNumber : null;
}

function toPerson(
  pilgrim: RoomChoicePilgrim,
  types: PersonTypeConfig[],
  rooms: BookedRoom[],
): RoomChoicePerson {
  const places = pilgrim.room_places ?? roomPlacesFor(types, pilgrim.person_type_label ?? '');
  return {
    id: pilgrim.id,
    name: nameOf(pilgrim),
    isMain: pilgrim.type === 'main',
    hasBed: places > 0,
    roomType: pilgrim.preferred_roomtype || null,
    savedNumber: places > 0 ? savedNumberOf(pilgrim, rooms) : null,
  };
}

export function roomChoicePersons(
  pilgrims: RoomChoicePilgrim[],
  personTypes: PersonTypeConfigInput[] | null | undefined,
  rooms: BookedRoom[],
): RoomChoicePerson[] {
  const types = resolvePersonTypes(personTypes ?? null, null);
  return pilgrims.map((pilgrim) => toPerson(pilgrim, types, rooms));
}

export function chosenNumber(person: RoomChoicePerson, draft: RoomDraft): number | null {
  return person.id in draft ? draft[person.id] : person.savedNumber;
}

function choiceOf(person: RoomChoicePerson, roomNumber: number | null): RoomChoice {
  return { roomType: person.roomType ?? '', roomNumber };
}

export function personsInRoom(persons: RoomChoicePerson[], room: BookedRoom): RoomChoicePerson[] {
  return persons.filter(
    (person) =>
      person.hasBed &&
      person.roomType === room.room_type &&
      person.savedNumber === room.room_number,
  );
}

export function personsWithoutChoice(persons: RoomChoicePerson[]): RoomChoicePerson[] {
  return persons.filter((person) => person.hasBed && person.savedNumber === null);
}

/** Rooms of the person's room type with a free place, plus the one they are in. */
export function roomOptionsFor(board: RoomBoard, person: RoomChoicePerson): BookedRoom[] {
  const others = board.persons
    .filter((other) => other.hasBed && other.id !== person.id)
    .map((other) => choiceOf(other, chosenNumber(other, board.draft)));
  const own = chosenNumber(person, board.draft);
  return board.rooms.filter(
    (room) =>
      room.room_type === person.roomType &&
      (room.room_number === own || countInRoom(others, room) < room.places),
  );
}

/** Only what differs from the saved choice: the save sends nothing else. */
export function changedRoomChoices(
  persons: RoomChoicePerson[],
  draft: RoomDraft,
): RoomChoiceChange[] {
  return persons
    .filter((person) => person.hasBed && chosenNumber(person, draft) !== person.savedNumber)
    .map((person) => ({ booking_pilgrim_id: person.id, room_number: chosenNumber(person, draft) }));
}
