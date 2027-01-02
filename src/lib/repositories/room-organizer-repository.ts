import { supabase } from '@/lib/supabase/client';

import {
  checkTripArchivedViaRoomAvailability,
  RoomAssignmentRefusedError,
} from './room-repository';

// ============================================
// Room Organizer Assignment Service (card #869)
// ============================================

const TABLE = 'room_organizer_assignments';

interface AssignOrganizerInput {
  room_availability_id: string;
  user_id: string;
  /** True moves the person out of another room of the same hotel. */
  move: boolean;
}

export const roomOrganizerAssignmentService = {
  /** Places or moves through the server action; a refusal throws `RoomAssignmentRefusedError`. */
  async assignOrganizer(input: AssignOrganizerInput): Promise<void> {
    const { assignOrganizerToRoomAction } = await import('@/lib/actions/room-assignment');
    const result = await assignOrganizerToRoomAction(
      input.room_availability_id,
      input.user_id,
      input.move,
    );
    if (!result.ok) {
      throw new RoomAssignmentRefusedError(result.code, result.error);
    }
  },

  /** Takes the person out of a room (RLS: organisers of a trip that is not archived). */
  async removeOrganizer(assignmentId: string): Promise<void> {
    const { data: assignment, error: fetchError } = await supabase
      .from(TABLE)
      .select('room_availability_id')
      .eq('id', assignmentId)
      .maybeSingle();

    if (fetchError) {
      throw new Error(`Database error: ${fetchError.message}`);
    }

    // Idempotent: a concurrent or retried delete may have removed the row already.
    if (!assignment) {
      return;
    }

    await checkTripArchivedViaRoomAvailability(assignment.room_availability_id);

    const { error } = await supabase.from(TABLE).delete().eq('id', assignmentId);

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }
  },
};
