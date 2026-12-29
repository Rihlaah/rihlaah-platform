import { beforeEach, expect, it, vi } from 'vitest';

import { getTripAppStatuses } from '@/lib/actions/app-access';
import { TripNotFoundOrForbidden } from '@/lib/services/trip/trip-auth-guard';

const mocks = vi.hoisted(() => ({
  assertTripOwnership: vi.fn(),
  fetchStatuses: vi.fn(async () => [{ status: 'opened' }]),
}));

vi.mock('@/lib/services/trip/trip-auth-guard', () => ({
  TripNotFoundOrForbidden: class extends Error {},
  assertTripOwnership: mocks.assertTripOwnership,
}));
vi.mock('@/lib/repositories/app-access-repository', () => ({
  fetchAppStatuses: mocks.fetchStatuses,
}));

beforeEach(() => {
  vi.clearAllMocks();
});

it('reads nothing, and does not throw, for an unknown or foreign trip', async () => {
  mocks.assertTripOwnership.mockRejectedValue(new TripNotFoundOrForbidden());

  await expect(getTripAppStatuses('trip-x')).resolves.toEqual([]);
  expect(mocks.fetchStatuses).not.toHaveBeenCalled();
});

it('answers an organizer of the trip', async () => {
  mocks.assertTripOwnership.mockResolvedValue({ organizationId: 'org-1' });

  await expect(getTripAppStatuses('trip-1')).resolves.toEqual([{ status: 'opened' }]);
  expect(mocks.fetchStatuses).toHaveBeenCalledWith('org-1', { tripId: 'trip-1' });
});

it('lets another failure through', async () => {
  mocks.assertTripOwnership.mockRejectedValue(new Error('database down'));

  await expect(getTripAppStatuses('trip-1')).rejects.toThrow('database down');
});
