import { beforeEach, describe, expect, it, vi } from 'vitest';

import { listRow } from '../../../stubs/hajj-list-row';

// Card #764: "Selecteer alle" reads every page of the shown tab.

const mocks = vi.hoisted(() => ({ fetch: vi.fn() }));

vi.mock('@/lib/repositories/hajj-dashboard-client', () => ({ fetchHajjDashboard: mocks.fetch }));

const { fetchAllRegistrations } = await import('@/lib/repositories/hajj-registration-list-client');

const LIST = '/api/organizer/hajj/registrations';
const TOTAL = 3;
const page = (ids: string[], total: number) => ({
  rows: ids.map((id) => listRow({ id })),
  total,
  pageSize: 2,
});

beforeEach(() => {
  mocks.fetch.mockReset();
});

describe('fetchAllRegistrations', () => {
  it('reads page after page and keeps each registration once', async () => {
    mocks.fetch
      .mockResolvedValueOnce(page(['a', 'b'], TOTAL))
      .mockResolvedValueOnce(page(['b', 'c'], TOTAL));

    const rows = await fetchAllRegistrations({
      season: 'hadj-2027',
      search: 'jan',
      view: 'waiting',
    });

    expect(rows.map(({ id }) => id)).toEqual(['a', 'b', 'c']);
    expect(mocks.fetch.mock.calls).toEqual([
      [`${LIST}?season=hadj-2027&q=jan&status=waiting&page=1`],
      [`${LIST}?season=hadj-2027&q=jan&status=waiting&page=2`],
    ]);
  });

  it('stops after the first page of an empty tab', async () => {
    mocks.fetch.mockResolvedValue(page([], 0));

    await expect(
      fetchAllRegistrations({ season: null, search: '', view: 'active' }),
    ).resolves.toEqual([]);
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });

  it('fails as a whole when a page fails', async () => {
    mocks.fetch.mockResolvedValueOnce(page(['a', 'b'], TOTAL)).mockRejectedValue(new Error('down'));

    await expect(
      fetchAllRegistrations({ season: null, search: '', view: 'active' }),
    ).rejects.toThrow('down');
  });
});
