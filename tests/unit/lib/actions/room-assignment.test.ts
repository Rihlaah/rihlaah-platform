import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as ManualRoomAssignmentServiceModule from '@/lib/services/room-assignment/manual-room-assignment-service';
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

const fetchTripArchiveFields = vi.fn();
const loadContextSources = vi.fn();
const assignPilgrimToRoom = vi.fn();
const USER_CLIENT = { rpc: vi.fn() };

vi.mock('@/lib/services/trip/trip-archive-guard', async () => {
  const { isTripArchived } = await import('@/lib/helpers/trip-archive');
  return {
    isTripArchivedById: async (...args: unknown[]) =>
      isTripArchived(await fetchTripArchiveFields(...args)),
  };
});

vi.mock(
  '@/lib/services/room-assignment/manual-room-assignment-service',
  async (importOriginal) => ({
    ...(await importOriginal<typeof ManualRoomAssignmentServiceModule>()),
    loadContextSources: (...args: unknown[]) => loadContextSources(...args),
    assignPilgrimToRoom: (...args: unknown[]) => assignPilgrimToRoom(...args),
  }),
);

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: () => Promise.resolve(USER_CLIENT),
}));

const { OrgAccessError } = await import('@/lib/services/trip/trip-auth-guard');
const { assignPilgrimToRoomAction, runAutomaticRoomAssignment } =
  await import('@/lib/actions/room-assignment');

const RUNNING_TRIP = { status: 'planned', end_date: '2099-12-31' };

beforeEach(() => {
  fetchTripArchiveFields.mockReset().mockResolvedValue(RUNNING_TRIP);
  loadContextSources.mockReset();
  assignPilgrimToRoom.mockReset();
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

  it('refuses an archived trip without wiping or writing', async () => {
    assertAccommodationOwnership.mockResolvedValue(ORGANIZER);
    fetchTripArchiveFields.mockResolvedValue({ status: 'planned', end_date: '2000-01-01' });

    const outcome = await runAutomaticRoomAssignment(ACCOMMODATION_ID, TRIP_ID);

    expect(performAutomaticRoomAssignment).not.toHaveBeenCalled();
    expect(outcome).toMatchObject({
      success: false,
      message: 'TRIP_ARCHIVED',
      errors: ['Deze reis is gearchiveerd en kan niet meer worden gewijzigd.'],
    });
  });
});

describe('assignPilgrimToRoomAction', () => {
  const SOURCES = {
    trip: RUNNING_TRIP,
    tripId: TRIP_ID,
    room: {
      id: 'room-1',
      room_type: '2-persoons',
      gender_type: null,
      accommodation_id: ACCOMMODATION_ID,
    },
    tripPilgrim: { id: 'tp-1', room_type_booked: '2-persoons', gender: 'female' },
  };

  it('refuses with FORBIDDEN when the room or pilgrim is not part of a trip', async () => {
    loadContextSources.mockResolvedValue(null);

    const result = await assignPilgrimToRoomAction('room-1', 'p1');

    expect(result).toEqual({ ok: false, code: 'FORBIDDEN', error: 'Geen toegang.' });
    expect(assignPilgrimToRoom).not.toHaveBeenCalled();
  });

  it('refuses with FORBIDDEN when the caller does not own the accommodation', async () => {
    loadContextSources.mockResolvedValue(SOURCES);
    assertAccommodationOwnership.mockRejectedValue(new OrgAccessError('Forbidden', HTTP_FORBIDDEN));

    const result = await assignPilgrimToRoomAction('room-1', 'p1');

    expect(result).toMatchObject({ ok: false, code: 'FORBIDDEN' });
    expect(assignPilgrimToRoom).not.toHaveBeenCalled();
  });

  it('assigns through the server path as the resolved caller', async () => {
    loadContextSources.mockResolvedValue(SOURCES);
    assertAccommodationOwnership.mockResolvedValue(ORGANIZER);
    assignPilgrimToRoom.mockResolvedValue({ ok: true, assignment: null });

    const result = await assignPilgrimToRoomAction('room-1', 'p1');

    expect(assertAccommodationOwnership).toHaveBeenCalledWith(ACCOMMODATION_ID, TRIP_ID);
    expect(assignPilgrimToRoom).toHaveBeenCalledWith(
      {
        roomAvailabilityId: 'room-1',
        pilgrimId: 'p1',
        userClient: USER_CLIENT,
        assignedBy: 'user-1',
      },
      SOURCES,
    );
    expect(result).toEqual({ ok: true, assignment: null });
  });
});
