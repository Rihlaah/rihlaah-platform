import { beforeEach, describe, expect, it, vi } from 'vitest';

import { MAKKAH, MEDINA, type PilgrimFixture, resetWorld, roomsIn, world } from './trip-run-world';

import type { RoomAssignmentRunMode } from '@/lib/services/room-assignment/types';

/**
 * Card #867: linked bookings and unlinked rooms are only about the room list. The automatic
 * assignment places everybody in the same room with and without them.
 */

vi.mock('@/lib/supabase/admin', async () => {
  const { supabaseFake } = await import('./trip-run-world');
  return { getSupabaseAdmin: () => supabaseFake };
});
vi.mock('@/lib/monitoring/alert', async () => ({
  sendAlert: (await import('./trip-run-world')).sendAlert,
}));

const { performTripRoomAssignment } =
  await import('@/lib/services/room-assignment/trip-run-service');

/** Singles and a couple whose bookings do not share a room, plus travelers who may. */
const PILGRIMS: PilgrimFixture[] = [
  { id: 'adam', booking: 'B1' },
  { id: 'bilal', booking: 'B2', together: false },
  { id: 'chafik', booking: 'B3' },
  { id: 'driss', booking: 'B4', together: false },
  { id: 'emir', booking: 'B5', chosenRoom: 1, isMainBooker: true },
  { id: 'farida', booking: 'B5', chosenRoom: 1, gender: 'female' },
  { id: 'hamza', booking: 'B6' },
];

/** Links that would pull other people together than the run does, and a flagged person. */
const LINKS = { B1: 'far-apart', B6: 'far-apart', B2: 'singles', B4: 'singles' };
const UNLINKED = new Set(['adam', 'farida']);

async function roomsAfterRun(mode: RoomAssignmentRunMode, linked: boolean) {
  const pilgrims = PILGRIMS.map((pilgrim) => ({
    ...pilgrim,
    unlinked: linked && UNLINKED.has(pilgrim.id),
  }));
  // Room enough for everybody who does not share with another booking.
  resetWorld(pilgrims, { medina: PILGRIMS.length, mekka: PILGRIMS.length });
  world.links = linked ? LINKS : {};
  const outcome = await performTripRoomAssignment({ tripId: 'trip-1', assignedBy: null, mode });
  expect(outcome.success).toBe(true);
  return { medina: roomsIn(MEDINA), mekka: roomsIn(MAKKAH) };
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('the automatic assignment with linked bookings and unlinked rooms', () => {
  it.each(['rebuild', 'unplaced_only'] as const)(
    'gives everybody the same room as without them (%s)',
    async (mode) => {
      const without = await roomsAfterRun(mode, false);

      const withLinks = await roomsAfterRun(mode, true);

      expect(Object.keys(without.medina)).toHaveLength(PILGRIMS.length);
      expect(withLinks).toEqual(without);
      expect(world.log).not.toContain('read:booking_room_links');
    },
  );
});
