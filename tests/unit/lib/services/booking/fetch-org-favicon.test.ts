import { beforeEach, describe, expect, it, vi } from 'vitest';

type QueryResult = {
  data: { favicon_url: string | null } | null;
  error: { message: string } | null;
};

let queryResult: QueryResult = { data: null, error: null };
const selectedColumns: string[] = [];
const filteredOrganizationIds: string[] = [];

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: (column: string) => {
        selectedColumns.push(column);
        return {
          eq: (_column: string, organizationId: string) => {
            filteredOrganizationIds.push(organizationId);
            return { maybeSingle: async () => queryResult };
          },
        };
      },
    }),
  }),
}));

const { fetchOrgFavicon } = await import('@/lib/services/booking/fetch-org-favicon');

const ORG_ID = '00000000-0000-0000-0000-00000000000a';

beforeEach(() => {
  queryResult = { data: null, error: null };
  selectedColumns.length = 0;
  filteredOrganizationIds.length = 0;
});

describe('fetchOrgFavicon', () => {
  it('returns the favicon url from a single-column query on the org', async () => {
    queryResult = { data: { favicon_url: '/favicons/demo-travels.svg' }, error: null };

    expect(await fetchOrgFavicon(ORG_ID)).toBe('/favicons/demo-travels.svg');
    expect(selectedColumns).toEqual(['favicon_url']);
    expect(filteredOrganizationIds).toEqual([ORG_ID]);
  });

  it('fails open to null when the column does not exist yet', async () => {
    queryResult = { data: null, error: { message: 'column does not exist' } };

    expect(await fetchOrgFavicon(ORG_ID)).toBeNull();
  });

  it('returns null when the organization has no settings row', async () => {
    expect(await fetchOrgFavicon(ORG_ID)).toBeNull();
  });

  it('returns null when the organization has no favicon configured', async () => {
    queryResult = { data: { favicon_url: null }, error: null };

    expect(await fetchOrgFavicon(ORG_ID)).toBeNull();
  });
});
