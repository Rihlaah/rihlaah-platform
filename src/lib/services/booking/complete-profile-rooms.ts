import { byDisplayNumber, countInRoom, findBookedRoom, isChoiceOf } from './booked-rooms';

import type { BookedRoom, RoomChoice } from '@/lib/types/booked-room';

/**
 * Card #865: the room question of the profile form. Every person with a bed
 * chooses one of the booked rooms; a room is hidden from others once its places
 * are taken. Pure, no I/O.
 */

export interface PersonRoomChoice extends RoomChoice {
  personId: string;
}

export interface RoomOffer {
  rooms: BookedRoom[];
  /** Places of each room type that are left for the persons of the link. */
  typePlaces: Record<string, number>;
  /** Choices of persons with a bed outside a partial link; each takes its place. */
  takenElsewhere: RoomChoice[];
}

export const NO_ROOM_OFFER: RoomOffer = { rooms: [], typePlaces: {}, takenElsewhere: [] };

interface BookedRoomLine {
  room_type?: string;
  room_type_label?: string;
  quantity?: number;
}

/** Booked places per room type: `room_selection` holds a line per type and price. */
export function bookedPlacesByType(lines: BookedRoomLine[] | null): Record<string, number> {
  const places: Record<string, number> = {};
  for (const line of lines ?? []) {
    const roomType = line.room_type_label || line.room_type || 'Kamer';
    places[roomType] = (places[roomType] ?? 0) + (line.quantity || 1);
  }
  return places;
}

interface RoomOfferInput {
  rooms: BookedRoom[];
  /** The whole booking's selection, before the places of others are taken off. */
  roomSelection: BookedRoomLine[] | null;
  /** Persons with a bed outside the link. */
  outsiders: RoomChoice[];
}

export function buildRoomOffer({ rooms, roomSelection, outsiders }: RoomOfferInput): RoomOffer {
  const typePlaces = bookedPlacesByType(roomSelection);
  for (const { roomType } of outsiders) {
    if (roomType in typePlaces) {
      typePlaces[roomType] -= 1;
    }
  }
  return {
    rooms: byDisplayNumber(rooms),
    typePlaces,
    takenElsewhere: outsiders.filter((choice) => choice.roomNumber !== null),
  };
}

// Persons of the link without a chosen room take no place yet.
function hasFreePlace(offer: RoomOffer, others: RoomChoice[], room: BookedRoom): boolean {
  const inRoom = countInRoom([...others, ...offer.takenElsewhere], room);
  const ofType = others.filter(
    (choice) => choice.roomNumber !== null && choice.roomType === room.room_type,
  ).length;
  return inRoom < room.places && ofType < (offer.typePlaces[room.room_type] ?? 0);
}

/** The rooms with a free place, plus the room the person is in. */
export function roomsForPerson(
  offer: RoomOffer,
  choices: PersonRoomChoice[],
  personId: string,
): BookedRoom[] {
  const own = choices.find((choice) => choice.personId === personId);
  const others = choices.filter((choice) => choice.personId !== personId);
  return offer.rooms.filter(
    (room) => (own && isChoiceOf(own, room)) || hasFreePlace(offer, others, room),
  );
}

/** Persons whose chosen room is gone or full by now; earlier persons keep their place. */
export function personsWithUnfitRoom(offer: RoomOffer, choices: PersonRoomChoice[]): string[] {
  const kept: PersonRoomChoice[] = [];
  const unfit: string[] = [];
  for (const choice of choices.filter(({ roomNumber }) => roomNumber !== null)) {
    const room = findBookedRoom(offer.rooms, choice);
    if (room && hasFreePlace(offer, kept, room)) {
      kept.push(choice);
    } else {
      unfit.push(choice.personId);
    }
  }
  return unfit;
}

export function personsWithoutRoom(offer: RoomOffer, choices: PersonRoomChoice[]): string[] {
  if (offer.rooms.length === 0) {
    return [];
  }
  return choices
    .filter((choice) => !findBookedRoom(offer.rooms, choice))
    .map((choice) => choice.personId);
}

/** What a submit or draft sends for a person with a bed. A number without a room is dropped. */
export function roomFields(offer: RoomOffer, choice: RoomChoice) {
  return {
    preferred_roomtype: choice.roomType || null,
    preferred_room_number: findBookedRoom(offer.rooms, choice) ? choice.roomNumber : null,
  };
}
