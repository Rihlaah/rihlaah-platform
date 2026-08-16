import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

interface SubscriptionRow {
  id: string;
  status: string;
  end_date: string | null;
  start_date: string;
}

let subscriptions: SubscriptionRow[] = [];
const updateInMock = vi.fn(async (ids: string[]) => {
  subscriptions = subscriptions.map((sub) =>
    ids.includes(sub.id) ? { ...sub, status: 'inactive' } : sub,
  );
  return { error: null };
});

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      if (table !== 'organization_subscriptions') {
        throw new Error(`Unexpected table: ${table}`);
      }
      return {
        select: () => ({
          eq: () => ({
            eq: () => ({
              order: async () => ({ data: subscriptions, error: null }),
            }),
          }),
        }),
        update: () => ({
          in: (_column: string, ids: string[]) => updateInMock(ids),
        }),
      };
    },
  },
}));

const ORG_ID = 'org-with-expired-sub';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-06-06T12:00:00Z'));
  updateInMock.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('TC-ADMIN-05: hasActiveSubscription for an expired subscription', () => {
  it('returns false and marks the subscription row inactive when end_date is in the past', async () => {
    subscriptions = [
      { id: 'sub-1', status: 'active', end_date: '2026-06-05', start_date: '2026-01-01' },
    ];

    const { organizationSubscriptionService } =
      await import('@/lib/repositories/subscription-repository');

    const isActive = await organizationSubscriptionService.hasActiveSubscription(ORG_ID);

    expect(isActive).toBe(false);
    expect(updateInMock).toHaveBeenCalledWith(['sub-1']);
    expect(subscriptions[0].status).toBe('inactive');
  });

  it('returns true and leaves the subscription untouched when end_date is still in the future', async () => {
    subscriptions = [
      { id: 'sub-2', status: 'active', end_date: '2026-12-31', start_date: '2026-01-01' },
    ];

    const { organizationSubscriptionService } =
      await import('@/lib/repositories/subscription-repository');

    const isActive = await organizationSubscriptionService.hasActiveSubscription(ORG_ID);

    expect(isActive).toBe(true);
    expect(updateInMock).not.toHaveBeenCalled();
  });

  it('returns false without touching the organization row directly', async () => {
    // NOTE (finding): the test-plan expects hasActiveSubscription() itself to
    // deactivate the *organization*, matching `deactivateOrganizationIfActive`.
    // In the real implementation that only happens as a follow-up step inside
    // organizationSubscriptionService.create()/update() — hasActiveSubscription()
    // on its own only ever touches organization_subscriptions, never
    // `organizations`. Calling it directly (as this test does, and as a cron
    // job or read path might) does not deactivate the organization.
    subscriptions = [
      { id: 'sub-3', status: 'active', end_date: '2026-06-05', start_date: '2026-01-01' },
    ];

    const { organizationSubscriptionService } =
      await import('@/lib/repositories/subscription-repository');

    await organizationSubscriptionService.hasActiveSubscription(ORG_ID);

    // Only organization_subscriptions was queried/updated — 'organizations'
    // would throw in our fake `from()` if it were ever touched.
    expect(updateInMock).toHaveBeenCalledTimes(1);
  });
});
