import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  fetchHajjOrganizationSlug,
  fetchHajjPackageSitePages,
} from '@/lib/repositories/hajj-dashboard-site-repository';

// Card #769: the Hajj package page of an organisation's own website. The column arrives with a
// later backend release, so "no such column" means "no page", not a failure.

const mocks = vi.hoisted(() => ({ result: vi.fn(), filters: [] as unknown[][] }));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => {
      const builder = {
        select: () => builder,
        eq: (...filter: unknown[]) => {
          mocks.filters.push(filter);
          return builder;
        },
        maybeSingle: async () => mocks.result(),
        then: (resolve: (value: unknown) => unknown) =>
          Promise.resolve(mocks.result()).then(resolve),
      };
      return builder;
    },
  }),
}));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.filters.length = 0;
});

describe('fetchHajjPackageSitePages', () => {
  it('reads only the active API website of the organisation', async () => {
    mocks.result.mockReturnValue({
      data: [{ hajj_package_url: null }, { hajj_package_url: 'https://x.test/{season}' }],
      error: null,
    });

    await expect(fetchHajjPackageSitePages('org-1')).resolves.toEqual(['https://x.test/{season}']);
    expect(mocks.filters).toEqual([
      ['organization_id', 'org-1'],
      ['status', 'active'],
      ['integration_mode', 'api'],
    ]);
  });

  it('has no page while the column does not exist', async () => {
    mocks.result.mockReturnValue({ data: null, error: { code: '42703', message: 'no column' } });

    await expect(fetchHajjPackageSitePages('org-1')).resolves.toEqual([]);
  });

  it('throws on any other failure', async () => {
    mocks.result.mockReturnValue({ data: null, error: { code: 'XX000', message: 'down' } });

    await expect(fetchHajjPackageSitePages('org-1')).rejects.toThrow('down');
  });
});

describe('fetchHajjOrganizationSlug', () => {
  it('gives the slug, and throws without one', async () => {
    mocks.result.mockReturnValueOnce({ data: { slug: 'al-noor' }, error: null });
    await expect(fetchHajjOrganizationSlug('org-1')).resolves.toBe('al-noor');

    mocks.result.mockReturnValueOnce({ data: null, error: null });
    await expect(fetchHajjOrganizationSlug('org-1')).rejects.toThrow();
  });
});
