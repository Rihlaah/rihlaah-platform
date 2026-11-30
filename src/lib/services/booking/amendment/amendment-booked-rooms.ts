import { findPersonType } from './amendment-person-types';

import type {
  AmendmentBooking,
  BookingPersonRow,
  PersonRoom,
  RoomSelectionLine,
} from './amendment-types';

interface LineCapacity {
  line: RoomSelectionLine;
  free: number;
}

const DEFAULT_ROOM_PLACES = 1;

function normalize(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase();
}

function bookedPlacesOf(row: BookingPersonRow, booking: AmendmentBooking): number {
  const personType = findPersonType(booking.personTypes, row.person_type_label || '');
  return personType?.room_places ?? DEFAULT_ROOM_PLACES;
}

function bookedRoomOf(line: RoomSelectionLine): PersonRoom {
  return {
    roomTypeCountId: line.room_type_count_id,
    roomTypeLabel: line.room_type_label || line.room_type,
    roomType: line.room_type || line.room_type_label,
    unitPrice: Number(line.unit_price_per_person) || 0,
    source: 'booking',
  };
}

function matchesLabel(line: RoomSelectionLine, label: string | null): boolean {
  const wanted = normalize(label);
  return (
    wanted !== '' &&
    (normalize(line.room_type_label) === wanted || normalize(line.room_type) === wanted)
  );
}

function claim(capacities: LineCapacity[], places: number, label: string | null | undefined) {
  const target = capacities.find(
    (item) => item.free >= places && (label === undefined || matchesLabel(item.line, label)),
  );
  if (!target) {
    return null;
  }
  target.free -= places;
  return bookedRoomOf(target.line);
}

/**
 * The room place every existing person holds today, at its booking-time price.
 * `booking_pilgrims.preferred_roomtype` holds the room_selection label. First
 * every person claims a place on a line with that label (lines in order), then
 * persons without a match take the first line that still has room (legacy rows).
 */
export function allocateBookedRooms(booking: AmendmentBooking): Map<string, PersonRoom | null> {
  const capacities = booking.roomSelection.map((line) => ({ line, free: Number(line.quantity) }));
  const rooms = new Map<string, PersonRoom | null>();
  const roomed = booking.persons.filter((row) => bookedPlacesOf(row, booking) > 0);
  for (const row of roomed) {
    rooms.set(row.id, claim(capacities, bookedPlacesOf(row, booking), row.preferred_roomtype));
  }
  for (const row of roomed.filter((person) => rooms.get(person.id) === null)) {
    rooms.set(row.id, claim(capacities, bookedPlacesOf(row, booking), undefined));
  }
  return rooms;
}
