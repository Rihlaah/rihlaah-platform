import { beforeEach, describe, expect, it, vi } from 'vitest';

// TC-ANALYTICS-06 scope note: rpc_get_organizer_stats itself is a Postgres RPC
// function defined in a rihlaah-backend migration — out of scope for this repo
// (see routing rule in the platform test-infra brief). What IS platform-owned,
// and what this test verifies, is the authorization boundary in
// organizer-auth.ts: the organizationId handed to the RPC must always be the
// one derived from the caller's own `users` row, never an org id supplied by
// the caller (e.g. via the `x-organization-id` header).

const ORG_A = 'org-a-uuid';
const ORG_B = 'org-b-uuid';
const AUTH_USER_A = 'auth-user-a';

const getUserMock = vi.fn();
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ auth: { getUser: getUserMock } }),
}));

function buildUsersChain() {
  const eqCalls: unknown[][] = [];
  const chain: Record<string, unknown> = {};
  chain.select = () => chain;
  chain.eq = (...args: unknown[]) => {
    eqCalls.push(args);
    return chain;
  };
  chain.then = (resolve: (answer: unknown) => unknown) => {
    const orgFilter = eqCalls.find((args) => args[0] === 'organization_id');
    if (orgFilter && orgFilter[1] !== ORG_A) {
      // The caller's own row never has this organization_id -> no match.
      return resolve({ data: [], error: null });
    }
    const row = {
      id: 'db-user-a',
      organization_id: ORG_A,
      role: ['organizer'],
      status: 'active',
      login_app_id: null,
    };
    return resolve({ data: [row], error: null });
  };
  return chain;
}

const rpcMock = vi.fn();
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => {
      if (table === 'users') {
        return buildUsersChain();
      }
      throw new Error(`Unexpected table in mock: ${table}`);
    },
    rpc: (...args: unknown[]) => rpcMock(...args),
  }),
}));

const { getOrganizerStatistics } =
  await import('@/lib/services/organizer/organizer-statistics-service');
const { OrganizerForbiddenError } =
  await import('@/lib/services/organizer/organizer-service-errors');

beforeEach(() => {
  getUserMock.mockReset();
  rpcMock.mockReset();
  getUserMock.mockResolvedValue({ data: { user: { id: AUTH_USER_A } }, error: null });
  rpcMock.mockResolvedValue({
    data: { total_revenue: 1000, bookings: [] },
    error: null,
  });
});

describe('TC-ANALYTICS-06: organizer tenancy isolation in statistics', () => {
  it('rejects a request for another organisation even with a spoofed organization id', async () => {
    await expect(
      getOrganizerStatistics({
        startDate: '2026-01-01',
        endDate: '2026-12-31',
        authHeader: 'Bearer test-token',
        organizationId: ORG_B,
      }),
    ).rejects.toBeInstanceOf(OrganizerForbiddenError);

    expect(rpcMock).not.toHaveBeenCalled();
  });

  it("scopes the RPC call to the authenticated organizer's own organization only", async () => {
    await getOrganizerStatistics({
      startDate: '2026-01-01',
      endDate: '2026-12-31',
      authHeader: 'Bearer test-token',
      organizationId: null,
    });

    expect(rpcMock).toHaveBeenCalledWith(
      'rpc_get_organizer_stats',
      expect.objectContaining({ p_org_id: ORG_A }),
    );
    expect(rpcMock).not.toHaveBeenCalledWith(
      'rpc_get_organizer_stats',
      expect.objectContaining({ p_org_id: ORG_B }),
    );
  });
});
