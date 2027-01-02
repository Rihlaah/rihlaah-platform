import { bookingsDecideRooms } from '@/lib/utils/room-count-mode';

import type { RoomCountMode } from '@/lib/utils/room-count-mode';

/**
 * Card #853: whether a room type without rooms stays stored. Its row also holds the price and the
 * places. When the bookings decide the rooms, a type has no rooms until somebody books it. A type
 * stored with 0 rooms is such a type, also after the trip changed to fixed numbers.
 */
export function keepsEmptyRoomType(
  mode: RoomCountMode | null | undefined,
  stored: { count: number } | undefined,
): boolean {
  return bookingsDecideRooms(mode) || stored?.count === 0;
}
