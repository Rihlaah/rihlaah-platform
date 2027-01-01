import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as TripAuthGuardModule from '@/lib/services/trip/trip-auth-guard';

/** Card #866: who may start a run of the whole trip, and what is refused before it. */

const TRIP_ID = 'trip-a';
const OUTCOME = { success: true, hotels: [], errors: [] };
const OVERVIEW = { hotels: [], kept: [] };

const mocks = vi.hoisted(() => ({
  assertTripOwnership: vi.fn(),
  isArchived: vi.fn(),
  perform: vi.fn(),
  overview: vi.fn(),
  locale: vi.fn(async () => 'nl'),
}));

vi.mock('@/lib/i18n/server/request-app-locale', () => ({ resolveRequestAppLocale: mocks.locale }));
vi.mock('@/lib/services/trip/trip-auth-guard', async (importOriginal) => ({
  ...(await importOriginal<typeof TripAuthGuardModule>()),
  assertTripOwnership: mocks.assertTripOwnership,
}));
vi.mock('@/lib/services/trip/trip-archive-guard', () => ({ isTripArchivedById: mocks.isArchived }));
vi.mock('@/lib/services/room-assignment/trip-run-service', () => ({
  performTripRoomAssignment: mocks.perform,
}));
vi.mock('@/lib/services/room-assignment/trip-run-overview', () => ({
  fetchTripRunOverview: mocks.overview,
}));

const { TripNotFoundOrForbidden } = await import('@/lib/services/trip/trip-auth-guard');
const { getTripRunOverviewAction, runTripRoomAssignment } =
  await import('@/lib/actions/trip-room-assignment');

const refused = (error: string) => ({ success: false, hotels: [], errors: [error] });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.assertTripOwnership.mockResolvedValue({ actorId: 'user-1' });
  mocks.isArchived.mockResolvedValue(false);
  mocks.perform.mockResolvedValue(OUTCOME);
  mocks.overview.mockResolvedValue(OVERVIEW);
});

describe('runTripRoomAssignment', () => {
  it.each(['unplaced_only', 'rebuild'] as const)('runs the trip with mode %s', async (mode) => {
    expect(await runTripRoomAssignment(TRIP_ID, mode)).toBe(OUTCOME);

    expect(mocks.assertTripOwnership).toHaveBeenCalledWith(TRIP_ID);
    expect(mocks.perform).toHaveBeenCalledWith({ tripId: TRIP_ID, assignedBy: 'user-1', mode });
  });

  it('stores no assigned_by for an admin acting through an org grant', async () => {
    mocks.assertTripOwnership.mockResolvedValue({ actorId: null });

    await runTripRoomAssignment(TRIP_ID, 'rebuild');

    expect(mocks.perform).toHaveBeenCalledWith(expect.objectContaining({ assignedBy: null }));
  });

  it('refuses the trip of another organization', async () => {
    mocks.assertTripOwnership.mockRejectedValue(new TripNotFoundOrForbidden());

    expect(await runTripRoomAssignment(TRIP_ID, 'rebuild')).toEqual(refused('Geen toegang.'));
    expect(mocks.isArchived).not.toHaveBeenCalled();
    expect(mocks.perform).not.toHaveBeenCalled();
  });

  it('[14] refuses an archived trip, in the language of the request', async () => {
    mocks.isArchived.mockResolvedValue(true);
    mocks.locale.mockResolvedValueOnce('en');

    expect(await runTripRoomAssignment(TRIP_ID, 'rebuild')).toEqual(
      refused('This trip is archived and can no longer be changed.'),
    );
    expect(mocks.perform).not.toHaveBeenCalled();
  });

  it.each(['everything', '', null, undefined, { mode: 'rebuild' }])(
    'refuses the mode %j before anything is read',
    async (mode) => {
      expect(await runTripRoomAssignment(TRIP_ID, mode as never)).toEqual(
        refused('Er is een fout opgetreden. Probeer het later opnieuw.'),
      );
      expect(mocks.assertTripOwnership).not.toHaveBeenCalled();
      expect(mocks.perform).not.toHaveBeenCalled();
    },
  );

  it('rethrows an unexpected failure of the guard', async () => {
    mocks.assertTripOwnership.mockRejectedValue(new Error('db down'));

    await expect(runTripRoomAssignment(TRIP_ID, 'rebuild')).rejects.toThrow('db down');
  });
});

describe('getTripRunOverviewAction', () => {
  it('reads the overview of an own trip', async () => {
    expect(await getTripRunOverviewAction(TRIP_ID)).toBe(OVERVIEW);
    expect(mocks.overview).toHaveBeenCalledWith(TRIP_ID);
  });

  it('reads nothing of the trip of another organization', async () => {
    mocks.assertTripOwnership.mockRejectedValue(new TripNotFoundOrForbidden());

    expect(await getTripRunOverviewAction(TRIP_ID)).toBeNull();
    expect(mocks.overview).not.toHaveBeenCalled();
  });
});
