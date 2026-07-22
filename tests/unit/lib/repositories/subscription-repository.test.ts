import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { SubscriptionPlanFormData } from '@/lib/types';

// ── Browser Supabase client fake ─────────────────────────────────────────────
// subscriptionPlanService.create() writes through the browser client
// (`@/lib/supabase/client`), not the admin client. We only need to observe the
// payload handed to `.insert()`.

const insertMock = vi.fn((payload: Record<string, unknown>) => ({
  select: () => ({
    single: () => Promise.resolve({ data: { id: 'plan-1', ...payload }, error: null }),
  }),
}));

const fromMock = vi.fn((_table: string) => ({ insert: insertMock }));

vi.mock('@/lib/supabase/client', () => ({
  supabase: { from: (table: string) => fromMock(table) },
}));

beforeEach(() => {
  insertMock.mockClear();
  fromMock.mockClear();
});

async function importService() {
  return import('@/lib/repositories/subscription-repository');
}

function buildFormData(pricePerPax: number): SubscriptionPlanFormData {
  return {
    name: 'Gold',
    price: 100,
    price_per_pax: pricePerPax,
    organizers: 5,
    active_trips: 10,
    email_support: 'yes',
    support_24_7: true,
  };
}

const NON_ZERO_PRICE_PER_PAX = 6;

describe('subscriptionPlanService.create', () => {
  it('includes the given non-zero price_per_pax in the insert payload', async () => {
    const { subscriptionPlanService } = await importService();

    await subscriptionPlanService.create(buildFormData(NON_ZERO_PRICE_PER_PAX));

    expect(insertMock).toHaveBeenCalledWith(
      expect.objectContaining({ price_per_pax: NON_ZERO_PRICE_PER_PAX }),
    );
  });

  it('includes an explicit price_per_pax of 0 in the insert payload', async () => {
    const { subscriptionPlanService } = await importService();

    await subscriptionPlanService.create(buildFormData(0));

    expect(insertMock).toHaveBeenCalledWith(expect.objectContaining({ price_per_pax: 0 }));
  });
});
