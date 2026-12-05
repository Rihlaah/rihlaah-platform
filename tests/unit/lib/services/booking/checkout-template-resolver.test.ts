import { afterEach, describe, expect, it, vi } from 'vitest';

function mockOrgBookingSettings(result: { data: unknown; error: unknown }) {
  vi.doMock('@/lib/supabase/admin', () => ({
    getSupabaseAdmin: () => ({
      from: (table: string) => {
        if (table !== 'organization_booking_settings') {
          throw new Error(`Unexpected table: ${table}`);
        }
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => result,
            }),
          }),
        };
      },
    }),
  }));
}

afterEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
});

describe('fetchCheckoutTemplate', () => {
  it('returns the stored checkout_template value', async () => {
    mockOrgBookingSettings({ data: { checkout_template: 'celebrity-holidays-hajj' }, error: null });

    const { fetchCheckoutTemplate } =
      await import('@/lib/services/booking/checkout-template-resolver');

    await expect(fetchCheckoutTemplate('org-1')).resolves.toBe('celebrity-holidays-hajj');
  });

  it('falls open to "basic" when the row is missing', async () => {
    mockOrgBookingSettings({ data: null, error: null });

    const { fetchCheckoutTemplate } =
      await import('@/lib/services/booking/checkout-template-resolver');

    await expect(fetchCheckoutTemplate('org-1')).resolves.toBe('basic');
  });

  it('falls open to "basic" when the query errors (e.g. migration not applied yet)', async () => {
    mockOrgBookingSettings({ data: null, error: { message: 'relation does not exist' } });

    const { fetchCheckoutTemplate } =
      await import('@/lib/services/booking/checkout-template-resolver');

    await expect(fetchCheckoutTemplate('org-1')).resolves.toBe('basic');
  });

  it('falls open to "basic" when checkout_template is null on the row', async () => {
    mockOrgBookingSettings({ data: { checkout_template: null }, error: null });

    const { fetchCheckoutTemplate } =
      await import('@/lib/services/booking/checkout-template-resolver');

    await expect(fetchCheckoutTemplate('org-1')).resolves.toBe('basic');
  });
});
