import { describe, expect, it, vi } from 'vitest';

/** Card #865: the chosen run mode reaches the server action. */

const runAction = vi.hoisted(() => vi.fn());

vi.mock('@/lib/supabase/client', () => ({ supabase: {} }));
vi.mock('@/lib/actions/room-assignment', () => ({ runAutomaticRoomAssignment: runAction }));

const { roomAssignmentService } = await import('@/lib/repositories/room-repository');

describe('performAutomaticAssignment', () => {
  it('hands the mode to the action', async () => {
    await roomAssignmentService.performAutomaticAssignment('hotel', 'trip', 'unplaced_only');

    expect(runAction).toHaveBeenCalledWith('hotel', 'trip', 'unplaced_only');
  });
});
