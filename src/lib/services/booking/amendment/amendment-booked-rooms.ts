import {
  claimRoomPlaces,
  roomLineCapacities,
  type RoomLineCapacity,
} from '@/lib/services/booking/room-place-allocation';

import { findPersonType } from './amendment-person-types';

import type {
  AmendmentBooking,
  BookingPersonRow,
  PersonRoom,
  RoomSelectionLine,
} from './amendment-types';

const DEFAULT_ROOM_PLACES = 1;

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

function claim(
  capacities: RoomLineCapacity<RoomSelectionLine>[],
  places: number,
  label: string | null | undefined,
): PersonRoom | null {
  const line = claimRoomPlaces(capacities, places, label);
  return line ? bookedRoomOf(line) : null;
}

/**
 * The room place every existing person holds today, at its booking-time price.
 * `booking_pilgrims.preferred_roomtype` holds the room_selection label. First
 * every person claims a place on a line with that label (lines in order), then
 * persons without a match take the first line that still has room (legacy rows).
 */
export function allocateBookedRooms(booking: AmendmentBooking): Map<string, PersonRoom | null> {
  const capacities = roomLineCapacities(booking.roomSelection);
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
