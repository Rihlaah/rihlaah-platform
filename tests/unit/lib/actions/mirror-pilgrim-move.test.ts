import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as TripAuthGuardModule from '@/lib/services/trip/trip-auth-guard';

/** Card #866: who may copy a move to the other hotels, and what is refused before it. */

const INPUT = { tripId: 'trip-a', accommodationId: 'medina', pilgrimId: 'ahmed' };
const HTTP_FORBIDDEN = 403;
const USER_CLIENT = { rpc: vi.fn() };

const mocks = vi.hoisted(() => ({
  assertOwnership: vi.fn(),
  isArchived: vi.fn(),
  mirror: vi.fn(),
  locale: vi.fn(async () => 'nl'),
}));

vi.mock('@/lib/i18n/server/request-app-locale', () => ({ resolveRequestAppLocale: mocks.locale }));
vi.mock('@/lib/services/trip/trip-auth-guard', async (importOriginal) => ({
  ...(await importOriginal<typeof TripAuthGuardModule>()),
  assertAccommodationOwnership: mocks.assertOwnership,
}));
vi.mock('@/lib/services/trip/trip-archive-guard', () => ({ isTripArchivedById: mocks.isArchived }));
vi.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: async () => USER_CLIENT }));
vi.mock('@/lib/services/room-assignment/mirror-move-service', () => ({
  mirrorPilgrimMove: mocks.mirror,
}));

const { OrgAccessError } = await import('@/lib/services/trip/trip-auth-guard');
const { mirrorPilgrimMoveAction } = await import('@/lib/actions/mirror-pilgrim-move');

const makkah = (status: string, reason?: string) => ({
  accommodationId: 'mekka',
  hotelName: 'VOCO',
  status,
  ...(reason ? { reason } : {}),
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.locale.mockResolvedValue('nl');
  mocks.assertOwnership.mockResolvedValue({ actorId: 'user-1' });
  mocks.isArchived.mockResolvedValue(false);
  mocks.mirror.mockResolvedValue({ hotels: [makkah('moved')] });
});

describe('mirrorPilgrimMoveAction', () => {
  it('copies the move with the session of the organizer', async () => {
    expect(await mirrorPilgrimMoveAction(INPUT)).toEqual({ hotels: [makkah('moved')] });

    expect(mocks.assertOwnership).toHaveBeenCalledWith('medina', 'trip-a');
    expect(mocks.mirror).toHaveBeenCalledWith({
      ...INPUT,
      userClient: USER_CLIENT,
      assignedBy: 'user-1',
    });
  });

  it('answers a reason in the language of the request', async () => {
    mocks.locale.mockResolvedValue('en');
    mocks.mirror.mockResolvedValue({
      hotels: [makkah('not_possible', 'De kamergenoten hebben hier geen kamer.')],
    });

    expect(await mirrorPilgrimMoveAction(INPUT)).toEqual({
      hotels: [makkah('not_possible', 'The roommates have no room here.')],
    });
  });

  it('refuses the trip of another organization', async () => {
    mocks.assertOwnership.mockRejectedValue(new OrgAccessError('Geen toegang', HTTP_FORBIDDEN));

    expect(await mirrorPilgrimMoveAction(INPUT)).toEqual({ hotels: [], error: 'Geen toegang.' });
    expect(mocks.isArchived).not.toHaveBeenCalled();
    expect(mocks.mirror).not.toHaveBeenCalled();
  });

  it('[14] refuses an archived trip', async () => {
    mocks.isArchived.mockResolvedValue(true);

    expect(await mirrorPilgrimMoveAction(INPUT)).toEqual({
      hotels: [],
      error: 'Deze reis is gearchiveerd en kan niet meer worden gewijzigd.',
    });
    expect(mocks.mirror).not.toHaveBeenCalled();
  });

  it('rethrows an unexpected failure of the guard', async () => {
    mocks.assertOwnership.mockRejectedValue(new Error('db down'));

    await expect(mirrorPilgrimMoveAction(INPUT)).rejects.toThrow('db down');
  });
});
