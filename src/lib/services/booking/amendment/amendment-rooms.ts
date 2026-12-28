import { personKeyOf, type PricingContext } from './amendment-context';
import { toCents } from './amendment-money';

import type { AmendmentRoomChange } from './amendment-request.schema';
import type {
  AmendmentIssue,
  AmendmentPerson,
  PersonRoom,
  RoomSelectionLine,
  RoomTypeOffer,
  RoomTypeSuggestion,
} from './amendment-types';

export interface RoomsResult {
  persons: AmendmentPerson[];
  suggestions: RoomTypeSuggestion[];
  errors: AmendmentIssue[];
}

type RoomOutcome =
  | { kind: 'room'; room: PersonRoom | null }
  | { kind: 'required' }
  | { kind: 'not_in_trip' }
  | { kind: 'no_places' };

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

function currentRoomOf(offer: RoomTypeOffer): PersonRoom {
  return {
    roomTypeCountId: offer.id,
    roomTypeLabel: offer.room_type,
    roomType: offer.room_type,
    unitPrice: Number(offer.price_per_person) || 0,
    source: 'current',
  };
}

/** Card #645 §2: the new trip's room type with the same `room_type` name. */
export function suggestRoomType(
  oldRoom: PersonRoom | null,
  roomTypes: RoomTypeOffer[],
): string | null {
  if (!oldRoom) {
    return null;
  }
  const names = [oldRoom.roomType, oldRoom.roomTypeLabel].map(normalize);
  return roomTypes.find((offer) => names.includes(normalize(offer.room_type)))?.id ?? null;
}

function roomFromId(id: string | null, context: PricingContext): RoomOutcome {
  if (!id) {
    return { kind: 'required' };
  }
  const offer = context.offer.roomTypes.find((roomType) => roomType.id === id);
  return offer ? { kind: 'room', room: currentRoomOf(offer) } : { kind: 'not_in_trip' };
}

function sameTripRoom(person: AmendmentPerson, changeId: string | null, context: PricingContext) {
  if (!changeId || changeId === person.oldRoom?.roomTypeCountId) {
    return person.oldRoom
      ? ({ kind: 'room', room: person.oldRoom } as const)
      : roomFromId(null, context);
  }
  return roomFromId(changeId, context);
}

function resolveRoom(
  person: AmendmentPerson,
  change: AmendmentRoomChange | undefined,
  context: PricingContext,
): RoomOutcome {
  if (person.roomPlaces <= 0) {
    return change ? { kind: 'no_places' } : { kind: 'room', room: null };
  }
  const changeId = change?.room_type_count_id ?? null;
  if (context.tripChanged) {
    return roomFromId(
      changeId ?? suggestRoomType(person.oldRoom, context.offer.roomTypes),
      context,
    );
  }
  return sameTripRoom(person, changeId, context);
}

function issuesFor(outcomes: Array<{ person: AmendmentPerson; outcome: RoomOutcome }>) {
  const namesOf = (kind: RoomOutcome['kind']) =>
    outcomes.filter((item) => item.outcome.kind === kind).map((item) => item.person.name);
  const errors: AmendmentIssue[] = [];
  const required = namesOf('required');
  if (required.length > 0) {
    errors.push({ code: 'ROOM_TYPE_REQUIRED', persons: required });
  }
  if (namesOf('not_in_trip').length > 0) {
    errors.push({ code: 'ROOM_TYPE_NOT_IN_TRIP', persons: namesOf('not_in_trip') });
  }
  if (namesOf('no_places').length > 0) {
    errors.push({ code: 'ROOM_PLACES_MISMATCH', persons: namesOf('no_places') });
  }
  return errors;
}

function suggestionsFor(persons: AmendmentPerson[], context: PricingContext) {
  if (!context.tripChanged) {
    return [];
  }
  return persons
    .filter((person) => person.bookingPilgrimId && person.roomPlaces > 0)
    .map((person) => ({
      booking_pilgrim_id: person.bookingPilgrimId as string,
      room_type_count_id: suggestRoomType(person.oldRoom, context.offer.roomTypes),
    }));
}

/** Step 2b/3: the room every person holds after the change, with its price. */
export function assignRooms(persons: AmendmentPerson[], context: PricingContext): RoomsResult {
  const changes = new Map(
    context.request.room_changes.map((change) => [personKeyOf(change), change] as const),
  );
  const outcomes = persons.map((person) => ({
    person,
    outcome: resolveRoom(person, changes.get(person.key), context),
  }));
  return {
    persons: outcomes.map(({ person, outcome }) => ({
      ...person,
      room: outcome.kind === 'room' ? outcome.room : null,
    })),
    suggestions: suggestionsFor(persons, context),
    errors: issuesFor(outcomes),
  };
}

function lineKey(roomTypeCountId: string, unitPrice: number): string {
  return `${roomTypeCountId}|${toCents(unitPrice)}`;
}

function emptyLineFor(room: PersonRoom): RoomSelectionLine {
  return {
    room_type_count_id: room.roomTypeCountId,
    room_type: room.roomType,
    room_type_label: room.roomTypeLabel,
    quantity: 0,
    occupancy: 0,
    unit_price_per_person: room.unitPrice,
  };
}

/**
 * Step 5: room_selection after the change — one line per (room type, unit
 * price), quantity = booked places. Lines of the booking keep their order and
 * fields; a new place at the same id and price joins that line.
 */
export function buildRoomSelection(
  persons: AmendmentPerson[],
  original: RoomSelectionLine[],
): RoomSelectionLine[] {
  const lines = new Map<string, RoomSelectionLine>();
  for (const line of original) {
    const key = lineKey(line.room_type_count_id, Number(line.unit_price_per_person) || 0);
    if (!lines.has(key)) {
      lines.set(key, { ...line, quantity: 0, occupancy: 0 });
    }
  }
  for (const person of persons.filter((item) => item.room)) {
    const room = person.room as PersonRoom;
    const key = lineKey(room.roomTypeCountId, room.unitPrice);
    const line = lines.get(key) ?? emptyLineFor(room);
    lines.set(key, { ...line, quantity: line.quantity + person.roomPlaces });
  }
  return [...lines.values()]
    .filter((line) => line.quantity > 0)
    .map((line) => ({ ...line, occupancy: line.quantity }));
}
