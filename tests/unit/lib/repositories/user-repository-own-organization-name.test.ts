// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Card #186: a marketer cannot read `organizations` (RLS). Its organization
// name comes from `my_organizations_view` (id + company_name of the caller's
// own organizations) instead of the /api/organisaties fallback, which the
// middleware refuses for a marketer.

interface QueryResult {
  data: unknown;
  error: unknown;
}

function makeQueryBuilder(result: QueryResult) {
  const builder = {
    select: vi.fn(() => builder),
    eq: vi.fn(() => builder),
    not: vi.fn(() => builder),
    maybeSingle: vi.fn(() => Promise.resolve(result)),
    then: (resolve: (value: QueryResult) => unknown, reject?: (reason: unknown) => unknown) =>
      Promise.resolve(result).then(resolve, reject),
  };
  return builder;
}

let tableResults: Record<string, QueryResult> = {};

vi.mock('@/lib/supabase/client', () => ({
  supabase: { from: (table: string) => makeQueryBuilder(tableResults[table]) },
}));

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset().mockResolvedValue({ ok: false });
  vi.stubGlobal('fetch', fetchMock);
  tableResults = {
    users: {
      data: [
        { organization_id: 'org-1', role: ['marketer'], login_app_id: null, status: 'active' },
      ],
      error: null,
    },
    organizations: { data: null, error: null },
    my_organizations_view: { data: { id: 'org-1', company_name: 'Demo Travel' }, error: null },
  };
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('userService.getUserOrganizations for a marketer', () => {
  it('reads the organization name from my_organizations_view', async () => {
    const { userService } = await import('@/lib/repositories/user-repository');

    const organizations = await userService.getUserOrganizations('auth-1');

    expect(organizations[0].organization).toEqual({ id: 'org-1', company_name: 'Demo Travel' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('still falls back to the API when the view has no row', async () => {
    tableResults.my_organizations_view = { data: null, error: null };
    const { userService } = await import('@/lib/repositories/user-repository');

    await userService.getUserOrganizations('auth-1');

    expect(fetchMock).toHaveBeenCalledWith('/api/organisaties/org-1');
  });
});
