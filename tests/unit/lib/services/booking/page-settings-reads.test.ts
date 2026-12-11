import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Load-gate PR 8 (P3.1): counts the organization_booking_settings reads one
// public page render makes (template + favicon + analytics for one org).

const TTL_MS = 60_000;
let settingsReads = 0;

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => {
      settingsReads += 1;
      const builder = {
        select: () => builder,
        eq: () => builder,
        maybeSingle: async () => ({ data: { checkout_template: 'basic' }, error: null }),
      };
      return builder;
    },
  }),
}));

async function renderPageSettings(organizationId: string) {
  const { fetchCheckoutTemplate } =
    await import('@/lib/services/booking/checkout-template-resolver');
  const { fetchOrgFavicon } = await import('@/lib/services/booking/fetch-org-favicon');
  const { fetchOrgAnalyticsConfig } = await import('@/lib/analytics/fetch-org-analytics-config');
  await Promise.all([
    fetchCheckoutTemplate(organizationId),
    fetchOrgFavicon(organizationId),
    fetchOrgAnalyticsConfig(organizationId),
  ]);
}

beforeEach(() => {
  settingsReads = 0;
  vi.resetModules();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('page-settings reads per public page render', () => {
  it('reads the settings row once for the first render', async () => {
    await renderPageSettings('org-1');

    expect(settingsReads).toBe(1);
  });

  it('reads nothing for a second render within 60 s', async () => {
    vi.useFakeTimers();
    await renderPageSettings('org-1');
    vi.advanceTimersByTime(TTL_MS - 1);

    await renderPageSettings('org-1');

    expect(settingsReads).toBe(1);
  });

  it('reads the settings row again for a render after 60 s', async () => {
    vi.useFakeTimers();
    await renderPageSettings('org-1');
    vi.advanceTimersByTime(TTL_MS);

    await renderPageSettings('org-1');

    expect(settingsReads).toBe(2);
  });
});
