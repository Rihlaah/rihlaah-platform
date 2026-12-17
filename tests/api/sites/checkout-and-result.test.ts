// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createFakeDb, type FakeDb, fakeSupabaseClient } from './fake-site-db';
import { ORG_ID, segment, SITE_ID, siteRequest, siteTables } from './site-fixtures';

// Card #756: checkout and result only work on a booking of the key's
// organization; checkout returns to an origin of the site; result needs one
// of the result proofs and mails a cash confirmation exactly once.

const BOOKING_ID = '99999999-9999-4999-8999-999999999999';
const PAYMENT_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

const mocks = vi.hoisted(() => ({
  db: null as FakeDb | null,
  consumeSharedRateLimit: vi.fn(),
  sendAlert: vi.fn(),
  isBookingOfOrganization: vi.fn(),
  findResultBooking: vi.fn(),
  findResultTrip: vi.fn(),
  findLatestCompletionToken: vi.fn(),
  processCheckout: vi.fn(),
  fetchBookingBalance: vi.fn(),
  fetchTravelerCount: vi.fn(),
  claimPurchaseEventIfDue: vi.fn(),
  sendBookingConfirmation: vi.fn(),
}));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => fakeSupabaseClient(mocks.db!),
}));
vi.mock('@/lib/helpers/shared-rate-limit', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  consumeSharedRateLimit: mocks.consumeSharedRateLimit,
}));
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: mocks.sendAlert }));
vi.mock('@/lib/repositories/sites/site-booking-repository', () => ({
  isBookingOfOrganization: mocks.isBookingOfOrganization,
  findResultBooking: mocks.findResultBooking,
  findResultTrip: mocks.findResultTrip,
  findLatestCompletionToken: mocks.findLatestCompletionToken,
}));
vi.mock('@/lib/services/booking/booking-checkout-service', () => ({
  processCheckout: mocks.processCheckout,
}));
vi.mock('@/lib/services/booking/booking-balance-service', () => ({
  fetchBookingBalance: mocks.fetchBookingBalance,
}));
vi.mock('@/lib/services/booking/booking-traveler-count', () => ({
  fetchTravelerCount: mocks.fetchTravelerCount,
}));
vi.mock('@/lib/services/booking/purchase-event-claim', () => ({
  claimPurchaseEventIfDue: mocks.claimPurchaseEventIfDue,
}));
vi.mock('@/lib/services/internal/internal-booking-confirmation-service', () => ({
  sendBookingConfirmation: mocks.sendBookingConfirmation,
}));

const { POST: checkoutRoute } =
  await import('@/app/api/sites/v1/bookings/[bookingId]/checkout/route');
const { GET: resultRoute } = await import('@/app/api/sites/v1/bookings/[bookingId]/result/route');
const { buildBookingResultCookieValue } =
  await import('@/lib/services/booking/booking-result-cookie');

function checkout(body: unknown, bookingId = BOOKING_ID) {
  return checkoutRoute(
    siteRequest(`/bookings/${bookingId}/checkout`, { method: 'POST', body }),
    segment({ bookingId }),
  );
}

function result(query: string, bookingId = BOOKING_ID) {
  return resultRoute(siteRequest(`/bookings/${bookingId}/result?${query}`), segment({ bookingId }));
}

function resultBooking(overrides: Record<string, unknown> = {}) {
  return {
    id: BOOKING_ID,
    booking_number: 'B-1001',
    organization_id: ORG_ID,
    trip_id: 'trip-1',
    pilgrims_count: 2,
    total_amount: 3000,
    deposit_amount: 750,
    payment_method: 'deposit',
    payment_provider: 'ideal',
    payment_status: 'deposit_paid',
    booking_status: 'confirmed',
    ...overrides,
  };
}

beforeEach(() => {
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test-signing-secret');
  mocks.db = createFakeDb({
    ...siteTables(),
    booking_completion_tokens: [
      { booking_id: BOOKING_ID, token: 'tok-1', expires_at: '2999-01-01T00:00:00Z', id: 't1' },
    ],
    booking_payments: [{ id: PAYMENT_ID, booking_id: BOOKING_ID }],
  });
  for (const mock of Object.values(mocks)) {
    if (typeof mock === 'function') {
      mock.mockReset();
    }
  }
  mocks.consumeSharedRateLimit.mockResolvedValue({ allowed: true, retryAfterSeconds: 0 });
  mocks.isBookingOfOrganization.mockResolvedValue(true);
  mocks.processCheckout.mockResolvedValue({ url: 'https://pay.test/s/1', session_id: 'cs_1' });
  mocks.findResultBooking.mockResolvedValue(resultBooking());
  mocks.findResultTrip.mockResolvedValue({
    trip_name: 'Umrah maart',
    slug: 'umrah-maart',
    start_date: '2099-03-01',
    end_date: '2099-03-15',
  });
  mocks.fetchTravelerCount.mockResolvedValue(3);
  mocks.fetchBookingBalance.mockResolvedValue(null);
  mocks.claimPurchaseEventIfDue.mockResolvedValue(false);
  mocks.findLatestCompletionToken.mockResolvedValue('tok-1');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('POST /api/sites/v1/bookings/{bookingId}/checkout', () => {
  // The result_proof of POST /bookings is required (security review L2).
  function checkoutBody(overrides: Record<string, unknown> = {}, proofOf = BOOKING_ID) {
    return {
      payment_method: 'deposit',
      return_base_url: 'https://test.demotravel.nl/nl/',
      result_proof: buildBookingResultCookieValue(proofOf),
      ...overrides,
    };
  }

  it('opens the checkout with the normalised return base of the site', async () => {
    const response = await checkout(checkoutBody());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ url: 'https://pay.test/s/1', session_id: 'cs_1' });
    expect(mocks.isBookingOfOrganization).toHaveBeenCalledWith({
      bookingId: BOOKING_ID,
      organizationId: ORG_ID,
    });
    expect(mocks.processCheckout).toHaveBeenCalledWith(
      expect.objectContaining({
        bookingId: BOOKING_ID,
        paymentMethod: 'deposit',
        returnBaseUrl: 'https://test.demotravel.nl/nl',
        bookingHost: null,
      }),
    );
  });

  it.each([
    ['no result proof', () => checkoutBody({ result_proof: undefined })],
    ['an empty result proof', () => checkoutBody({ result_proof: '' })],
    ['a result proof that is not a string', () => checkoutBody({ result_proof: 42 })],
    ['an overlong result proof', () => checkoutBody({ result_proof: 'x'.repeat(513) })],
    ['a forged result proof', () => checkoutBody({ result_proof: `${BOOKING_ID}.forged` })],
    ['the result proof of another booking', () => checkoutBody({}, PAYMENT_ID)],
  ])('answers 404 NOT_FOUND for %s, before reading the booking', async (_label, bodyOf) => {
    const response = await checkout(bodyOf());

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ code: 'NOT_FOUND', error: 'Not found.' });
    expect(mocks.isBookingOfOrganization).not.toHaveBeenCalled();
    expect(mocks.processCheckout).not.toHaveBeenCalled();
  });

  it('still answers 400 VALIDATION_FAILED for another wrong field with a valid proof', async () => {
    const response = await checkout(checkoutBody({ payment_method: 'later' }));

    expect(response.status).toBe(400);
    expect((await response.json()).code).toBe('VALIDATION_FAILED');
  });

  it('answers 404 for a booking of another organization', async () => {
    mocks.isBookingOfOrganization.mockResolvedValue(false);

    const response = await checkout(checkoutBody());

    expect(response.status).toBe(404);
    expect(mocks.processCheckout).not.toHaveBeenCalled();
  });

  it('answers 404 for an id that is not a uuid, without a lookup', async () => {
    const response = await checkout(checkoutBody({}, 'not-a-uuid'), 'not-a-uuid');

    expect(response.status).toBe(404);
    expect(mocks.isBookingOfOrganization).not.toHaveBeenCalled();
  });

  it('refuses a return base outside the site base URLs', async () => {
    const response = await checkout(checkoutBody({ return_base_url: 'https://evil.example' }));

    expect(response.status).toBe(400);
    expect((await response.json()).details[0].path).toBe('return_base_url');
    expect(mocks.processCheckout).not.toHaveBeenCalled();
  });

  it('alerts on an unhandled failure and answers 500', async () => {
    mocks.processCheckout.mockRejectedValue(new Error('stripe down'));

    const response = await checkout(checkoutBody());

    expect(response.status).toBe(500);
    expect(mocks.sendAlert).toHaveBeenCalledWith(
      expect.objectContaining({ eventKey: 'api.sites.booking.checkout.unhandled' }),
    );
  });
});

describe('GET /api/sites/v1/bookings/{bookingId}/result', () => {
  it('answers the stored outcome in cents for the result proof', async () => {
    mocks.fetchBookingBalance.mockResolvedValue({
      total_amount: 3000,
      received: 750,
      refunded: 0,
      refund_pending: 0,
      net_paid: 750,
      balance: 2250,
    });

    const response = await result(`proof=${buildBookingResultCookieValue(BOOKING_ID)}`);

    expect(response.status).toBe(200);
    expect(mocks.findResultBooking).toHaveBeenCalledWith(
      expect.objectContaining({ bookingId: BOOKING_ID, organizationId: ORG_ID }),
    );
    expect(await response.json()).toEqual({
      state: 'paid',
      purchase_event_due: false,
      booking: {
        id: BOOKING_ID,
        booking_number: 'B-1001',
        booking_status: 'confirmed',
        payment_status: 'deposit_paid',
        payment_method: 'deposit',
        payment_provider: 'ideal',
        travelers_count: 3,
        total_cents: 300000,
        deposit_cents: 75000,
        paid_cents: 75000,
        open_cents: 225000,
      },
      trip: {
        name: 'Umrah maart',
        slug: 'umrah-maart',
        start_date: '2099-03-01',
        end_date: '2099-03-15',
      },
    });
  });

  it.each([['token=tok-1'], [`payment_id=${PAYMENT_ID}`]])(
    'accepts the proof %s',
    async (query) => {
      expect((await result(query)).status).toBe(200);
    },
  );

  it.each([
    ['a proof of another booking', () => `proof=${buildBookingResultCookieValue(PAYMENT_ID)}`],
    ['a forged proof', () => `proof=${BOOKING_ID}.forged`],
    ['an unknown token', () => 'token=tok-2'],
    ['a payment of another booking', () => 'payment_id=bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'],
  ])('answers 404 for %s', async (_label, queryOf) => {
    const response = await result(queryOf());

    expect(response.status).toBe(404);
    expect(mocks.claimPurchaseEventIfDue).not.toHaveBeenCalled();
  });

  it('answers 404 for a booking of another organization, even with a valid proof', async () => {
    mocks.findResultBooking.mockResolvedValue(null);

    const response = await result(`proof=${buildBookingResultCookieValue(BOOKING_ID)}`);

    expect(response.status).toBe(404);
  });

  it.each([[''], ['token=tok-1&payment_id=x'], ['secret=1']])(
    'refuses the query "%s": exactly one known proof',
    async (query) => {
      expect((await result(query)).status).toBe(400);
    },
  );

  it('mails a cash confirmation only when the purchase claim is won', async () => {
    mocks.findResultBooking.mockResolvedValue(
      resultBooking({
        payment_provider: 'cash',
        payment_method: 'full',
        payment_status: 'pending',
      }),
    );
    const proof = `proof=${buildBookingResultCookieValue(BOOKING_ID)}`;
    mocks.claimPurchaseEventIfDue.mockResolvedValueOnce(true).mockResolvedValueOnce(false);

    const first = await (await result(proof)).json();
    const second = await (await result(proof)).json();

    expect(first).toMatchObject({ state: 'cash_received', purchase_event_due: true });
    expect(second).toMatchObject({ state: 'cash_received', purchase_event_due: false });
    expect(mocks.sendBookingConfirmation).toHaveBeenCalledTimes(1);
    expect(mocks.sendBookingConfirmation).toHaveBeenCalledWith({
      bookingId: BOOKING_ID,
      organizationId: ORG_ID,
      token: 'tok-1',
    });
  });

  it('still answers when the cash confirmation mail fails', async () => {
    mocks.findResultBooking.mockResolvedValue(
      resultBooking({ payment_provider: 'cash', payment_status: 'pending' }),
    );
    mocks.claimPurchaseEventIfDue.mockResolvedValue(true);
    mocks.sendBookingConfirmation.mockRejectedValue(new Error('smtp down'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const response = await result(`proof=${buildBookingResultCookieValue(BOOKING_ID)}`);

    expect(response.status).toBe(200);
  });
});

describe('GET /api/sites/v1/bookings/{bookingId}/result rate limit', () => {
  it('counts result calls per site and visitor IP (security review L4)', async () => {
    await result(`proof=${buildBookingResultCookieValue(BOOKING_ID)}`);

    expect(mocks.consumeSharedRateLimit).toHaveBeenCalledWith(
      expect.objectContaining({ bucket: `sites:${SITE_ID}:result`, limit: 120 }),
    );
  });

  it('answers 429 RATE_LIMITED with the retry time, before reading the booking', async () => {
    mocks.consumeSharedRateLimit.mockResolvedValue({ allowed: false, retryAfterSeconds: 90 });

    const response = await result(`proof=${buildBookingResultCookieValue(BOOKING_ID)}`);

    expect(response.status).toBe(429);
    expect(response.headers.get('retry-after')).toBe('90');
    expect(await response.json()).toMatchObject({ code: 'RATE_LIMITED', retry_after_seconds: 90 });
    expect(mocks.findResultBooking).not.toHaveBeenCalled();
  });
});
