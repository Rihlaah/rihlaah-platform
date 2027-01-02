import type { GuideSeat } from './room-edits';
import type { Columns } from './use-stay-moves';

/** The room of an "Organisator (app)" in this stay (card #869). */
export type OrganizerSeat = GuideSeat & { roomNumber: string };

/** The person's room in the asked hotel, else in the other hotel of the stay. */
export function organizerSeat(
  columns: Columns,
  userId: string,
  preferredHotelId: string,
): OrganizerSeat | null {
  const seats = Object.entries(columns).flatMap(([hotelId, column]) =>
    column.rooms.flatMap((room) =>
      (room.organizer_assignments ?? [])
        .filter((entry) => entry.user_id === userId)
        .map((entry) => ({
          hotelId,
          roomId: room.id,
          roomNumber: room.room_number,
          assignmentId: entry.id,
        })),
    ),
  );
  return seats.find((seat) => seat.hotelId === preferredHotelId) ?? seats[0] ?? null;
}
