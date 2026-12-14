import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #703: the profile completion and passport update pages are opened from a
// mailed link. The token names the booking or the pilgrim, and through it the
// organisation whose default language a visitor without a signal gets.

interface QueryResult {
  data: unknown;
  error: unknown;
}

const queries = vi.hoisted(() => ({
  results: [] as QueryResult[],
  calls: [] as Array<{ table: string; select: string; column: string; value: string }>,
}));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => ({
      select: (select: string) => ({
        eq: (column: string, value: string) => {
          queries.calls.push({ table, select, column, value });
          return {
            maybeSingle: async () => queries.results.shift() ?? { data: null, error: null },
          };
        },
      }),
    }),
  }),
}));

const { findOrganizationLocaleByCompletionToken, findOrganizationLocaleByPassportUpdateToken } =
  await import('@/lib/repositories/locale/organization-locale-repository');

const COMPLETION_TOKEN = '3b9f1c52-7d24-4e8a-9c61-5a0e2d7f8b13';
const PASSPORT_TOKEN = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718';

beforeEach(() => {
  queries.results = [];
  queries.calls = [];
});

describe('findOrganizationLocaleByCompletionToken', () => {
  it('reads the organisation and its default language through the booking', async () => {
    queries.results.push({
      data: { booking: { organization_id: 'org-1', organization: { default_locale: 'ar' } } },
      error: null,
    });

    expect(await findOrganizationLocaleByCompletionToken(COMPLETION_TOKEN)).toEqual({
      organizationId: 'org-1',
      defaultLocale: 'ar',
    });
    expect(queries.calls[0]).toMatchObject({
      table: 'booking_completion_tokens',
      column: 'token',
      value: COMPLETION_TOKEN,
    });
  });

  it('has no organisation for an unknown token or a failed read', async () => {
    queries.results.push({ data: null, error: null });
    expect(await findOrganizationLocaleByCompletionToken(COMPLETION_TOKEN)).toBeNull();

    queries.results.push({ data: null, error: { message: 'down' } });
    expect(await findOrganizationLocaleByCompletionToken(COMPLETION_TOKEN)).toBeNull();
  });
});

describe('findOrganizationLocaleByPassportUpdateToken', () => {
  it('reads the organisation of the pilgrim, then its default language', async () => {
    queries.results.push({ data: { pilgrim: { organization_id: 'org-2' } }, error: null });
    queries.results.push({ data: { default_locale: 'en' }, error: null });

    expect(await findOrganizationLocaleByPassportUpdateToken(PASSPORT_TOKEN)).toEqual({
      organizationId: 'org-2',
      defaultLocale: 'en',
    });
    expect(queries.calls[0]).toMatchObject({
      table: 'passport_update_tokens',
      column: 'token',
      value: PASSPORT_TOKEN,
    });
    expect(queries.calls[1]).toMatchObject({ table: 'organizations', value: 'org-2' });
  });

  it('has no organisation for an unknown token or a failed read', async () => {
    queries.results.push({ data: null, error: null });
    expect(await findOrganizationLocaleByPassportUpdateToken(PASSPORT_TOKEN)).toBeNull();

    queries.results.push({ data: null, error: { message: 'down' } });
    expect(await findOrganizationLocaleByPassportUpdateToken(PASSPORT_TOKEN)).toBeNull();
  });
});
