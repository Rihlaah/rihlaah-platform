import { beforeEach, expect, it, vi } from 'vitest';

// Card #818: the server action is reachable by anyone who can call the site.

const findOrganization = vi.hoisted(() => vi.fn());
const fetchStatuses = vi.hoisted(() => vi.fn(async () => [{ status: 'opened' }]));

vi.mock('@/lib/services/pilgrim/pilgrim-organization-guard', () => ({
  findAccessiblePilgrimOrganization: findOrganization,
}));
vi.mock('@/lib/repositories/app-access-repository', () => ({ fetchAppStatuses: fetchStatuses }));

const { getPilgrimAppStatuses } = await import('@/lib/actions/pilgrims');

beforeEach(() => {
  vi.clearAllMocks();
});

it('reads nothing, and does not throw, for an unknown or foreign pilgrim', async () => {
  findOrganization.mockResolvedValue(null);

  await expect(getPilgrimAppStatuses('p-1')).resolves.toEqual([]);
  expect(fetchStatuses).not.toHaveBeenCalled();
});

it('answers an organizer of the pilgrim, within the company of the pilgrim', async () => {
  findOrganization.mockResolvedValue('org-1');

  await expect(getPilgrimAppStatuses('p-1')).resolves.toEqual([{ status: 'opened' }]);
  expect(fetchStatuses).toHaveBeenCalledWith('org-1', { pilgrimId: 'p-1' });
});
