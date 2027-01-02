import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as TripAuthGuardModule from '@/lib/services/trip/trip-auth-guard';

/** Card #853: who may change how the number of rooms of a trip is decided, and when. */

const TRIP_ID = 'trip-a';

const mocks = vi.hoisted(() => ({
  assertTripOwnership: vi.fn(),
  isArchived: vi.fn(),
  change: vi.fn(),
  hasRooms: vi.fn(),
  locale: vi.fn(async () => 'nl'),
}));

vi.mock('@/lib/i18n/server/request-app-locale', () => ({ resolveRequestAppLocale: mocks.locale }));
vi.mock('@/lib/services/trip/trip-auth-guard', async (importOriginal) => ({
  ...(await importOriginal<typeof TripAuthGuardModule>()),
  assertTripOwnership: mocks.assertTripOwnership,
}));
vi.mock('@/lib/services/trip/trip-archive-guard', () => ({ isTripArchivedById: mocks.isArchived }));
vi.mock('@/lib/services/trip/trip-room-count-mode-service', () => ({
  changeRoomCountMode: mocks.change,
  tripHasRooms: mocks.hasRooms,
}));

const { TripNotFoundOrForbidden } = await import('@/lib/services/trip/trip-auth-guard');
const { changeRoomCountModeAction, tripHasRoomsAction } =
  await import('@/lib/actions/trip-room-count-mode');

const refused = (error: string) => ({ ok: false, error });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.assertTripOwnership.mockResolvedValue({ actorId: 'user-1' });
  mocks.isArchived.mockResolvedValue(false);
  mocks.change.mockResolvedValue(true);
  mocks.hasRooms.mockResolvedValue(false);
});

describe('changeRoomCountModeAction', () => {
  it.each(['from_bookings', 'fixed'] as const)('changes the trip to %s', async (mode) => {
    expect(await changeRoomCountModeAction(TRIP_ID, mode)).toEqual({ ok: true });

    expect(mocks.assertTripOwnership).toHaveBeenCalledWith(TRIP_ID);
    expect(mocks.change).toHaveBeenCalledWith(TRIP_ID, mode);
  });

  it('refuses the trip of another organization', async () => {
    mocks.assertTripOwnership.mockRejectedValue(new TripNotFoundOrForbidden());

    expect(await changeRoomCountModeAction(TRIP_ID, 'fixed')).toEqual(refused('Geen toegang.'));
    expect(mocks.change).not.toHaveBeenCalled();
  });

  it('refuses an archived trip', async () => {
    mocks.isArchived.mockResolvedValue(true);

    expect(await changeRoomCountModeAction(TRIP_ID, 'fixed')).toMatchObject({ ok: false });
    expect(mocks.change).not.toHaveBeenCalled();
  });

  it('refuses a mode that does not exist before anything is read', async () => {
    expect(await changeRoomCountModeAction(TRIP_ID, 'later' as never)).toMatchObject({ ok: false });
    expect(mocks.assertTripOwnership).not.toHaveBeenCalled();
  });

  it('says that the trip has rooms, in the language of the request', async () => {
    mocks.change.mockResolvedValue(false);

    expect(await changeRoomCountModeAction(TRIP_ID, 'fixed')).toEqual(
      refused(
        'Deze reis heeft al kamers. Je kunt daarom niet meer wijzigen hoe het aantal kamers wordt bepaald.',
      ),
    );
    mocks.locale.mockResolvedValueOnce('en');
    expect(await changeRoomCountModeAction(TRIP_ID, 'fixed')).toEqual(
      refused(
        'This trip already has rooms, so you can no longer change how the number of rooms is decided.',
      ),
    );
  });
});

describe('tripHasRoomsAction', () => {
  it.each([true, false])('answers %s for an organizer of the trip', async (hasRooms) => {
    mocks.hasRooms.mockResolvedValue(hasRooms);

    expect(await tripHasRoomsAction(TRIP_ID)).toBe(hasRooms);
  });

  it('tells others nothing', async () => {
    mocks.assertTripOwnership.mockRejectedValue(new TripNotFoundOrForbidden());

    expect(await tripHasRoomsAction(TRIP_ID)).toBeNull();
    expect(mocks.hasRooms).not.toHaveBeenCalled();
  });
});
