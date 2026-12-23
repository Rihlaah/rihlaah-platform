import { deriveFrozenRoomGenderType } from './frozen-guide-rooms';

import type { FrozenRoomOccupant } from './frozen-guide-rooms';
import type { PilgrimForAssignment, RoomDefinition } from './types';

/**
 * Card #803: a pilgrim who was deliberately placed in another hotel than booked stays where they
 * are during a new run. Unlike a guide room (card #680) their room stays open: they are handed to
 * the matcher as occupants, so their bed is taken and the gender and "samenreizen" rules hold for
 * whoever joins them.
 */
export function seatKeptPilgrims(
  rooms: RoomDefinition[],
  occupants: FrozenRoomOccupant[],
  keptPilgrims: PilgrimForAssignment[],
): void {
  const keptById = new Map(keptPilgrims.map((pilgrim) => [pilgrim.id, pilgrim]));
  for (const room of rooms) {
    const seated = occupants
      .filter((occupant) => occupant.room_availability_id === room.id)
      .map((occupant) => keptById.get(occupant.pilgrim_id))
      .filter((pilgrim): pilgrim is PilgrimForAssignment => Boolean(pilgrim?.room_type_booked));
    room.occupants.push(...seated);
    room.gender_type = deriveFrozenRoomGenderType(
      [],
      room.occupants.map((occupant) => occupant.gender),
    );
  }
}
