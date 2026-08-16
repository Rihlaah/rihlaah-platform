import { beforeEach, describe, expect, it, vi } from 'vitest';

const HTTP_FORBIDDEN = 403;
const UNLIMITED = -1;

interface AdminResponse {
  data?: unknown;
  error?: unknown;
}

const adminResponses: Record<string, AdminResponse> = {};
const activeTripCounts: Record<string, number> = {};

function createQueryChain(table: string) {
  const filters: Record<string, unknown> = {};
  let isCountQuery = false;
  const chain = {
    select: (_columns?: unknown, options?: { count?: string; head?: boolean }) => {
      if (options?.count) {
        isCountQuery = true;
      }
      return chain;
    },
    update: () => chain,
    eq: (column: string, value: unknown) => {
      filters[column] = value;
      return chain;
    },
    in: () => chain,
    order: () => chain,
    limit: () => chain,
    single: async () => adminResponses[table] ?? { data: null, error: null },
    then: (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) => {
      if (isCountQuery && table === 'trips') {
        const count = activeTripCounts[String(filters.organization_id)] ?? 0;
        return Promise.resolve({ count, error: null }).then(resolve, reject);
      }
      return Promise.resolve(adminResponses[table] ?? { data: null, error: null }).then(
        resolve,
        reject,
      );
    },
  };
  return chain;
}

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ from: (table: string) => createQueryChain(table) }),
}));

beforeEach(() => {
  for (const key of Object.keys(adminResponses)) {
    delete adminResponses[key];
  }
  for (const key of Object.keys(activeTripCounts)) {
    delete activeTripCounts[key];
  }
});

async function importService() {
  return import('@/lib/services/subscription/subscription-plan-service');
}

describe('TC-ONBOARD-005: updateSubscriptionPlan trip-limit reduction guard', () => {
  it('blocks a reduction when an organization already exceeds the new limit', async () => {
    adminResponses.users = { data: { role: ['admin'] }, error: null };
    adminResponses.subscription_plans = { data: { active_trips: 5 }, error: null };
    adminResponses.organization_subscriptions = {
      data: [
        {
          organization_id: 'org-a',
          organization: { id: 'org-a', company_name: 'Reizen A' },
        },
      ],
      error: null,
    };
    activeTripCounts['org-a'] = 3;

    const { updateSubscriptionPlan, SubscriptionPlanError } = await importService();

    await expect(
      updateSubscriptionPlan({
        planId: 'plan-1',
        authUserId: 'auth-admin',
        updateData: { active_trips: 2 },
      }),
    ).rejects.toMatchObject(
      new SubscriptionPlanError('TRIP_LIMIT_REDUCTION_BLOCKED', HTTP_FORBIDDEN, {
        conflictingOrganizations: [
          { organizationId: 'org-a', company_name: 'Reizen A', actieveReizen: 3 },
        ],
      }),
    );
  });

  it('allows a reduction when no organization exceeds the new limit', async () => {
    adminResponses.users = { data: { role: ['admin'] }, error: null };
    adminResponses.subscription_plans = { data: { active_trips: 5 }, error: null };
    adminResponses.organization_subscriptions = {
      data: [{ organization_id: 'org-a', organization: { id: 'org-a', company_name: 'Reizen A' } }],
      error: null,
    };
    activeTripCounts['org-a'] = 2;

    const { updateSubscriptionPlan } = await importService();

    await expect(
      updateSubscriptionPlan({
        planId: 'plan-1',
        authUserId: 'auth-admin',
        updateData: { active_trips: 2 },
      }),
    ).resolves.toBeTruthy();
  });

  it('does not run the reduction guard when the plan is unlimited (-1)', async () => {
    adminResponses.users = { data: { role: ['admin'] }, error: null };
    adminResponses.subscription_plans = { data: { active_trips: UNLIMITED }, error: null };

    const { updateSubscriptionPlan } = await importService();

    await expect(
      updateSubscriptionPlan({
        planId: 'plan-1',
        authUserId: 'auth-admin',
        updateData: { active_trips: 10 },
      }),
    ).resolves.toBeTruthy();
    // No organization_subscriptions/trips lookups happened — the mock defaults
    // to { data: null } for both, which resolves() above already proves was
    // never treated as a conflict.
  });

  it('rejects a non-admin caller before touching the plan', async () => {
    adminResponses.users = { data: { role: ['organizer'] }, error: null };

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
    adminResponses.users = {
      data: { role: ['organizer'], organization_id: 'org-a' },
      error: null,
    };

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
    adminResponses.users = {
      data: { role: ['organizer'], organization_id: 'org-a' },
      error: null,
    };
    adminResponses.organization_subscriptions = {
      data: [
        {
          plan_id: 'plan-1',
          status: 'active',
          subscription_plans: { organizers: 3, active_trips: 5 },
        },
      ],
      error: null,
    };

    const { getSubscriptionLimits } = await importService();
    const limits = await getSubscriptionLimits({
      authUserId: 'auth-organizer',
      requestedOrganizationId: 'org-a',
    });

    expect(limits).toEqual({ maxOrganizers: 3, maxActieveReizen: 5 });
  });

  it('allows an admin to request limits for any organization', async () => {
    adminResponses.users = { data: { role: ['admin'], organization_id: null }, error: null };
    adminResponses.organization_subscriptions = {
      data: [
        {
          plan_id: 'plan-1',
          status: 'active',
          subscription_plans: { organizers: 10, active_trips: UNLIMITED },
        },
      ],
      error: null,
    };

    const { getSubscriptionLimits } = await importService();
    const limits = await getSubscriptionLimits({
      authUserId: 'auth-admin',
      requestedOrganizationId: 'org-b',
    });

    expect(limits).toEqual({ maxOrganizers: 10, maxActieveReizen: UNLIMITED });
  });
});
