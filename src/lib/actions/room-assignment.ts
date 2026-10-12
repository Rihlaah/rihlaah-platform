'use server';

import { attributableActorId } from '@/lib/auth/organizer-caller';
import { performAutomaticRoomAssignment } from '@/lib/services/room-assignment/room-assignment-service';

export async function runAutomaticRoomAssignment(
  accommodationId: string,
  tripId: string,
  assignedBy: string,
) {
  const storedAssignedBy = await attributableActorId(assignedBy);
  return performAutomaticRoomAssignment(accommodationId, tripId, storedAssignedBy);
}
