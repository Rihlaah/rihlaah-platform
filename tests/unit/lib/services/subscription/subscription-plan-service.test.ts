import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as ActingContextModule from '@/lib/auth/acting-context';
import type { ActingContext } from '@/lib/auth/acting-context';

const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;

let actingContext: ActingContext = { kind: 'organizer', roles: ['organizer'] };

vi.mock('@/lib/auth/acting-context', async (importOriginal) => ({
  ...(await importOriginal<typeof ActingContextModule>()),
  resolveActingContext: async () => actingContext,
}));

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'auth-admin' } } }) },
  }),
}));
// ── Admin Supabase client fake ───────────────────────────────────────────────
// getSubscriptionLimits() reads users, then organization_subscriptions
// (by organization_id, ordered + limited). Each table's query-chain fake is
// driven by mutable `state`.

interface SubscriptionLimitsFixture {
  plan_id: string;
  status: string;
  subscription_plans: { organizers: number; active_trips: number };
}

interface MockState {
  usersRole: string[];
  usersOrganizationId: string | null;
  limitsSubscriptions: SubscriptionLimitsFixture[];
}

const state: MockState = {
  usersRole: ['organizer'],
  usersOrganizationId: null,
  limitsSubscriptions: [],
};

function resetState(): void {
  state.usersRole = ['organizer'];
  state.usersOrganizationId = null;
  state.limitsSubscriptions = [];
}

function buildOrganizationSubscriptionsChain() {
  const chain = {
    select: () => chain,
    eq: () => chain,
    order: () => chain,
    limit: () => chain,
    then: (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
      Promise.resolve({ data: state.limitsSubscriptions, error: null }).then(resolve, reject),
  };
  return chain;
}

function buildAdminMock() {
  return {
    from: (table: string) => {
      if (table === 'users') {
        return {
          select: () => ({
            eq: async () => ({
              data: [
                {
                  role: state.usersRole,
                  organization_id: state.usersOrganizationId,
                  login_app_id: null,
                  status: 'active',
                },
              ],
              error: null,
            }),
          }),
        };
      }
      if (table === 'organization_subscriptions') {
        return buildOrganizationSubscriptionsChain();
      }
      throw new Error(`Unexpected table in mock: ${table}`);
    },
  };
}

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => buildAdminMock(),
}));

beforeEach(() => {
  resetState();
  actingContext = { kind: 'organizer', roles: ['organizer'] };
});

async function importService() {
  return import('@/lib/services/subscription/subscription-plan-service');
}

describe('TC-ONBOARD-006: getSubscriptionLimits cross-organization guard', () => {
  it('returns 403 when an organizer requests limits for a different organization', async () => {
    state.usersRole = ['organizer'];
    state.usersOrganizationId = 'org-a';

    const { getSubscriptionLimits, SubscriptionPlanError } = await importService();

    await expect(
      getSubscriptionLimits({ authUserId: 'auth-organizer', requestedOrganizationId: 'org-b' }),
    ).rejects.toMatchObject(
      new SubscriptionPlanError(
        'Forbidden - Cannot access limits for other organizations',
        HTTP_FORBIDDEN,
      ),
    );
  });

  it('allows an organizer to request limits for their own organization', async () => {
    state.usersRole = ['organizer'];
    state.usersOrganizationId = 'org-a';
    state.limitsSubscriptions = [
      {
        plan_id: 'plan-1',
        status: 'active',
        subscription_plans: { organizers: 3, active_trips: 5 },
      },
    ];

    const { getSubscriptionLimits } = await importService();
    const limits = await getSubscriptionLimits({
      authUserId: 'auth-organizer',
      requestedOrganizationId: 'org-a',
    });

    expect(limits).toEqual({ maxOrganizers: 3, maxActieveReizen: 5 });
  });

  // Card #281: an admin without an org grant has no organizer identity at all.
  it.each([[['admin']], [['admin', 'organizer']]])(
    'returns 401 for a %j caller without a grant',
    async (role) => {
      actingContext = { kind: 'admin-no-grant' };
      state.usersRole = role;
      state.usersOrganizationId = 'org-b';

      const { getSubscriptionLimits, SubscriptionPlanError } = await importService();

      await expect(
        getSubscriptionLimits({ authUserId: 'auth-admin', requestedOrganizationId: 'org-b' }),
      ).rejects.toMatchObject(
        new SubscriptionPlanError('Unauthorized - User not found in database', HTTP_UNAUTHORIZED),
      );
    },
  );

  it('returns the limits of the org an admin acts for', async () => {
    actingContext = { kind: 'admin-as-org', organizationId: 'org-a', adminUserId: 'adm' };
    state.limitsSubscriptions = [
      {
        plan_id: 'plan-1',
        status: 'active',
        subscription_plans: { organizers: 2, active_trips: 4 },
      },
    ];

    const { getSubscriptionLimits } = await importService();
    const limits = await getSubscriptionLimits({
      authUserId: 'auth-admin',
      requestedOrganizationId: null,
    });

    expect(limits).toEqual({ maxOrganizers: 2, maxActieveReizen: 4 });
  });

  it('returns 403 when an admin asks for limits of another org', async () => {
    actingContext = { kind: 'admin-as-org', organizationId: 'org-a', adminUserId: 'adm' };

    const { getSubscriptionLimits, SubscriptionPlanError } = await importService();

    await expect(
      getSubscriptionLimits({ authUserId: 'auth-admin', requestedOrganizationId: 'org-b' }),
    ).rejects.toMatchObject(
      new SubscriptionPlanError(
        'Forbidden - Cannot access limits for other organizations',
        HTTP_FORBIDDEN,
      ),
    );
  });
});
