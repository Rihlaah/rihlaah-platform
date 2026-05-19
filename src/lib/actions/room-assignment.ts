'use server';

import { performAutomaticRoomAssignment } from '@/lib/services/room-assignment/room-assignment-service';

export async function runAutomaticRoomAssignment(
  accommodationId: string,
  tripId: string,
  assignedBy: string,
) {
  return performAutomaticRoomAssignment(accommodationId, tripId, assignedBy);
}
