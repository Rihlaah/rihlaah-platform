import { beforeEach, describe, expect, it, vi } from 'vitest';

const assertAccommodationOwnership = vi.fn();
const fetchUpgradeStay = vi.fn();
const fetchKeptPilgrims = vi.fn();

vi.mock('@/lib/services/trip/trip-auth-guard', () => ({
  assertAccommodationOwnership: (...args: unknown[]) => assertAccommodationOwnership(...args),
}));
vi.mock('@/lib/services/room-assignment/upgrade-stay-fetch-service', () => ({
  fetchUpgradeStay: (...args: unknown[]) => fetchUpgradeStay(...args),
}));
vi.mock('@/lib/services/room-assignment/room-assignment-service', () => ({
  fetchKeptPilgrims: (...args: unknown[]) => fetchKeptPilgrims(...args),
}));
const { getKeptPilgrimsAction, getUpgradeStayAction } = await import('@/lib/actions/upgrade-stay');

beforeEach(() => {
  vi.clearAllMocks();
  assertAccommodationOwnership.mockResolvedValue({ actorId: 'user-1' });
});

describe('upgrade stay actions', () => {
  it.each([
    ['the stay', () => getUpgradeStayAction('voco', 'trip-1'), fetchUpgradeStay],
    ['the kept pilgrims', () => getKeptPilgrimsAction('voco', 'trip-1'), fetchKeptPilgrims],
  ])('reads %s only after the access check', async (_name, read, source) => {
    assertAccommodationOwnership.mockRejectedValue(new Error('Forbidden'));

    await expect(read()).rejects.toThrow('Forbidden');

    expect(assertAccommodationOwnership).toHaveBeenCalledWith('voco', 'trip-1');
    expect(source).not.toHaveBeenCalled();
  });
});
