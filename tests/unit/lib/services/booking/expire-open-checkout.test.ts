import { beforeEach, describe, expect, it, vi } from 'vitest';

const listMock = vi.fn();
const expireMock = vi.fn();
let stripeAccountId: string | null = 'acct_1';

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: { stripe_account_id: stripeAccountId } }),
        }),
      }),
    }),
  }),
}));
vi.mock('@/lib/services/payments/stripe-checkout-adapter', () => ({
  getBookingStripeClient: () => ({
    checkout: { sessions: { list: listMock, expire: expireMock } },
  }),
}));

const { expireOpenStripeCheckouts, expireOpenSessionsOfBooking } =
  await import('@/lib/services/booking/expire-open-checkout');

const BOOKING = { organizationId: 'org-1', bookingId: 'bk-old', createdAt: '2026-10-01T10:00:00Z' };

describe('expireOpenStripeCheckouts', () => {
  beforeEach(() => {
    stripeAccountId = 'acct_1';
    listMock.mockReset().mockResolvedValue({
      data: [
        { id: 'cs_mine', metadata: { booking_id: 'bk-old' } },
        { id: 'cs_other', metadata: { booking_id: 'bk-other' } },
      ],
    });
    expireMock.mockReset().mockResolvedValue({});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  it('expires only the open sessions that belong to the booking', async () => {
    await expireOpenStripeCheckouts([BOOKING]);

    expect(listMock).toHaveBeenCalledWith(
      { status: 'open', created: { gte: 1790848800 }, limit: 100 },
      { stripeAccount: 'acct_1' },
    );
    expect(expireMock).toHaveBeenCalledTimes(1);
    expect(expireMock).toHaveBeenCalledWith('cs_mine', {}, { stripeAccount: 'acct_1' });
  });

  it('does nothing for an organization without a Stripe account', async () => {
    stripeAccountId = null;

    await expireOpenStripeCheckouts([BOOKING]);

    expect(listMock).not.toHaveBeenCalled();
  });

  it('logs and carries on when Stripe fails', async () => {
    listMock.mockRejectedValue(new Error('stripe down'));

    await expect(expireOpenStripeCheckouts([BOOKING])).resolves.toBeUndefined();

    expect(console.warn).toHaveBeenCalledWith(
      '[booking/create] could not expire the open checkout session of the replaced booking',
      expect.objectContaining({ bookingId: 'bk-old', message: 'stripe down' }),
    );
  });
});

// UC-CHAOS-011/013: before a new session the checkout must know that no older
// one is open, so this sweep fails when Stripe does.
describe('expireOpenSessionsOfBooking', () => {
  beforeEach(() => {
    listMock.mockReset().mockResolvedValue({
      data: [{ id: 'cs_mine', metadata: { booking_id: 'bk-old' } }],
    });
    expireMock.mockReset().mockResolvedValue({});
  });

  it('expires the open sessions of the booking on the given account', async () => {
    await expireOpenSessionsOfBooking(BOOKING, 'acct_9');

    expect(expireMock).toHaveBeenCalledWith('cs_mine', {}, { stripeAccount: 'acct_9' });
  });

  it('throws when Stripe fails', async () => {
    listMock.mockRejectedValue(new Error('stripe down'));

    await expect(expireOpenSessionsOfBooking(BOOKING, 'acct_9')).rejects.toThrow('stripe down');
  });
});
