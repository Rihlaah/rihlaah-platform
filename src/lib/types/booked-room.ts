/**
 * Card #865: one room a booking pays for, as `booking_room_inventory` answers
 * it. `room_number` counts per room type within the booking, `display_number`
 * over the whole booking. Never a hotel room (`room_availability`).
 */
export interface BookedRoom {
  room_type: string;
  room_number: number;
  places: number;
  display_number: number;
}

/** A person's room choice: room type and booked room number. No number means no choice. */
export interface RoomChoice {
  roomType: string;
  roomNumber: number | null;
}
