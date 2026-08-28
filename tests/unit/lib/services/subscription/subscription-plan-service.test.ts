import { beforeEach, describe, expect, it, vi } from 'vitest';

const HTTP_FORBIDDEN = 403;

// ── Admin Supabase client fake ───────────────────────────────────────────────
// updateSubscriptionPlan() reads/writes through getSupabaseAdmin() across four
// tables (users, subscription_plans, organization_subscriptions, trips). Each
// table gets its own tiny query-chain fake driven by mutable `state`.

interface ActiveSubscriptionFixture {
  organization_id: string;
  organization: { id: string; company_name: string };
}

interface MockState {
  usersRole: string[];
  planActiveTrips: number;
  activeSubscriptions: ActiveSubscriptionFixture[];
  tripCountsByOrg: Record<string, number>;
}

const state: MockState = {
  usersRole: ['admin'],
  planActiveTrips: 5,
  activeSubscriptions: [],
  tripCountsByOrg: {},
};

function resetState(): void {
  state.usersRole = ['admin'];
  state.planActiveTrips = 5;
  state.activeSubscriptions = [];
  state.tripCountsByOrg = {};
}

function buildAdminMock() {
  return {
    from: (table: string) => {
      if (table === 'users') {
        return {
          select: () => ({
            eq: () => ({
              single: async () => ({ data: { role: state.usersRole }, error: null }),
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
        return {
          select: () => ({
            eq: () => ({
              eq: async () => ({ data: state.activeSubscriptions, error: null }),
            }),
          }),
        };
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

describe('TC-ADMIN-02: updateSubscriptionPlan trip-limit reduction guard', () => {
  it('blocks the update with TRIP_LIMIT_REDUCTION_BLOCKED when an organisation exceeds the new limit', async () => {
    const { updateSubscriptionPlan } =
      await import('@/lib/services/subscription/subscription-plan-service');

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
    const { updateSubscriptionPlan, SubscriptionPlanError } =
      await import('@/lib/services/subscription/subscription-plan-service');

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
    const { updateSubscriptionPlan } =
      await import('@/lib/services/subscription/subscription-plan-service');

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
    const { updateSubscriptionPlan } =
      await import('@/lib/services/subscription/subscription-plan-service');

    state.planActiveTrips = -1;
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
});
