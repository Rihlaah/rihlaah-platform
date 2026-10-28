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

const legacyExpire = vi.hoisted(() => vi.fn());

vi.mock('stripe', () => ({
  default: class MockStripe {
    checkout = { sessions: stripeMocks };
  },
}));
vi.mock('@/lib/services/booking/stripe-session/stored-stripe-sessions', () => store);
vi.mock('@/lib/services/booking/expire-open-checkout', () => ({
  expireOpenStripeCheckouts: legacyExpire,
}));

const NOW_SECONDS = Math.floor(Date.now() / 1000);
const ONE_HOUR_SECONDS = 3600;
const DEPOSIT_CENTS = 30_000;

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
    expect(legacyExpire).toHaveBeenCalled();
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
});
