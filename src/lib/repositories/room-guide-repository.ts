import { supabase } from '@/lib/supabase/client';

import {
  checkTripArchivedViaRoomAvailability,
  RoomAssignmentRefusedError,
} from './room-repository';

import type { GuideRoomResult } from '@/lib/services/room-assignment/manual-guide-room-service';

// ============================================
// Room Guide Assignment Service (card #680)
// ============================================

interface AssignGuideInput {
  room_availability_id: string;
  guide_id: string;
  /** True moves the guide out of another room of the same hotel. */
  move: boolean;
}

type GuideRoomPlacement = Extract<GuideRoomResult, { ok: true }>;

export const roomGuideAssignmentService = {
  /**
   * Places a guide in a room (or moves them) through the server action: the server enforces the
   * archived trip, guide, gender lock and capacity rules. A refusal throws
   * `RoomAssignmentRefusedError` whose message is the Dutch copy.
   */
  async assignGuide(input: AssignGuideInput): Promise<GuideRoomPlacement> {
    const { assignGuideToRoomAction } = await import('@/lib/actions/room-assignment');
    const result = await assignGuideToRoomAction(
      input.room_availability_id,
      input.guide_id,
      input.move,
    );
    if (!result.ok) {
      throw new RoomAssignmentRefusedError(result.code, result.error);
    }
    return result;
  },

  /**
   * Takes a guide out of a room. The table has no pilgrim reason to record, so this is the plain
   * delete of the pilgrim removal path (RLS: organisers of a trip that is not archived).
   */
  async removeGuide(assignmentId: string): Promise<void> {
    const { data: assignment, error: fetchError } = await supabase
      .from('room_guide_assignments')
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

    const { error } = await supabase.from('room_guide_assignments').delete().eq('id', assignmentId);

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }
  },
};
