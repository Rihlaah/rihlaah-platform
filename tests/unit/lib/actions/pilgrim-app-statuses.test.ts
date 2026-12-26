import { beforeEach, expect, it, vi } from 'vitest';

// Card #818: the server action is reachable by anyone who can call the site.

const assertAccess = vi.hoisted(() => vi.fn());
const fetchStatuses = vi.hoisted(() => vi.fn(async () => [{ status: 'opened' }]));

vi.mock('@/lib/services/pilgrim/pilgrim-organization-guard', () => ({
  assertPilgrimAccess: assertAccess,
  fetchPilgrimOrganizationId: async () => 'org-1',
}));
vi.mock('@/lib/repositories/app-access-repository', () => ({ fetchAppStatuses: fetchStatuses }));

const { getPilgrimAppStatuses } = await import('@/lib/actions/pilgrims');

beforeEach(() => {
  vi.clearAllMocks();
});

it('reads nothing for a caller without access to the pilgrim', async () => {
  assertAccess.mockRejectedValue(new Error('Geen toegang.'));

  await expect(getPilgrimAppStatuses('p-1')).rejects.toThrow('Geen toegang.');
  expect(fetchStatuses).not.toHaveBeenCalled();
});

it('answers an organizer of the pilgrim, within the company of the pilgrim', async () => {
  assertAccess.mockResolvedValue(undefined);

  await expect(getPilgrimAppStatuses('p-1')).resolves.toEqual([{ status: 'opened' }]);
  expect(fetchStatuses).toHaveBeenCalledWith('org-1', { pilgrimId: 'p-1' });
});
