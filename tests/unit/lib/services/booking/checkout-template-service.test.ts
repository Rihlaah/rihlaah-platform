import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Shared by PublicBookingPage.tsx (the live booking flow) and the
// booking-failed/booking-success result pages (cards #269/#270) so the
// custom-checkout-template lookup — and its fail-open behavior when the
// column or row doesn't exist yet in an environment — lives in one place.
let settingsRow: { checkout_template?: string | null } | null;
let settingsError: { message: string } | null;

function makeQueryBuilder() {
  const builder = {
    select: () => builder,
    eq: () => builder,
    maybeSingle: () => Promise.resolve({ data: settingsRow, error: settingsError }),
  };
  return builder;
}

const fromMock = vi.fn(() => makeQueryBuilder());

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ from: fromMock }),
}));

beforeEach(() => {
  settingsRow = { checkout_template: 'demo-travel' };
  settingsError = null;
  fromMock.mockClear();
});

afterEach(() => {
  vi.clearAllMocks();
});

function importService() {
  return import('@/lib/services/booking/checkout-template-service');
}

describe('fetchCheckoutTemplate', () => {
  it('returns the stored checkout_template value', async () => {
    const { fetchCheckoutTemplate } = await importService();
    await expect(fetchCheckoutTemplate('org-1')).resolves.toBe('demo-travel');
  });

  it('falls back to "basic" when no settings row exists', async () => {
    settingsRow = null;
    const { fetchCheckoutTemplate } = await importService();
    await expect(fetchCheckoutTemplate('org-1')).resolves.toBe('basic');
  });

  it('falls back to "basic" when the column/table errors (fail-open)', async () => {
    settingsRow = null;
    settingsError = { message: 'column "checkout_template" does not exist' };
    const { fetchCheckoutTemplate } = await importService();
    await expect(fetchCheckoutTemplate('org-1')).resolves.toBe('basic');
  });

  it('falls back to "basic" when checkout_template is null on the row', async () => {
    settingsRow = { checkout_template: null };
    const { fetchCheckoutTemplate } = await importService();
    await expect(fetchCheckoutTemplate('org-1')).resolves.toBe('basic');
  });
});
