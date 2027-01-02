/**
 * Card #853: who decides how many rooms a trip has. `from_bookings`: the automatic assignment adds
 * the rooms the bookings need. `fixed`: the organizer enters the numbers.
 */
export type RoomCountMode = 'from_bookings' | 'fixed';

const ROOM_COUNT_MODES: readonly unknown[] = ['from_bookings', 'fixed'] satisfies RoomCountMode[];

export function isRoomCountMode(value: unknown): value is RoomCountMode {
  return ROOM_COUNT_MODES.includes(value);
}

/** False for null and for a trip read before the column existed: those work as `fixed`. */
export function bookingsDecideRooms(mode: RoomCountMode | null | undefined): boolean {
  return mode === 'from_bookings';
}
