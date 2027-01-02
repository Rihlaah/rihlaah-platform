import type { RoomListCard, RoomListCardOccupant, RoomListSection } from './room-list-cards';

/**
 * Card #867: which rooms of one hotel share a letter and which are unlinked, as
 * the check report describes the cards of the PDF. Pure, no I/O.
 */

/** One stored change: the persons with a bed of one booking in one room. */
export interface LinkTarget {
  bookingId: string;
  bookingPilgrimIds: string[];
}

export interface ListedRoom {
  roomId: string;
  /** "2PK". */
  section: string;
  names: string[];
  /** One per booking; empty on a backend that sends no ids. */
  targets: LinkTarget[];
}

export interface LetterGroup {
  letter: string;
  rooms: ListedRoom[];
}

interface SectionCard {
  section: string;
  card: RoomListCard;
}

/** Guides and app organizers have no booking, so they can never be linked. */
const isPilgrim = (occupant: RoomListCardOccupant) => !occupant.is_guide && !occupant.user_id;
const hasBed = (occupant: RoomListCardOccupant) =>
  isPilgrim(occupant) && occupant.bedless_label === null;

/** The letter after the name in a shared room, else the letter of the card. */
const letterOf = (card: RoomListCard, occupant: RoomListCardOccupant) =>
  card.letter ?? occupant.letter;

function cardsOf(sections: RoomListSection[]): SectionCard[] {
  return sections.flatMap((section) =>
    (section.cards ?? []).map((card) => ({ section: section.label, card })),
  );
}

function bedPersonIds(card: RoomListCard, bookingId: string): string[] {
  return card.occupants
    .filter((occupant) => occupant.booking_id === bookingId && hasBed(occupant))
    .flatMap((occupant) => occupant.booking_pilgrim_id ?? []);
}

/** The bookings of the chosen persons, each with its persons with a bed here. */
function targetsOf(card: RoomListCard, chosen: RoomListCardOccupant[]): LinkTarget[] {
  const bookingIds = new Set(chosen.flatMap((occupant) => occupant.booking_id ?? []));
  return [...bookingIds]
    .map((bookingId) => ({ bookingId, bookingPilgrimIds: bedPersonIds(card, bookingId) }))
    .filter((target) => target.bookingPilgrimIds.length > 0);
}

function listedRoom(entry: SectionCard, chosen: RoomListCardOccupant[]): ListedRoom {
  return {
    roomId: entry.card.room_id,
    section: entry.section,
    names: chosen.map((occupant) => occupant.name),
    targets: targetsOf(entry.card, chosen),
  };
}

function lettersOf(card: RoomListCard): string[] {
  const letters = card.occupants.filter(isPilgrim).map((occupant) => letterOf(card, occupant));
  return [...new Set(letters.flatMap((letter) => letter ?? []))];
}

/** "A" < "Z" < "AA". */
function compareLetters(left: string, right: string): number {
  return left.length - right.length || left.localeCompare(right);
}

export function letterGroups(sections: RoomListSection[]): LetterGroup[] {
  const groups = new Map<string, ListedRoom[]>();
  for (const entry of cardsOf(sections)) {
    for (const letter of lettersOf(entry.card)) {
      const chosen = entry.card.occupants.filter(
        (occupant) => isPilgrim(occupant) && letterOf(entry.card, occupant) === letter,
      );
      groups.set(letter, [...(groups.get(letter) ?? []), listedRoom(entry, chosen)]);
    }
  }
  return [...groups.keys()]
    .sort(compareLetters)
    .map((letter) => ({ letter, rooms: groups.get(letter) ?? [] }));
}

/** The persons of the bookings that are flagged in the room. */
function flaggedOccupants(card: RoomListCard): RoomListCardOccupant[] {
  const flagged = new Set(
    card.occupants
      .filter((occupant) => hasBed(occupant) && occupant.unlinked)
      .map((occupant) => occupant.booking_id),
  );
  return card.occupants.filter(
    (occupant) => isPilgrim(occupant) && flagged.has(occupant.booking_id),
  );
}

export function unlinkedRooms(sections: RoomListSection[]): ListedRoom[] {
  return cardsOf(sections)
    .filter((entry) => entry.card.unlinked)
    .map((entry) => listedRoom(entry, flaggedOccupants(entry.card)));
}
