import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as ManualGuideRoomServiceModule from '@/lib/services/room-assignment/manual-guide-room-service';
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

// Card #703: the answer follows the language of the request; these cases run in Dutch.
const requestLocaleMock = vi.hoisted(() => vi.fn(async () => 'nl'));
vi.mock('@/lib/i18n/server/request-app-locale', () => ({
  resolveRequestAppLocale: requestLocaleMock,
}));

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

const loadGuideRoomContext = vi.fn();
const assignGuideToRoom = vi.fn();

vi.mock('@/lib/services/room-assignment/manual-guide-room-service', async (importOriginal) => ({
  ...(await importOriginal<typeof ManualGuideRoomServiceModule>()),
  loadGuideRoomContext: (...args: unknown[]) => loadGuideRoomContext(...args),
  assignGuideToRoom: (...args: unknown[]) => assignGuideToRoom(...args),
}));

const assignOrganizerToRoom = vi.fn();
vi.mock('@/lib/services/room-assignment/manual-organizer-room-service', () => ({
  assignOrganizerToRoom: (...args: unknown[]) => assignOrganizerToRoom(...args),
}));

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: () => Promise.resolve(USER_CLIENT),
}));

const { OrgAccessError } = await import('@/lib/services/trip/trip-auth-guard');
const {
  assignGuideToRoomAction,
  assignOrganizerToRoomAction,
  assignPilgrimToRoomAction,
  runAutomaticRoomAssignment,
} = await import('@/lib/actions/room-assignment');

const RUNNING_TRIP = { status: 'planned', end_date: '2099-12-31' };

beforeEach(() => {
  fetchTripArchiveFields.mockReset().mockResolvedValue(RUNNING_TRIP);
  loadContextSources.mockReset();
  assignPilgrimToRoom.mockReset();
  loadGuideRoomContext.mockReset();
  assignGuideToRoom.mockReset();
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

    expect(performAutomaticRoomAssignment).toHaveBeenCalledWith({
      accommodationId: ACCOMMODATION_ID,
      tripId: TRIP_ID,
      assignedBy: 'user-1',
      mode: 'rebuild',
    });
    expect(outcome).toEqual(SUCCESS_OUTCOME);
  });

  it('stores no assigned_by for an admin acting through an org grant', async () => {
    assertAccommodationOwnership.mockResolvedValue(ACTING_ADMIN);

    await runAutomaticRoomAssignment(ACCOMMODATION_ID, TRIP_ID);

    expect(performAutomaticRoomAssignment).toHaveBeenCalledWith({
      accommodationId: ACCOMMODATION_ID,
      tripId: TRIP_ID,
      assignedBy: null,
      mode: 'rebuild',
    });
  });

  it.each(['unplaced_only', 'rebuild'] as const)('passes the mode %s on', async (mode) => {
    assertAccommodationOwnership.mockResolvedValue(ORGANIZER);

    await runAutomaticRoomAssignment(ACCOMMODATION_ID, TRIP_ID, mode);

    expect(performAutomaticRoomAssignment).toHaveBeenCalledWith({
      accommodationId: ACCOMMODATION_ID,
      tripId: TRIP_ID,
      assignedBy: 'user-1',
      mode,
    });
  });

  it.each(['everything', '', null, { mode: 'rebuild' }])(
    'refuses the mode %j before anything is read or written',
    async (mode) => {
      const outcome = await runAutomaticRoomAssignment(ACCOMMODATION_ID, TRIP_ID, mode as never);

      expect(assertAccommodationOwnership).not.toHaveBeenCalled();
      expect(fetchTripArchiveFields).not.toHaveBeenCalled();
      expect(performAutomaticRoomAssignment).not.toHaveBeenCalled();
      expect(outcome).toMatchObject({
        success: false,
        assignedPilgrims: 0,
        errors: ['Er is een fout opgetreden. Probeer het later opnieuw.'],
      });
    },
  );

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

  it('answers a refusal in the language of the request', async () => {
    loadContextSources.mockResolvedValue(null);
    requestLocaleMock.mockResolvedValueOnce('en');

    const result = await assignPilgrimToRoomAction('room-1', 'p1');

    expect(result).toEqual({ ok: false, code: 'FORBIDDEN', error: 'No access.' });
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

  it('passes the confirmation of another hotel on', async () => {
    loadContextSources.mockResolvedValue(SOURCES);
    assertAccommodationOwnership.mockResolvedValue(ORGANIZER);
    assignPilgrimToRoom.mockResolvedValue({ ok: true, assignment: null });

    await assignPilgrimToRoomAction('room-1', 'p1', true);

    expect(assignPilgrimToRoom).toHaveBeenCalledWith(
      expect.objectContaining({ otherHotelConfirmed: true }),
      SOURCES,
    );
  });
});

const GUIDE_CONTEXT = {
  trip: RUNNING_TRIP,
  tripId: TRIP_ID,
  room: {
    id: 'room-1',
    room_type: '2-persoons',
    gender_type: null,
    accommodation_id: ACCOMMODATION_ID,
  },
};

describe('assignGuideToRoomAction', () => {
  it('refuses with FORBIDDEN when the room is not part of a trip', async () => {
    loadGuideRoomContext.mockResolvedValue(null);

    const result = await assignGuideToRoomAction('room-1', 'guide-1', false);

    expect(result).toEqual({ ok: false, code: 'FORBIDDEN', error: 'Geen toegang.' });
    expect(assignGuideToRoom).not.toHaveBeenCalled();
  });

  it('refuses with FORBIDDEN when the caller does not own the accommodation', async () => {
    loadGuideRoomContext.mockResolvedValue(GUIDE_CONTEXT);
    assertAccommodationOwnership.mockRejectedValue(new OrgAccessError('Forbidden', HTTP_FORBIDDEN));

    const result = await assignGuideToRoomAction('room-1', 'guide-1', false);

    expect(result).toMatchObject({ ok: false, code: 'FORBIDDEN' });
    expect(assignGuideToRoom).not.toHaveBeenCalled();
  });

  it('rethrows unexpected guard failures instead of masking them as FORBIDDEN', async () => {
    loadGuideRoomContext.mockResolvedValue(GUIDE_CONTEXT);
    assertAccommodationOwnership.mockRejectedValue(new Error('db down'));

    await expect(assignGuideToRoomAction('room-1', 'guide-1', false)).rejects.toThrow('db down');
  });

  it('places the guide through the server path with the session client', async () => {
    loadGuideRoomContext.mockResolvedValue(GUIDE_CONTEXT);
    assertAccommodationOwnership.mockResolvedValue(ORGANIZER);
    const placed = { ok: true, assignmentId: 'rga-1', previousRoomAvailabilityId: null };
    assignGuideToRoom.mockResolvedValue(placed);

    const result = await assignGuideToRoomAction('room-1', 'guide-1', true);

    expect(assertAccommodationOwnership).toHaveBeenCalledWith(ACCOMMODATION_ID, TRIP_ID);
    expect(assignGuideToRoom).toHaveBeenCalledWith(
      { roomAvailabilityId: 'room-1', guideId: 'guide-1', move: true, userClient: USER_CLIENT },
      GUIDE_CONTEXT,
    );
    expect(result).toBe(placed);
  });

  it('adds without moving unless the caller asks for a move', async () => {
    loadGuideRoomContext.mockResolvedValue(GUIDE_CONTEXT);
    assertAccommodationOwnership.mockResolvedValue(ORGANIZER);
    assignGuideToRoom.mockResolvedValue({ ok: true });

    await assignGuideToRoomAction('room-1', 'guide-1');

    expect(assignGuideToRoom.mock.calls[0][0]).toMatchObject({ move: false });
  });
});

describe('assignOrganizerToRoomAction (#869)', () => {
  beforeEach(() => {
    assignOrganizerToRoom.mockReset();
    assertAccommodationOwnership.mockReset();
    loadGuideRoomContext.mockResolvedValue(GUIDE_CONTEXT);
  });

  it('places the person through the server path with the session client', async () => {
    assertAccommodationOwnership.mockResolvedValue(ORGANIZER);
    assignOrganizerToRoom.mockResolvedValue({ ok: true });

    const result = await assignOrganizerToRoomAction('room-1', 'user-1', true);

    expect(result).toEqual({ ok: true });
    expect(assertAccommodationOwnership).toHaveBeenCalledWith(ACCOMMODATION_ID, TRIP_ID);
    expect(assignOrganizerToRoom).toHaveBeenCalledWith(
      { roomAvailabilityId: 'room-1', userId: 'user-1', move: true, userClient: USER_CLIENT },
      GUIDE_CONTEXT,
    );
  });

  it('refuses a caller who does not own the accommodation', async () => {
    assertAccommodationOwnership.mockRejectedValue(new OrgAccessError('Forbidden', HTTP_FORBIDDEN));

    const result = await assignOrganizerToRoomAction('room-1', 'user-1');

    expect(result).toMatchObject({ ok: false, code: 'FORBIDDEN' });
    expect(assignOrganizerToRoom).not.toHaveBeenCalled();
  });

  it('refuses a room it cannot load', async () => {
    loadGuideRoomContext.mockResolvedValue(null);

    const result = await assignOrganizerToRoomAction('room-1', 'user-1');

    expect(result).toMatchObject({ ok: false, code: 'FORBIDDEN' });
    expect(assignOrganizerToRoom).not.toHaveBeenCalled();
  });
});
