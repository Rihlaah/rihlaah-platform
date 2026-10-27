import { beforeEach, describe, expect, it, vi } from 'vitest';

let storedRow: Record<string, unknown> = {};
const updateMock = vi.fn(() => ({ eq: async () => ({ error: null }) }));
const retrieveMock = vi.fn();

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ single: async () => ({ data: storedRow, error: null }) }) }),
      update: updateMock,
    }),
  }),
}));

vi.mock('stripe', () => ({
  default: vi.fn().mockImplementation(function StripeMock() {
    return { accounts: { retrieve: (...args: unknown[]) => retrieveMock(...args) } };
  }),
}));

async function refresh() {
  const { refreshStripeConnectionStatus } =
    await import('@/lib/services/stripe/stripe-status-service');
  return refreshStripeConnectionStatus('org-1');
}

beforeEach(() => {
  vi.clearAllMocks();
  storedRow = { stripe_account_id: 'acct_1' };
});

describe('refreshStripeConnectionStatus', () => {
  it('reports not-connected without calling Stripe', async () => {
    storedRow = { stripe_account_id: null };

    expect(await refresh()).toMatchObject({ state: 'not-connected' });
    expect(retrieveMock).not.toHaveBeenCalled();
  });

  it('reads and stores the flags when they were never stored', async () => {
    retrieveMock.mockResolvedValue({ charges_enabled: false, details_submitted: true });

    expect(await refresh()).toEqual({
      state: 'incomplete',
      chargesEnabled: false,
      detailsSubmitted: true,
    });
    expect(updateMock).toHaveBeenCalledWith({
      stripe_charges_enabled: false,
      stripe_details_submitted: true,
      stripe_capabilities_updated_at: expect.any(String),
    });
  });

  it('turns an unfinished connection ready once Stripe enables charges', async () => {
    storedRow = { stripe_account_id: 'acct_1', stripe_charges_enabled: false };
    retrieveMock.mockResolvedValue({ charges_enabled: true, details_submitted: true });

    expect((await refresh()).state).toBe('ready');
  });

  it('trusts stored flags of a ready connection without asking Stripe', async () => {
    storedRow = { stripe_account_id: 'acct_1', stripe_charges_enabled: true };

    expect((await refresh()).state).toBe('ready');
    expect(retrieveMock).not.toHaveBeenCalled();
  });
});
