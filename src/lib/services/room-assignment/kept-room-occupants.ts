import { deriveFrozenRoomGenderType } from './frozen-guide-rooms';
import { attachBabiesToBookingRooms } from './room-matcher';

import type { FrozenRoomOccupant } from './frozen-guide-rooms';
import type {
  AllocationOutcome,
  AssignmentResult,
  PilgrimForAssignment,
  RoomDefinition,
} from './types';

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

interface BabyPlacement {
  kept: AssignmentResult[];
  pilgrims: PilgrimForAssignment[];
}

/**
 * Card #866: a person without a bed who already sleeps beside somebody in another hotel of the trip
 * stays with them. Returns who has no such roommate here; those follow the main booker.
 */
export function attachBabiesBesideRoommates(
  babies: PilgrimForAssignment[],
  allocation: AllocationOutcome,
  { kept, pilgrims }: BabyPlacement,
): PilgrimForAssignment[] {
  const groups = new Map(pilgrims.map((pilgrim) => [pilgrim.id, pilgrim.roommate_group]));
  const placed = [...kept, ...allocation.assignments];
  return babies.filter((baby) => {
    const roommate = placed.find(
      (entry) => baby.roommate_group && groups.get(entry.pilgrim_id) === baby.roommate_group,
    );
    if (roommate) {
      const { room_availability_id } = roommate;
      allocation.assignments.push({ pilgrim_id: baby.id, room_availability_id });
    }
    return !roommate;
  });
}

/**
 * A person without a bed follows the main booker, also when the main booker is kept in this hotel:
 * the kept rooms count as rooms of their booking, ahead of the rooms of this run.
 */
export function attachBabiesBesideKept(
  babies: PilgrimForAssignment[],
  allocation: AllocationOutcome,
  { kept, pilgrims }: BabyPlacement,
): void {
  const seated = { ...allocation, assignments: [...kept, ...allocation.assignments] };
  const before = seated.assignments.length;
  attachBabiesToBookingRooms(babies, seated, pilgrims);
  allocation.assignments.push(...seated.assignments.slice(before));
}
