import { beforeEach, describe, expect, it, vi } from 'vitest';

process.env.STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || 'sk_test_unit';

const stripeMocks = vi.hoisted(() => ({
  create: vi.fn(),
  retrieve: vi.fn(),
  expire: vi.fn(),
}));

const store = vi.hoisted(() => ({
  fetchInitiatedStripeSessions: vi.fn(),
  initiateStripePayment: vi.fn(),
  attachStripeSession: vi.fn(),
  markStripeSessionRowExpired: vi.fn(),
  discardInitiatedRow: vi.fn(),
}));

const sweep = vi.hoisted(() => vi.fn());

vi.mock('stripe', () => ({
  default: class MockStripe {
    checkout = { sessions: stripeMocks };
  },
}));
vi.mock('@/lib/services/booking/stripe-session/stored-stripe-sessions', () => store);
vi.mock('@/lib/services/booking/expire-open-checkout', () => ({
  expireOpenSessionsOfBooking: sweep,
}));

const NOW_SECONDS = Math.floor(Date.now() / 1000);
const ONE_HOUR_SECONDS = 3600;
const DEPOSIT_CENTS = 30_000;
const HTTP_TOO_MANY_REQUESTS = 429;
const HTTP_SERVER_ERROR = 500;

function input(paymentAmount = 1000) {
  return {
    booking: {
      id: 'bk-1',
      booking_number: 'BK-1',
      organization_id: 'org-1',
      payment_provider: 'ideal',
    },
    organization: { stripe_account_id: 'acct_1', company_name: 'Org' },
    paymentAmount,
    customerEmail: null,
    returnBaseUrl: 'https://book.example',
    paymentMethod: 'full',
    completionToken: null,
    bookingCreatedAt: '2026-10-27T10:00:00Z',
  };
}

function storedRow(id: string, sessionId: string) {
  return { id, stripe_checkout_session_id: sessionId, payment_type: 'full' };
}

function openSession(url: string, amount = 100_000) {
  return { status: 'open', url, expires_at: NOW_SECONDS + ONE_HOUR_SECONDS, amount_total: amount };
}

async function run(paymentAmount?: number) {
  const { runStripeBookingCheckout } =
    await import('@/lib/services/booking/stripe-session/stripe-booking-checkout');
  return runStripeBookingCheckout(input(paymentAmount));
}

beforeEach(() => {
  vi.clearAllMocks();
  store.fetchInitiatedStripeSessions.mockResolvedValue([]);
  store.initiateStripePayment.mockResolvedValue('pay-new');
  sweep.mockResolvedValue(undefined);
  stripeMocks.create.mockResolvedValue({ id: 'cs_new', url: 'https://stripe/new' });
});

describe('runStripeBookingCheckout (card #439)', () => {
  it('stores a new session on the initiated payment row', async () => {
    const result = await run();

    expect(result).toEqual({ url: 'https://stripe/new', session_id: 'cs_new' });
    expect(store.initiateStripePayment).toHaveBeenCalledWith({
      bookingId: 'bk-1',
      amount: 1000,
      paymentType: 'full',
    });
    expect(store.attachStripeSession).toHaveBeenCalledWith('pay-new', 'cs_new');
  });

  it('reuses the stored open session on the next POST', async () => {
    store.fetchInitiatedStripeSessions.mockResolvedValue([storedRow('pay-1', 'cs_old')]);
    stripeMocks.retrieve.mockResolvedValue(openSession('https://stripe/old'));

    const result = await run();

    expect(result).toEqual({ url: 'https://stripe/old', session_id: 'cs_old' });
    expect(stripeMocks.create).not.toHaveBeenCalled();
    expect(stripeMocks.expire).not.toHaveBeenCalled();
  });

  it('expires a stored session for another amount and creates a new one', async () => {
    store.fetchInitiatedStripeSessions.mockResolvedValue([storedRow('pay-1', 'cs_old')]);
    stripeMocks.retrieve.mockResolvedValue(openSession('https://stripe/old', DEPOSIT_CENTS));

    const result = await run();

    expect(stripeMocks.expire).toHaveBeenCalledWith('cs_old', {}, { stripeAccount: 'acct_1' });
    expect(store.markStripeSessionRowExpired).toHaveBeenCalledWith('pay-1');
    expect(sweep).toHaveBeenCalledWith(
      { organizationId: 'org-1', bookingId: 'bk-1', createdAt: '2026-10-27T10:00:00Z' },
      'acct_1',
    );
    expect(result.session_id).toBe('cs_new');
  });

  it('keeps one open session: older open sessions are expired when one is reused', async () => {
    store.fetchInitiatedStripeSessions.mockResolvedValue([
      storedRow('pay-2', 'cs_newer'),
      storedRow('pay-1', 'cs_older'),
    ]);
    stripeMocks.retrieve.mockImplementation(async (id: string) =>
      openSession(`https://stripe/${id}`),
    );

    const result = await run();

    expect(result.session_id).toBe('cs_newer');
    expect(stripeMocks.expire).toHaveBeenCalledTimes(1);
    expect(stripeMocks.expire).toHaveBeenCalledWith('cs_older', {}, { stripeAccount: 'acct_1' });
  });

  it('refuses a new session when the stored one is already completed', async () => {
    store.fetchInitiatedStripeSessions.mockResolvedValue([storedRow('pay-1', 'cs_paid')]);
    stripeMocks.retrieve.mockResolvedValue({ ...openSession('u'), status: 'complete' });

    await expect(run()).rejects.toMatchObject({ code: 'PAYMENT_ALREADY_COMPLETED' });
    expect(stripeMocks.create).not.toHaveBeenCalled();
  });

  it('does not create a second session when the open one cannot be expired', async () => {
    store.fetchInitiatedStripeSessions.mockResolvedValue([storedRow('pay-1', 'cs_old')]);
    stripeMocks.retrieve.mockResolvedValue(openSession('u', DEPOSIT_CENTS));
    stripeMocks.expire.mockRejectedValue(new Error('stripe down'));

    await expect(run()).rejects.toThrow('stripe down');
    expect(stripeMocks.create).not.toHaveBeenCalled();
  });

  it('discards the initiated row when Stripe refuses the new session', async () => {
    stripeMocks.create.mockRejectedValue(new Error('stripe refused'));

    await expect(run()).rejects.toThrow('stripe refused');
    expect(store.discardInitiatedRow).toHaveBeenCalledWith('pay-new');
  });

  // UC-CHAOS-031: five parallel calls, one session.
  it('refuses with CHECKOUT_IN_PROGRESS when a parallel call claimed the booking first', async () => {
    const { CheckoutConflictError } =
      await import('@/lib/services/booking/stripe-session/checkout-conflict-error');
    store.initiateStripePayment.mockRejectedValue(
      new CheckoutConflictError('CHECKOUT_IN_PROGRESS'),
    );

    await expect(run()).rejects.toMatchObject({ code: 'CHECKOUT_IN_PROGRESS' });
    expect(store.discardInitiatedRow).not.toHaveBeenCalled();
    expect(sweep).not.toHaveBeenCalled();
    expect(stripeMocks.create).not.toHaveBeenCalled();
  });

  // UC-CHAOS-011/013: no new session while an older one might still be open.
  it('starts no session when the sweep of open sessions fails', async () => {
    sweep.mockRejectedValue(stripeError('StripeRateLimitError', HTTP_TOO_MANY_REQUESTS));

    await expect(run()).rejects.toMatchObject({ name: 'BookingUpstreamError' });
    expect(stripeMocks.create).not.toHaveBeenCalled();
    expect(store.discardInitiatedRow).toHaveBeenCalledWith('pay-new');
  });

  it('answers a Stripe timeout on create as a temporary provider failure', async () => {
    stripeMocks.create.mockRejectedValue(stripeError('StripeConnectionError'));

    await expect(run()).rejects.toMatchObject({ name: 'BookingUpstreamError' });
    expect(store.discardInitiatedRow).toHaveBeenCalledWith('pay-new');
  });

  it('tells the booker in Dutch to try the payment again, without Stripe text', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    stripeMocks.create.mockRejectedValue(
      stripeError('StripeRateLimitError', HTTP_TOO_MANY_REQUESTS),
    );

    const error: Error = await run().then(
      () => new Error('the checkout did not fail'),
      (caught: unknown) => caught as Error,
    );

    expect(error.message).toMatch(/betaling|betalen/i);
    expect(error.message).toMatch(/probeer|opnieuw/i);
    expect(error.message).not.toMatch(/stripe/i);
  });

  it('answers a Stripe 5xx on create as a temporary provider failure', async () => {
    stripeMocks.create.mockRejectedValue(stripeError('StripeAPIError', HTTP_SERVER_ERROR));

    await expect(run()).rejects.toMatchObject({ name: 'BookingUpstreamError' });
  });
});

// UC-CHAOS-031: a late call read the stored sessions (none yet), then claimed
// the booking after the first call had attached its session. The stored
// sessions are read again after the claim and the open one is reused.
describe('runStripeBookingCheckout after the claim (UC-CHAOS-031)', () => {
  const SESSION_STORED_DURING_CLAIM = [storedRow('pay-first', 'cs_first')];

  beforeEach(() => {
    stripeMocks.expire.mockResolvedValue(undefined);
  });

  // The first call attached its session while this call was claiming: reads
  // before the claim find nothing, reads after it find the session.
  function sessionAppearsAfterTheClaim() {
    store.fetchInitiatedStripeSessions.mockImplementation(async () =>
      store.initiateStripePayment.mock.calls.length > 0 ? SESSION_STORED_DURING_CLAIM : [],
    );
  }

  it('reuses the session stored while the claim ran and creates none', async () => {
    sessionAppearsAfterTheClaim();
    stripeMocks.retrieve.mockResolvedValue(openSession('https://stripe/first'));

    const result = await run();

    expect(result).toEqual({ url: 'https://stripe/first', session_id: 'cs_first' });
    expect(stripeMocks.create).not.toHaveBeenCalled();
    expect(sweep).not.toHaveBeenCalled();
    expect(store.attachStripeSession).not.toHaveBeenCalled();
  });

  it('discards the row of the late call, so one open payment row is left', async () => {
    sessionAppearsAfterTheClaim();
    stripeMocks.retrieve.mockResolvedValue(openSession('https://stripe/first'));

    await run();

    expect(store.discardInitiatedRow).toHaveBeenCalledTimes(1);
    expect(store.discardInitiatedRow).toHaveBeenCalledWith('pay-new');
  });

  it('reads the stored sessions of the booking before and after the claim', async () => {
    sessionAppearsAfterTheClaim();
    stripeMocks.retrieve.mockResolvedValue(openSession('https://stripe/first'));

    await run();

    expect(store.fetchInitiatedStripeSessions).toHaveBeenCalledTimes(2);
    expect(store.fetchInitiatedStripeSessions).toHaveBeenNthCalledWith(1, 'bk-1');
    expect(store.fetchInitiatedStripeSessions).toHaveBeenNthCalledWith(2, 'bk-1');
    expect(store.fetchInitiatedStripeSessions.mock.invocationCallOrder[1]).toBeGreaterThan(
      store.initiateStripePayment.mock.invocationCallOrder[0],
    );
  });

  it('expires the session stored during the claim when its amount changed', async () => {
    sessionAppearsAfterTheClaim();
    stripeMocks.retrieve.mockResolvedValue(openSession('https://stripe/first', DEPOSIT_CENTS));

    const result = await run();

    expect(stripeMocks.expire).toHaveBeenCalledWith('cs_first', {}, { stripeAccount: 'acct_1' });
    expect(store.markStripeSessionRowExpired).toHaveBeenCalledWith('pay-first');
    expect(store.discardInitiatedRow).not.toHaveBeenCalled();
    expect(result).toEqual({ url: 'https://stripe/new', session_id: 'cs_new' });
    expect(store.attachStripeSession).toHaveBeenCalledWith('pay-new', 'cs_new');
  });

  it('creates a new session when the session stored during the claim has expired', async () => {
    sessionAppearsAfterTheClaim();
    stripeMocks.retrieve.mockResolvedValue({ ...openSession('u'), status: 'expired' });

    const result = await run();

    expect(stripeMocks.expire).not.toHaveBeenCalled();
    expect(store.markStripeSessionRowExpired).toHaveBeenCalledWith('pay-first');
    expect(result.session_id).toBe('cs_new');
    expect(store.discardInitiatedRow).not.toHaveBeenCalled();
  });

  it('discards its row and refuses when the session stored during the claim is paid', async () => {
    sessionAppearsAfterTheClaim();
    stripeMocks.retrieve.mockResolvedValue({ ...openSession('u'), status: 'complete' });

    await expect(run()).rejects.toMatchObject({ code: 'PAYMENT_ALREADY_COMPLETED' });
    expect(store.discardInitiatedRow).toHaveBeenCalledWith('pay-new');
    expect(stripeMocks.create).not.toHaveBeenCalled();
  });

  it('does not claim or read again when the first read already has a reusable session', async () => {
    store.fetchInitiatedStripeSessions.mockResolvedValue([storedRow('pay-1', 'cs_old')]);
    stripeMocks.retrieve.mockResolvedValue(openSession('https://stripe/old'));

    await run();

    expect(store.fetchInitiatedStripeSessions).toHaveBeenCalledTimes(1);
    expect(store.initiateStripePayment).not.toHaveBeenCalled();
  });
});

function stripeError(type: string, statusCode?: number): Error {
  return Object.assign(new Error(`stripe ${type}`), { type, statusCode });
}
