import type { BookedRoom, RoomChoice } from '@/lib/types/booked-room';

/** Shared by the profile form and the booking page: matching choices to booked rooms. */

export function isChoiceOf(choice: RoomChoice, room: BookedRoom): boolean {
  return choice.roomNumber === room.room_number && choice.roomType === room.room_type;
}

export function findBookedRoom(rooms: BookedRoom[], choice: RoomChoice): BookedRoom | undefined {
  return rooms.find((room) => isChoiceOf(choice, room));
}

export function countInRoom(choices: RoomChoice[], room: BookedRoom): number {
  return choices.filter((choice) => isChoiceOf(choice, room)).length;
}

/** The value of a room in a select, unique per room type and number. */
export function roomValue(room: BookedRoom): string {
  return `${room.room_number}:${room.room_type}`;
}

export function byDisplayNumber(rooms: BookedRoom[]): BookedRoom[] {
  return [...rooms].sort((left, right) => left.display_number - right.display_number);
}
