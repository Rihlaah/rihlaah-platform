import { beforeEach, describe, expect, it, vi } from 'vitest';

// Minimal, generic-enough chain mock for `supabase.from('users')...` so both
// the join attempt in getById and the plain select in both entry points can
// share one implementation. Each test queues the exact sequence of results
// its code path will consume, in call order.
let usersQueryQueue: { data: unknown; error: unknown }[] = [];
let organizationsResult: { data: unknown; error: unknown } = { data: null, error: null };
const rpcMock = vi.fn();

function nextUsersResult() {
  return usersQueryQueue.shift() ?? { data: null, error: null };
}

function makeUsersChain(): Record<string, unknown> {
  const chain: Record<string, unknown> = {};
  chain.select = () => chain;
  chain.eq = () => chain;
  chain.is = () => chain;
  chain.order = () => chain;
  chain.maybeSingle = async () => nextUsersResult();
  chain.single = async () => nextUsersResult();
  chain.limit = () => ({
    maybeSingle: async () => nextUsersResult(),
    then: (resolve: (value: unknown) => void) => {
      resolve(nextUsersResult());
    },
  });
  return chain;
}

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      if (table === 'users') {
        return makeUsersChain();
      }
      if (table === 'organizations') {
        return { select: () => ({ eq: () => ({ maybeSingle: async () => organizationsResult }) }) };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
    rpc: (...args: unknown[]) => rpcMock(...args),
  },
}));

vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: vi.fn() }));

const AUTH_USER_ID = 'auth-admin-1';
const ORG_ID = 'org-1';
const OTHER_ORG_ID = 'org-2';

function grantRow(organizationId: string) {
  return {
    session_id: 'session-1',
    organization_id: organizationId,
    company_name: 'Umrah Travel',
    expires_at: '2026-10-01T01:00:00Z',
  };
}

function adminOwnRow() {
  return {
    id: 'admin-db-id',
    auth_user_id: AUTH_USER_ID,
    email: 'admin@test.nl',
    role: ['admin'],
    organization_id: null,
    status: 'active',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  };
}

beforeEach(() => {
  usersQueryQueue = [];
  organizationsResult = { data: null, error: null };
  rpcMock.mockReset();
});

describe('userService.getById admin grant fallback', () => {
  it('returns a synthetic organizer user with admin_grant when there is no users row', async () => {
    usersQueryQueue = [
      { data: null, error: null }, // buildUserWithJoin
      { data: null, error: null }, // plain select
      { data: adminOwnRow(), error: null }, // fetchAdminOwnRow (org-less row)
    ];
    rpcMock.mockResolvedValue({ data: [grantRow(ORG_ID)], error: null });
    organizationsResult = { data: { id: ORG_ID, company_name: 'Umrah Travel' }, error: null };

    const { userService } = await import('@/lib/repositories/user-repository');
    const result = await userService.getById(AUTH_USER_ID, ORG_ID);

    expect(result).toMatchObject({
      id: 'admin-db-id',
      organization_id: ORG_ID,
      role: ['organizer'],
      admin_grant: {
        sessionId: 'session-1',
        organizationId: ORG_ID,
        companyName: 'Umrah Travel',
        expiresAt: '2026-10-01T01:00:00Z',
      },
    });
  });

  // Header/default lookups pass no organization. The admin's own org-less row
  // then resolves, and the grant identity must still win over it.
  it('prefers the grant identity over the admin own org-less row when no org is requested', async () => {
    usersQueryQueue = [
      { data: adminOwnRow(), error: null }, // buildUserWithJoin finds the bare admin row
      { data: adminOwnRow(), error: null }, // fetchAdminOwnRow
    ];
    rpcMock.mockResolvedValue({ data: [grantRow(ORG_ID)], error: null });
    organizationsResult = { data: { id: ORG_ID, company_name: 'Umrah Travel' }, error: null };

    const { userService } = await import('@/lib/repositories/user-repository');
    const result = await userService.getById(AUTH_USER_ID);

    expect(result).toMatchObject({
      id: 'admin-db-id',
      organization_id: ORG_ID,
      role: ['organizer'],
      admin_grant: { organizationId: ORG_ID },
    });
  });

  it('keeps the admin own row when no org is requested and no grant is active', async () => {
    usersQueryQueue = [{ data: adminOwnRow(), error: null }];
    rpcMock.mockResolvedValue({ data: [], error: null });

    const { userService } = await import('@/lib/repositories/user-repository');
    const result = await userService.getById(AUTH_USER_ID);

    expect(result).toMatchObject({ id: 'admin-db-id', role: ['admin'], organization_id: null });
    expect(result?.admin_grant).toBeUndefined();
  });
});

describe('userService.getUserByAuthIdAndOrganization admin grant fallback', () => {
  it('returns a synthetic organizer user with admin_grant when there is no users row', async () => {
    usersQueryQueue = [
      { data: null, error: null }, // plain select
      { data: adminOwnRow(), error: null }, // fetchAdminOwnRow
    ];
    rpcMock.mockResolvedValue({ data: [grantRow(ORG_ID)], error: null });
    organizationsResult = { data: { id: ORG_ID, company_name: 'Umrah Travel' }, error: null };

    const { userService } = await import('@/lib/repositories/user-repository');
    const result = await userService.getUserByAuthIdAndOrganization(AUTH_USER_ID, ORG_ID);

    expect(result?.admin_grant).toEqual({
      sessionId: 'session-1',
      organizationId: ORG_ID,
      companyName: 'Umrah Travel',
      expiresAt: '2026-10-01T01:00:00Z',
    });
    expect(result?.role).toEqual(['organizer']);
  });

  it('returns null when the grant is for a different organization', async () => {
    usersQueryQueue = [{ data: null, error: null }];
    rpcMock.mockResolvedValue({ data: [grantRow(OTHER_ORG_ID)], error: null });

    const { userService } = await import('@/lib/repositories/user-repository');
    const result = await userService.getUserByAuthIdAndOrganization(AUTH_USER_ID, ORG_ID);

    expect(result).toBeNull();
  });

  it('returns null when there is no active grant', async () => {
    usersQueryQueue = [{ data: null, error: null }];
    rpcMock.mockResolvedValue({ data: [], error: null });

    const { userService } = await import('@/lib/repositories/user-repository');
    const result = await userService.getUserByAuthIdAndOrganization(AUTH_USER_ID, ORG_ID);

    expect(result).toBeNull();
  });

  it('short-circuits without calling the grant rpc when a normal row is found', async () => {
    usersQueryQueue = [
      {
        data: {
          id: 'organizer-db-id',
          auth_user_id: AUTH_USER_ID,
          organization_id: ORG_ID,
          role: ['organizer'],
          status: 'active',
        },
        error: null,
      },
    ];
    organizationsResult = { data: { id: ORG_ID, company_name: 'Umrah Travel' }, error: null };

    const { userService } = await import('@/lib/repositories/user-repository');
    const result = await userService.getUserByAuthIdAndOrganization(AUTH_USER_ID, ORG_ID);

    expect(result?.id).toBe('organizer-db-id');
    expect(rpcMock).not.toHaveBeenCalled();
  });
});
