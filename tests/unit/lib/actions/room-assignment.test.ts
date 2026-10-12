import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as RoomAssignmentServiceModule from '@/lib/services/room-assignment/room-assignment-service';
import type * as TripAuthGuardModule from '@/lib/services/trip/trip-auth-guard';
import type { AuthenticatedUser } from '@/lib/services/trip/trip-auth-guard';

const ACCOMMODATION_ID = 'acc-a';
const TRIP_ID = 'trip-a';
const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;

const ORGANIZER: AuthenticatedUser = {
  authUserId: 'auth-1',
  dbUserId: 'user-1',
  role: ['organizer'],
  organizationId: 'org-a',
  actorId: 'user-1',
};

const ACTING_ADMIN: AuthenticatedUser = { ...ORGANIZER, dbUserId: 'admin-1', actorId: null };

const SUCCESS_OUTCOME = {
  success: true,
  assignedPilgrims: 2,
  unassignedPilgrims: [],
  unassignedPilgrimsWithReasons: [],
  rooms: ['room-1'],
  errors: [],
};

const assertAccommodationOwnership = vi.fn();
const performAutomaticRoomAssignment = vi.fn();

vi.mock('@/lib/services/trip/trip-auth-guard', async (importOriginal) => ({
  ...(await importOriginal<typeof TripAuthGuardModule>()),
  assertAccommodationOwnership: (...args: unknown[]) => assertAccommodationOwnership(...args),
}));

vi.mock('@/lib/services/room-assignment/room-assignment-service', async (importOriginal) => ({
  ...(await importOriginal<typeof RoomAssignmentServiceModule>()),
  performAutomaticRoomAssignment: (...args: unknown[]) => performAutomaticRoomAssignment(...args),
}));

const { OrgAccessError } = await import('@/lib/services/trip/trip-auth-guard');
const { runAutomaticRoomAssignment } = await import('@/lib/actions/room-assignment');

beforeEach(() => {
  assertAccommodationOwnership.mockReset();
  performAutomaticRoomAssignment.mockReset();
  performAutomaticRoomAssignment.mockResolvedValue(SUCCESS_OUTCOME);
});

describe('runAutomaticRoomAssignment', () => {
  it('checks the caller against the accommodation and its trip before writing', async () => {
    assertAccommodationOwnership.mockResolvedValue(ORGANIZER);

    await runAutomaticRoomAssignment(ACCOMMODATION_ID, TRIP_ID);

    expect(assertAccommodationOwnership).toHaveBeenCalledWith(ACCOMMODATION_ID, TRIP_ID);
    expect(assertAccommodationOwnership.mock.invocationCallOrder[0]).toBeLessThan(
      performAutomaticRoomAssignment.mock.invocationCallOrder[0],
    );
  });

  it('runs the assignment as the resolved organizer and stores them as assigned_by', async () => {
    assertAccommodationOwnership.mockResolvedValue(ORGANIZER);

    const outcome = await runAutomaticRoomAssignment(ACCOMMODATION_ID, TRIP_ID);

    expect(performAutomaticRoomAssignment).toHaveBeenCalledWith(
      ACCOMMODATION_ID,
      TRIP_ID,
      'user-1',
    );
    expect(outcome).toBe(SUCCESS_OUTCOME);
  });

  it('stores no assigned_by for an admin acting through an org grant', async () => {
    assertAccommodationOwnership.mockResolvedValue(ACTING_ADMIN);

    await runAutomaticRoomAssignment(ACCOMMODATION_ID, TRIP_ID);

    expect(performAutomaticRoomAssignment).toHaveBeenCalledWith(ACCOMMODATION_ID, TRIP_ID, null);
  });

  it.each([
    ['Unauthorized', HTTP_UNAUTHORIZED],
    ['Forbidden', HTTP_FORBIDDEN],
  ])(
    'returns a denied outcome without writing when the guard answers %s',
    async (reason, status) => {
      assertAccommodationOwnership.mockRejectedValue(new OrgAccessError(reason, status));

      const outcome = await runAutomaticRoomAssignment(ACCOMMODATION_ID, TRIP_ID);

      expect(performAutomaticRoomAssignment).not.toHaveBeenCalled();
      expect(outcome).toMatchObject({ success: false, message: reason, assignedPilgrims: 0 });
      expect(outcome.errors).toHaveLength(1);
    },
  );

  it('rethrows unexpected guard failures instead of masking them as denied', async () => {
    assertAccommodationOwnership.mockRejectedValue(new Error('db down'));

    await expect(runAutomaticRoomAssignment(ACCOMMODATION_ID, TRIP_ID)).rejects.toThrow('db down');
    expect(performAutomaticRoomAssignment).not.toHaveBeenCalled();
  });
});
