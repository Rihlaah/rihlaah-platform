import { beforeEach, describe, expect, it, vi } from 'vitest';

const HTTP_FORBIDDEN = 403;
const UNLIMITED = -1;

// ── Admin Supabase client fake ───────────────────────────────────────────────
// Two service entry points share this mock:
//   updateSubscriptionPlan()  reads users / subscription_plans /
//                             organization_subscriptions (by plan_id) / trips
//   getSubscriptionLimits()   reads users / organization_subscriptions
//                             (by organization_id, ordered + limited)
// Each table gets its own query-chain fake driven by mutable `state`.

interface ActiveSubscriptionFixture {
  organization_id: string;
  organization: { id: string; company_name: string };
}

interface SubscriptionLimitsFixture {
  plan_id: string;
  status: string;
  subscription_plans: { organizers: number; active_trips: number };
}

interface MockState {
  usersRole: string[];
  usersOrganizationId: string | null;
  planActiveTrips: number;
  activeSubscriptions: ActiveSubscriptionFixture[];
  tripCountsByOrg: Record<string, number>;
  limitsSubscriptions: SubscriptionLimitsFixture[];
}

const state: MockState = {
  usersRole: ['admin'],
  usersOrganizationId: null,
  planActiveTrips: 5,
  activeSubscriptions: [],
  tripCountsByOrg: {},
  limitsSubscriptions: [],
};

function resetState(): void {
  state.usersRole = ['admin'];
  state.usersOrganizationId = null;
  state.planActiveTrips = 5;
  state.activeSubscriptions = [];
  state.tripCountsByOrg = {};
  state.limitsSubscriptions = [];
}

// organization_subscriptions is queried two different ways. The filter column
// tells them apart: `plan_id` is the reduction guard, `organization_id` is the
// limits lookup (which also chains .order().limit()).
function buildOrganizationSubscriptionsChain() {
  const filters: Record<string, unknown> = {};
  const chain = {
    select: () => chain,
    eq: (column: string, value: unknown) => {
      filters[column] = value;
      return chain;
    },
    order: () => chain,
    limit: () => chain,
    then: (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) => {
      const data = 'plan_id' in filters ? state.activeSubscriptions : state.limitsSubscriptions;
      return Promise.resolve({ data, error: null }).then(resolve, reject);
    },
  };
  return chain;
}

function buildAdminMock() {
  return {
    from: (table: string) => {
      if (table === 'users') {
        return {
          select: () => ({
            eq: () => ({
              single: async () => ({
                data: { role: state.usersRole, organization_id: state.usersOrganizationId },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === 'subscription_plans') {
        return {
          select: () => ({
            eq: () => ({
              single: async () => ({
                data: { active_trips: state.planActiveTrips },
                error: null,
              }),
            }),
          }),
          update: (payload: Record<string, unknown>) => ({
            eq: () => ({
              select: () => ({
                single: async () => ({ data: { id: 'plan-1', ...payload }, error: null }),
              }),
            }),
          }),
        };
      }
      if (table === 'organization_subscriptions') {
        return buildOrganizationSubscriptionsChain();
      }
      if (table === 'trips') {
        return {
          select: () => ({
            eq: (_column: string, organizationId: string) => ({
              in: async () => ({ count: state.tripCountsByOrg[organizationId] ?? 0, error: null }),
            }),
          }),
        };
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
});

async function importService() {
  return import('@/lib/services/subscription/subscription-plan-service');
}

// TC-ADMIN-02 and TC-ONBOARD-005 describe the same reduction guard from the
// admin and onboarding angles; the cases below cover both plan IDs.
describe('TC-ADMIN-02 / TC-ONBOARD-005: updateSubscriptionPlan trip-limit reduction guard', () => {
  it('blocks the update with TRIP_LIMIT_REDUCTION_BLOCKED when an organisation exceeds the new limit', async () => {
    const { updateSubscriptionPlan } = await importService();

    state.planActiveTrips = 5;
    state.activeSubscriptions = [
      { organization_id: 'org-a', organization: { id: 'org-a', company_name: 'Org A' } },
    ];
    state.tripCountsByOrg = { 'org-a': 4 };

    await expect(
      updateSubscriptionPlan({
        planId: 'plan-1',
        authUserId: 'admin-1',
        updateData: { active_trips: 3 },
      }),
    ).rejects.toThrow('TRIP_LIMIT_REDUCTION_BLOCKED');
  });

  it('reports the conflicting organisation and its active trip count on the error payload', async () => {
    const { updateSubscriptionPlan, SubscriptionPlanError } = await importService();

    state.planActiveTrips = 5;
    state.activeSubscriptions = [
      { organization_id: 'org-a', organization: { id: 'org-a', company_name: 'Org A' } },
    ];
    state.tripCountsByOrg = { 'org-a': 4 };

    let caughtError: unknown;
    try {
      await updateSubscriptionPlan({
        planId: 'plan-1',
        authUserId: 'admin-1',
        updateData: { active_trips: 3 },
      });
    } catch (error) {
      caughtError = error;
    }

    expect(caughtError).toBeInstanceOf(SubscriptionPlanError);
    const planError = caughtError as InstanceType<typeof SubscriptionPlanError>;
    expect(planError.statusCode).toBe(HTTP_FORBIDDEN);
    expect(planError.payload?.conflictingOrganizations).toEqual([
      { organizationId: 'org-a', company_name: 'Org A', actieveReizen: 4 },
    ]);
  });

  it('allows the update when no organisation exceeds the new limit', async () => {
    const { updateSubscriptionPlan } = await importService();

    state.planActiveTrips = 5;
    state.activeSubscriptions = [
      { organization_id: 'org-a', organization: { id: 'org-a', company_name: 'Org A' } },
    ];
    state.tripCountsByOrg = { 'org-a': 2 };

    await expect(
      updateSubscriptionPlan({
        planId: 'plan-1',
        authUserId: 'admin-1',
        updateData: { active_trips: 3 },
      }),
    ).resolves.toBeDefined();
  });

  it('bypasses the guard when the current limit is unlimited (-1)', async () => {
    const { updateSubscriptionPlan } = await importService();

    state.planActiveTrips = UNLIMITED;
    state.activeSubscriptions = [
      { organization_id: 'org-a', organization: { id: 'org-a', company_name: 'Org A' } },
    ];
    state.tripCountsByOrg = { 'org-a': 999 };

    await expect(
      updateSubscriptionPlan({
        planId: 'plan-1',
        authUserId: 'admin-1',
        updateData: { active_trips: 3 },
      }),
    ).resolves.toBeDefined();
  });

  it('rejects a non-admin caller before touching the plan', async () => {
    state.usersRole = ['organizer'];

    const { updateSubscriptionPlan, SubscriptionPlanError } = await importService();

    await expect(
      updateSubscriptionPlan({
        planId: 'plan-1',
        authUserId: 'auth-organizer',
        updateData: { active_trips: 2 },
      }),
    ).rejects.toMatchObject(new SubscriptionPlanError('Forbidden', HTTP_FORBIDDEN));
  });
});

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

  it('allows an admin to request limits for any organization', async () => {
    state.usersRole = ['admin'];
    state.usersOrganizationId = null;
    state.limitsSubscriptions = [
      {
        plan_id: 'plan-1',
        status: 'active',
        subscription_plans: { organizers: 10, active_trips: UNLIMITED },
      },
    ];

    const { getSubscriptionLimits } = await importService();
    const limits = await getSubscriptionLimits({
      authUserId: 'auth-admin',
      requestedOrganizationId: 'org-b',
    });

    expect(limits).toEqual({ maxOrganizers: 10, maxActieveReizen: UNLIMITED });
  });
});
