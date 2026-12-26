import { beforeEach, expect, it, vi } from 'vitest';

// Card #818: the server action is reachable by anyone who can call the site.

const assertAccess = vi.hoisted(() => vi.fn());
const computeWindow = vi.hoisted(() => vi.fn(async () => ({ window: 'open' })));

vi.mock('@/lib/services/pilgrim/pilgrim-organization-guard', () => ({
  assertPilgrimAccess: assertAccess,
}));
vi.mock('@/lib/services/pilgrim/reinvite-service', () => ({
  computeWindowStatus: computeWindow,
  reinvitePilgrim: vi.fn(),
}));

const { computeWindowStatus } = await import('@/lib/actions/pilgrims');

beforeEach(() => {
  vi.clearAllMocks();
});

it('reads nothing for a caller without access to the pilgrim', async () => {
  assertAccess.mockRejectedValue(new Error('Geen toegang.'));

  await expect(computeWindowStatus('p-1')).rejects.toThrow('Geen toegang.');
  expect(computeWindow).not.toHaveBeenCalled();
});

it('answers an organizer of the pilgrim', async () => {
  assertAccess.mockResolvedValue(undefined);

  await expect(computeWindowStatus('p-1')).resolves.toEqual({ window: 'open' });
  expect(assertAccess).toHaveBeenCalledWith('p-1');
});
