import { beforeEach, describe, expect, it, vi } from 'vitest';

// The result pages must not show a booking from its bare id: a completion
// token, an internal payment id or a Stripe session of that very booking is
// required (card #396).

const BOOKING = { id: '11111111-1111-4111-8111-111111111111', organization_id: 'org-1' };
const PAYMENT_ID = '22222222-2222-4222-8222-222222222222';

let rowsByTable: Record<string, unknown>;
const retrieveMock = vi.fn();

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => {
      const builder: Record<string, unknown> = {};
      for (const method of ['select', 'eq', 'gt', 'limit']) {
        builder[method] = () => builder;
      }
      builder.maybeSingle = async () => ({ data: rowsByTable[table] ?? null, error: null });
      return builder;
    },
  }),
}));
vi.mock('@/lib/services/payments/stripe-checkout-adapter', () => ({
  getBookingStripeClient: () => ({ checkout: { sessions: { retrieve: retrieveMock } } }),
}));

const { buildBookingResultCookieValue } =
  await import('@/lib/services/booking/booking-result-cookie');
const { hasBookingResultAccess } = await import('@/lib/services/booking/booking-result-access');

describe('hasBookingResultAccess', () => {
  beforeEach(() => {
    rowsByTable = { organizations: { stripe_account_id: 'acct_1' } };
    retrieveMock.mockReset();
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test-secret');
  });

  it('refuses a bare booking id', async () => {
    expect(await hasBookingResultAccess(BOOKING, {})).toBe(false);
  });

  it('accepts a completion token of the booking', async () => {
    rowsByTable.booking_completion_tokens = { id: 't1' };
    expect(await hasBookingResultAccess(BOOKING, { token: 'abc' })).toBe(true);
  });

  it('refuses a completion token that is not of the booking', async () => {
    expect(await hasBookingResultAccess(BOOKING, { token: 'abc' })).toBe(false);
  });

  it('accepts a payment id of the booking', async () => {
    rowsByTable.booking_payments = { id: PAYMENT_ID };
    expect(await hasBookingResultAccess(BOOKING, { paymentId: PAYMENT_ID })).toBe(true);
  });

  it('refuses a payment id that is not a uuid', async () => {
    rowsByTable.booking_payments = { id: 'x' };
    expect(await hasBookingResultAccess(BOOKING, { paymentId: 'not-a-uuid' })).toBe(false);
  });

  it('accepts a Stripe session whose metadata names the booking', async () => {
    retrieveMock.mockResolvedValue({ metadata: { booking_id: BOOKING.id } });
    expect(await hasBookingResultAccess(BOOKING, { sessionId: 'cs_1' })).toBe(true);
    expect(retrieveMock).toHaveBeenCalledWith('cs_1', {}, { stripeAccount: 'acct_1' });
  });

  it('refuses a Stripe session of another booking', async () => {
    retrieveMock.mockResolvedValue({ metadata: { booking_id: 'other' } });
    expect(await hasBookingResultAccess(BOOKING, { sessionId: 'cs_1' })).toBe(false);
  });

  it('refuses when Stripe does not know the session', async () => {
    retrieveMock.mockRejectedValue(new Error('No such checkout.session'));
    expect(await hasBookingResultAccess(BOOKING, { sessionId: 'cs_x' })).toBe(false);
  });

  it('refuses a session when the organization has no Stripe account', async () => {
    rowsByTable.organizations = { stripe_account_id: null };
    expect(await hasBookingResultAccess(BOOKING, { sessionId: 'cs_1' })).toBe(false);
    expect(retrieveMock).not.toHaveBeenCalled();
  });

  it('accepts the signed cookie of the booking', async () => {
    const cookie = buildBookingResultCookieValue(BOOKING.id);
    expect(await hasBookingResultAccess(BOOKING, { cookie })).toBe(true);
  });

  it('refuses the signed cookie of another booking', async () => {
    const cookie = buildBookingResultCookieValue('someone-else');
    expect(await hasBookingResultAccess(BOOKING, { cookie })).toBe(false);
  });

  it('refuses a forged cookie', async () => {
    expect(await hasBookingResultAccess(BOOKING, { cookie: `${BOOKING.id}.deadbeef` })).toBe(false);
  });
});
