import { beforeEach, describe, expect, it, vi } from 'vitest';

const assertAccommodationOwnership = vi.fn();
const fetchUpgradeStay = vi.fn();

vi.mock('@/lib/services/trip/trip-auth-guard', () => ({
  assertAccommodationOwnership: (...args: unknown[]) => assertAccommodationOwnership(...args),
}));
vi.mock('@/lib/services/room-assignment/upgrade-stay-fetch-service', () => ({
  fetchUpgradeStay: (...args: unknown[]) => fetchUpgradeStay(...args),
}));
const { getUpgradeStayAction } = await import('@/lib/actions/upgrade-stay');

beforeEach(() => {
  vi.clearAllMocks();
  assertAccommodationOwnership.mockResolvedValue({ actorId: 'user-1' });
});

describe('getUpgradeStayAction', () => {
  it('reads the stay only after the access check', async () => {
    assertAccommodationOwnership.mockRejectedValue(new Error('Forbidden'));

    await expect(getUpgradeStayAction('voco', 'trip-1')).rejects.toThrow('Forbidden');

    expect(assertAccommodationOwnership).toHaveBeenCalledWith('voco', 'trip-1');
    expect(fetchUpgradeStay).not.toHaveBeenCalled();
  });
});
