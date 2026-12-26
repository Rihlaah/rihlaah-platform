import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The service constructs a Stripe client at call time via getStripe(), which
// reads STRIPE_SECRET_KEY. Stub it before the dynamic import so the module
// never throws BookingConfigError for a missing key.
process.env.STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || 'sk_test_unit';

// --- Ground truth note ------------------------------------------------------
//
// The test-plan's TC-PAY-01/02/04 automatiseringsscript targets
// `processCheckout` from `@/lib/services/payment/checkout-service`. That
// module is dead code (nothing imports it — grepped, zero hits). The route
// actually wired to POST /api/booking/[bookingId]/checkout is
// `@/lib/services/booking/booking-checkout-service`, whose `processCheckout`
// has a different signature (no injected `stripe` client — it builds its own
// singleton) and different error classes (Booking*Error, not
// CheckoutValidationError). These tests target the live module.

const { sessionsCreateMock } = vi.hoisted(() => ({ sessionsCreateMock: vi.fn() }));

vi.mock('stripe', () => ({
  default: class MockStripe {
    checkout = { sessions: { create: sessionsCreateMock } };
  },
}));

// The Stripe session store (card #439) has its own test file; here it is an
// empty store so every Stripe POST creates a fresh session.
vi.mock('@/lib/services/booking/stripe-session/stored-stripe-sessions', () => ({
  fetchInitiatedStripeSessions: vi.fn(async () => []),
  initiateStripePayment: vi.fn(async () => 'pay-stripe-1'),
  attachStripeSession: vi.fn(async () => undefined),
  markStripeSessionRowExpired: vi.fn(async () => undefined),
  discardInitiatedRow: vi.fn(async () => undefined),
}));

vi.mock('@/lib/services/booking/expire-open-checkout', () => ({
  expireOpenSessionsOfBooking: vi.fn(async () => undefined),
}));

interface BookingFixture {
  id: string;
  booking_number: string;
  booking_status: string;
  payment_status: string;
  total_amount: number;
  deposit_amount: number | null;
  organization_id: string;
  payment_provider: string | null;
  trip_id: string;
}

let booking: BookingFixture | null;
interface OrganizationFixture {
  stripe_account_id: string | null;
  company_name: string;
  payment_processor?: string | null;
  mollie_profile_id?: string | null;
  mollie_can_receive_payments?: boolean;
  mollie_methods?: Record<string, string>;
}

let organization: OrganizationFixture | null;
let tripRow: { start_date: string | null } | null;
let initiatedPayment: Record<string, unknown> | null;
let mainBookerEmail: string | null;

const rpcMock = vi.fn(
  async (_name: string, _args?: Record<string, unknown>): Promise<RpcResult> => ({
    data: null,
    error: null,
  }),
);

interface RpcResult {
  data: unknown;
  error: { message: string } | null;
}

type EqFilters = Record<string, unknown>;

// booking_pilgrims identifies the main booker by `type = 'main'` (the CHECK
// constraint allows 'main' | 'additional'); there is no `is_main_booker`
// column. Only return the email when the query filters on that.
function isMainBookerQuery(filters: EqFilters): boolean {
  return filters.type === 'main';
}

function resolveSingle(table: string, filters: EqFilters) {
  if (table === 'bookings') {
    return booking
      ? { data: booking, error: null }
      : { data: null, error: { message: 'not found' } };
  }
  if (table === 'organizations') {
    return organization
      ? { data: organization, error: null }
      : { data: null, error: { message: 'not found' } };
  }
  if (table === 'booking_pilgrims') {
    if (!isMainBookerQuery(filters) || !mainBookerEmail) {
      return { data: null, error: { message: 'no rows' } };
    }
    return { data: { email: mainBookerEmail }, error: null };
  }
  return { data: null, error: null };
}

function makeQueryBuilder(table: string) {
  const filters: EqFilters = {};
  const builder = {
    select: () => builder,
    eq: (column: string, value: unknown) => {
      filters[column] = value;
      return builder;
    },
    not: () => builder,
    order: () => builder,
    limit: () => builder,
    single: () => Promise.resolve(resolveSingle(table, filters)),
    maybeSingle: () =>
      Promise.resolve({ data: table === 'trips' ? tripRow : initiatedPayment, error: null }),
  };
  return builder;
}

const fromMock = vi.fn((table: string) => makeQueryBuilder(table));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ from: fromMock, rpc: rpcMock }),
}));

function defaultBooking(overrides: Partial<BookingFixture> = {}): BookingFixture {
  return {
    id: 'bk-1',
    booking_number: 'BK-0001',
    booking_status: 'pending',
    payment_status: 'unpaid',
    total_amount: 2500,
    deposit_amount: null,
    organization_id: 'org-1',
    payment_provider: 'ideal',
    trip_id: 'trip-1',
    ...overrides,
  };
}

beforeEach(() => {
  booking = defaultBooking();
  organization = { stripe_account_id: 'acct_123', company_name: 'Test Organisatie' };
  mainBookerEmail = 'main@example.com';
  tripRow = { start_date: '2099-06-01' };
  initiatedPayment = null;
  sessionsCreateMock.mockReset();
  sessionsCreateMock.mockResolvedValue({
    id: 'cs_test_123',
    url: 'https://checkout.stripe.com/c/pay/cs_test_123',
  });
  rpcMock.mockClear();
  fromMock.mockClear();
});

afterEach(() => {
  vi.clearAllMocks();
});

function importService() {
  return import('@/lib/services/booking/booking-checkout-service');
}

const BASE_URL = 'http://localhost:3000';
const HTTP_CONFLICT = 409;
const CENTS_PER_EURO = 100;

// TC-PAY-01: happy path — pending/unpaid booking, org has a Stripe account.
describe('processCheckout (TC-PAY-01 happy path)', () => {
  it('returns a checkout.stripe.com URL and session_id', async () => {
    const { processCheckout } = await importService();

    const result = await processCheckout({
      bookingId: 'bk-1',
      paymentMethod: 'full',
      baseUrl: BASE_URL,
      bookingHost: null,
    });

    expect(result.url).toMatch(/^https:\/\/checkout\.stripe\.com/);
    expect(result.session_id).toBe('cs_test_123');
  });

  it('creates the Stripe session with booking_id and booking_number metadata', async () => {
    const { processCheckout } = await importService();

    await processCheckout({
      bookingId: 'bk-1',
      paymentMethod: 'full',
      baseUrl: BASE_URL,
      bookingHost: null,
    });

    const sessionParams = sessionsCreateMock.mock.calls[0][0];
    expect(sessionParams.metadata).toMatchObject({
      booking_id: 'bk-1',
      booking_number: 'BK-0001',
      payment_method: 'full',
    });
  });

  it("prefills customer_email with the main booker's email", async () => {
    const { processCheckout } = await importService();

    await processCheckout({
      bookingId: 'bk-1',
      paymentMethod: 'full',
      baseUrl: BASE_URL,
      bookingHost: null,
    });

    const sessionParams = sessionsCreateMock.mock.calls[0][0];
    expect(sessionParams.customer_email).toBe('main@example.com');
  });

  it('leaves customer_email unset when the main booker has no email', async () => {
    mainBookerEmail = null;
    const { processCheckout } = await importService();

    await processCheckout({
      bookingId: 'bk-1',
      paymentMethod: 'full',
      baseUrl: BASE_URL,
      bookingHost: null,
    });

    const sessionParams = sessionsCreateMock.mock.calls[0][0];
    expect(sessionParams.customer_email).toBeUndefined();
  });
});

// Card #307: the Stripe path must stay byte-identical after the payment seam
// was introduced. These literals snapshot the session params and the
// connected-account option as they were before the refactor.
describe('processCheckout Stripe snapshot (card #307)', () => {
  it('creates the session with exactly the pre-seam params and options', async () => {
    rpcMock.mockImplementation(async (name: string) =>
      name === 'rpc_generate_booking_completion_token'
        ? { data: [{ token: 'tok-abc' }], error: null }
        : { data: null, error: null },
    );
    const { processCheckout } = await importService();

    await processCheckout({
      bookingId: 'bk-1',
      paymentMethod: 'full',
      baseUrl: BASE_URL,
      bookingHost: null,
    });

    expect(sessionsCreateMock).toHaveBeenCalledTimes(1);
    expect(sessionsCreateMock.mock.calls[0][0]).toStrictEqual({
      payment_intent_data: { application_fee_amount: 0 },
      line_items: [
        {
          price_data: {
            currency: 'eur',
            product_data: {
              name: 'Boeking BK-0001',
              description: 'Boeking voor Test Organisatie',
            },
            unit_amount: 250000,
          },
          quantity: 1,
        },
      ],
      mode: 'payment',
      success_url:
        'http://localhost:3000/booking/success?booking_id=bk-1&session_id={CHECKOUT_SESSION_ID}',
      cancel_url: 'http://localhost:3000/booking/cancel?booking_id=bk-1&token=tok-abc',
      customer_email: 'main@example.com',
      metadata: {
        booking_id: 'bk-1',
        booking_number: 'BK-0001',
        organization_id: 'org-1',
        payment_method: 'full',
      },
    });
    expect(sessionsCreateMock.mock.calls[0][1]).toStrictEqual({ stripeAccount: 'acct_123' });
  });

  // Card #396: the cancel page shows the summary in any browser when the URL
  // carries the completion token.
  it('falls back to a token-less cancel_url when no token could be generated', async () => {
    rpcMock.mockImplementation(async () => ({ data: null, error: null }));
    const { processCheckout } = await importService();

    await processCheckout({
      bookingId: 'bk-1',
      paymentMethod: 'full',
      baseUrl: BASE_URL,
      bookingHost: null,
    });

    expect(sessionsCreateMock.mock.calls[0][0].cancel_url).toBe(
      'http://localhost:3000/booking/cancel?booking_id=bk-1',
    );
  });

  it('generates the completion token before creating the session', async () => {
    const { processCheckout } = await importService();

    await processCheckout({
      bookingId: 'bk-1',
      paymentMethod: 'full',
      baseUrl: BASE_URL,
      bookingHost: null,
    });

    expect(rpcMock).toHaveBeenCalledWith('rpc_generate_booking_completion_token', {
      p_booking_id: 'bk-1',
    });
    expect(rpcMock.mock.invocationCallOrder[0]).toBeLessThan(
      sessionsCreateMock.mock.invocationCallOrder[0],
    );
  });
});

// TC-PAY-02: double-payment protection — already-paid booking is rejected
// with a conflict, and no Stripe session is created.
describe('processCheckout conflict guard (TC-PAY-02)', () => {
  it.each([
    ['paid', 'PAYMENT_ALREADY_COMPLETED'],
    ['deposit_paid', 'PAYMENT_ALREADY_COMPLETED'],
    ['overpaid', 'PAYMENT_ALREADY_COMPLETED'],
    ['partially_paid', 'BOOKING_NOT_PENDING'],
  ])('refuses a booking whose payment_status is %s with %s', async (paymentStatus, code) => {
    booking = defaultBooking({ payment_status: paymentStatus });
    const { processCheckout } = await importService();

    await expect(
      processCheckout({
        bookingId: 'bk-1',
        paymentMethod: 'full',
        baseUrl: BASE_URL,
        bookingHost: null,
      }),
    ).rejects.toMatchObject({ code });
    expect(sessionsCreateMock).not.toHaveBeenCalled();
  });

  it('maps the conflict to an HTTP 409 through mapBookingErrorToResponse', async () => {
    booking = defaultBooking({ payment_status: 'paid' });
    const { processCheckout } = await importService();
    const { mapBookingErrorToResponse } =
      await import('@/lib/services/booking/booking-error-mapper');

    const error = await processCheckout({
      bookingId: 'bk-1',
      paymentMethod: 'full',
      baseUrl: BASE_URL,
      bookingHost: null,
    }).catch((err: unknown) => err);

    const response = mapBookingErrorToResponse(error, 'test');
    expect(response.status).toBe(HTTP_CONFLICT);
  });
});

// Card #563 (PLAT-034): a pending booking can no longer be paid once its
// trip has departed (start date today or earlier, Amsterdam).
describe('processCheckout departed trip guard (card #563)', () => {
  it('refuses a booking whose trip has departed with TRIP_NOT_BOOKABLE', async () => {
    tripRow = { start_date: '2020-01-01' };
    const { processCheckout } = await importService();

    await expect(
      processCheckout({
        bookingId: 'bk-1',
        paymentMethod: 'full',
        baseUrl: BASE_URL,
        bookingHost: null,
      }),
    ).rejects.toMatchObject({ code: 'TRIP_NOT_BOOKABLE' });
    expect(sessionsCreateMock).not.toHaveBeenCalled();
    expect(rpcMock).not.toHaveBeenCalled();
  });
});

// TC-PAY-04 / TC-BOOK-010: deposit checkout uses deposit_amount, not
// total_amount, for the Stripe line item.
describe('processCheckout deposit amount resolution (TC-PAY-04 / TC-BOOK-010)', () => {
  const DEPOSIT_AMOUNT = 500;
  const FULL_TOTAL_AMOUNT = 2500;

  it('charges deposit_amount (not total_amount) when paymentMethod is deposit', async () => {
    booking = defaultBooking({ total_amount: 2000, deposit_amount: DEPOSIT_AMOUNT });
    const { processCheckout } = await importService();

    await processCheckout({
      bookingId: 'bk-1',
      paymentMethod: 'deposit',
      baseUrl: BASE_URL,
      bookingHost: null,
    });

    const sessionParams = sessionsCreateMock.mock.calls[0][0];
    expect(sessionParams.line_items[0].price_data.unit_amount).toBe(
      DEPOSIT_AMOUNT * CENTS_PER_EURO,
    );
  });

  it('charges total_amount for a full payment', async () => {
    booking = defaultBooking({ total_amount: FULL_TOTAL_AMOUNT, deposit_amount: DEPOSIT_AMOUNT });
    const { processCheckout } = await importService();

    await processCheckout({
      bookingId: 'bk-1',
      paymentMethod: 'full',
      baseUrl: BASE_URL,
      bookingHost: null,
    });

    const sessionParams = sessionsCreateMock.mock.calls[0][0];
    expect(sessionParams.line_items[0].price_data.unit_amount).toBe(
      FULL_TOTAL_AMOUNT * CENTS_PER_EURO,
    );
  });

  it('refuses a deposit checkout without a deposit_amount with PAYMENT_METHOD_UNAVAILABLE', async () => {
    booking = defaultBooking({ deposit_amount: null });
    const { processCheckout } = await importService();

    await expect(
      processCheckout({
        bookingId: 'bk-1',
        paymentMethod: 'deposit',
        baseUrl: BASE_URL,
        bookingHost: null,
      }),
    ).rejects.toMatchObject({ code: 'PAYMENT_METHOD_UNAVAILABLE' });
    expect(sessionsCreateMock).not.toHaveBeenCalled();
  });
});

// Stripe decides the payment methods per connected account (dynamic payment
// methods), so no payment_method_types may be sent whatever the provider is.
describe('processCheckout Stripe payment methods (dynamic)', () => {
  it.each(['ideal', 'credit_card', 'bancontact', 'online', null])(
    'sends no payment_method_types for payment_provider %s',
    async (paymentProvider) => {
      booking = defaultBooking({ payment_provider: paymentProvider });
      const { processCheckout } = await importService();

      await processCheckout({
        bookingId: 'bk-1',
        paymentMethod: 'full',
        baseUrl: BASE_URL,
        bookingHost: null,
      });

      const sessionParams = sessionsCreateMock.mock.calls[0][0];
      expect(sessionParams).not.toHaveProperty('payment_method_types');
      expect(sessionParams).not.toHaveProperty('payment_method_configuration');
    },
  );
});

// Card #307: organizations on payment_processor = 'mollie' check out through
// Mollie. The initiated booking_payments row is created before the redirect
// (Mollie only returns the tr_ id) and the tr_ id is attached afterwards.
describe('processCheckout Mollie branch (card #307)', () => {
  const HTTP_OK = 200;
  const HTTP_CREATED = 201;
  const HTTP_UNAVAILABLE = 503;
  const CHECKOUT_URL = 'https://www.mollie.com/checkout/select-method/abc';
  const PAYMENT_ID = 'pay-uuid-1';
  const fetchMock = vi.fn();

  function jsonResponse(status: number, body: unknown): Response {
    return new Response(JSON.stringify(body), { status });
  }

  function stubMollie(paymentsResponse: () => Response) {
    fetchMock.mockImplementation(async (url: string) => {
      if (url === 'https://api.mollie.com/oauth2/tokens') {
        return jsonResponse(HTTP_OK, {
          access_token: 'access_test',
          refresh_token: 'refresh_test',
          expires_in: 3600,
        });
      }
      return paymentsResponse();
    });
  }

  function stubRpcs(overrides: Record<string, RpcResult> = {}) {
    const defaults: Record<string, RpcResult> = {
      rpc_mollie_get_refresh_token: { data: 'refresh_test', error: null },
      rpc_payment_initiate: { data: PAYMENT_ID, error: null },
    };
    rpcMock.mockImplementation(
      async (name: string) => overrides[name] ?? defaults[name] ?? { data: null, error: null },
    );
  }

  function rpcNames(): string[] {
    return rpcMock.mock.calls.map((call) => call[0]);
  }

  function checkout(language?: 'nl' | 'en' | 'ar') {
    return importService().then(({ processCheckout }) =>
      processCheckout({
        bookingId: 'bk-1',
        paymentMethod: 'full',
        baseUrl: BASE_URL,
        bookingHost: null,
        language,
      }),
    );
  }

  function mollieLocaleSent(): string {
    const paymentCall = fetchMock.mock.calls.find(
      (call) => call[0] === 'https://api.mollie.com/v2/payments',
    ) as [string, RequestInit];
    return JSON.parse(String(paymentCall[1].body)).locale;
  }

  it.each([
    ['nl', 'nl_NL'],
    ['en', 'en_GB'],
    ['ar', 'en_GB'],
  ] as const)('asks Mollie for the checkout of a %s visitor in %s', async (language, expected) => {
    await checkout(language);

    expect(mollieLocaleSent()).toBe(expected);
  });

  async function checkoutStatus(): Promise<number> {
    const { mapBookingErrorToResponse } =
      await import('@/lib/services/booking/booking-error-mapper');
    const error = await checkout().catch((err: unknown) => err);
    return mapBookingErrorToResponse(error, 'test').status;
  }

  beforeEach(async () => {
    process.env.MOLLIE_CLIENT_ID = 'app_test';
    process.env.MOLLIE_CLIENT_SECRET = 'secret_test';
    process.env.MOLLIE_WEBHOOK_BASE_URL = 'https://backend.test/functions/v1';
    delete process.env.MOLLIE_MODE;
    organization = {
      stripe_account_id: null,
      company_name: 'Test Organisatie',
      payment_processor: 'mollie',
      mollie_profile_id: 'pfl_test',
      mollie_can_receive_payments: true,
      mollie_methods: { ideal: 'activated' },
    };
    stubRpcs();
    stubMollie(() =>
      jsonResponse(HTTP_CREATED, {
        id: 'tr_new',
        status: 'open',
        _links: { checkout: { href: CHECKOUT_URL } },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const { clearMollieTokenCache } = await import('@/lib/services/payments/mollie/token');
    clearMollieTokenCache();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
    rpcMock.mockReset();
  });

  it('initiates the payment, creates it at Mollie and attaches the tr_ id', async () => {
    const result = await checkout();

    expect(result).toEqual({ url: CHECKOUT_URL, session_id: 'tr_new' });
    expect(sessionsCreateMock).not.toHaveBeenCalled();
    expect(rpcNames()).toEqual([
      'rpc_generate_booking_completion_token',
      'rpc_payment_initiate',
      'rpc_mollie_get_refresh_token',
      'rpc_payment_attach_external',
    ]);
    expect(rpcMock).toHaveBeenCalledWith('rpc_payment_initiate', {
      p_booking_id: 'bk-1',
      p_amount: 2500,
      p_payment_type: 'full',
      p_processor: 'mollie',
      p_method: 'ideal',
    });
    expect(rpcMock).toHaveBeenCalledWith('rpc_payment_attach_external', {
      p_payment_id: PAYMENT_ID,
      p_external_id: 'tr_new',
      p_external_status: 'open',
    });
  });

  it('POSTs the exact payment body to /v2/payments', async () => {
    await checkout();

    const paymentCall = fetchMock.mock.calls.find(
      (call) => call[0] === 'https://api.mollie.com/v2/payments',
    ) as [string, RequestInit];
    expect(paymentCall[1].method).toBe('POST');
    expect((paymentCall[1].headers as Record<string, string>).Authorization).toBe(
      'Bearer access_test',
    );
    const returnUrl = `${BASE_URL}/booking/return?booking_id=bk-1&payment_id=${PAYMENT_ID}`;
    expect(JSON.parse(String(paymentCall[1].body))).toStrictEqual({
      amount: { currency: 'EUR', value: '2500.00' },
      description: 'Boeking BK-0001',
      redirectUrl: returnUrl,
      cancelUrl: returnUrl,
      webhookUrl: 'https://backend.test/functions/v1/webhook-mollie',
      method: 'ideal',
      profileId: 'pfl_test',
      metadata: {
        booking_id: 'bk-1',
        booking_number: 'BK-0001',
        organization_id: 'org-1',
        payment_method: 'full',
        payment_id: PAYMENT_ID,
      },
      locale: 'nl_NL',
      testmode: true,
    });
  });

  it('reuses a still-open Mollie payment without initiating a new one', async () => {
    initiatedPayment = {
      external_payment_id: 'tr_open',
      amount: '2500',
      payment_type: 'full',
      payment_provider: 'ideal',
    };
    stubMollie(() =>
      jsonResponse(HTTP_OK, {
        id: 'tr_open',
        status: 'open',
        _links: { checkout: { href: CHECKOUT_URL } },
      }),
    );

    const result = await checkout();

    expect(result).toEqual({ url: CHECKOUT_URL, session_id: 'tr_open' });
    expect(rpcNames()).not.toContain('rpc_payment_initiate');
    expect(rpcNames()).not.toContain('rpc_payment_attach_external');
    expect(fetchMock.mock.calls.map((call) => call[0])).toContain(
      'https://api.mollie.com/v2/payments/tr_open?testmode=true',
    );
  });

  it('creates a new payment when the open one was for a different amount', async () => {
    initiatedPayment = {
      external_payment_id: 'tr_deposit',
      amount: 500,
      payment_type: 'deposit',
      payment_provider: 'ideal',
    };

    const result = await checkout();

    expect(result.session_id).toBe('tr_new');
    expect(rpcNames()).toContain('rpc_payment_initiate');
  });

  it('rejects a not-connected organization with 409 PAYMENT_PROVIDER_NOT_CONNECTED', async () => {
    organization = { ...organization!, mollie_profile_id: null };
    const { mapBookingErrorToResponse } =
      await import('@/lib/services/booking/booking-error-mapper');

    const error = await checkout().catch((err: unknown) => err);
    const response = mapBookingErrorToResponse(error, 'test');

    expect(response.status).toBe(HTTP_CONFLICT);
    expect(await response.json()).toEqual({
      code: 'PAYMENT_PROVIDER_NOT_CONNECTED',
      error:
        'Online betalen is op dit moment niet mogelijk. Neem contact op met de reisorganisatie.',
    });
    expect(rpcMock).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('maps a Mollie outage to HTTP 503', async () => {
    stubMollie(() => jsonResponse(HTTP_UNAVAILABLE, {}));

    expect(await checkoutStatus()).toBe(HTTP_UNAVAILABLE);
  });

  it('maps BOOKING_NOT_PAYABLE from rpc_payment_initiate to HTTP 409', async () => {
    stubRpcs({
      rpc_payment_initiate: {
        data: null,
        error: { message: 'BOOKING_NOT_PAYABLE: status pending/paid' },
      },
    });

    expect(await checkoutStatus()).toBe(HTTP_CONFLICT);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not need STRIPE_SECRET_KEY for a Mollie organization', async () => {
    vi.resetModules();
    const savedKey = process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_SECRET_KEY;

    try {
      const result = await checkout();
      expect(result.session_id).toBe('tr_new');
    } finally {
      process.env.STRIPE_SECRET_KEY = savedKey;
    }
  });
});

// Card #756: the site API names the client site as the return base; it wins
// over the booking host and the app base, and existing callers are unchanged.
describe('processCheckout with an explicit returnBaseUrl (site API)', () => {
  it('sends the provider back to the client site', async () => {
    rpcMock.mockImplementation(async (name: string) =>
      name === 'rpc_generate_booking_completion_token'
        ? { data: [{ token: 'tok-abc' }], error: null }
        : { data: null, error: null },
    );
    const { processCheckout } = await importService();

    await processCheckout({
      bookingId: 'bk-1',
      paymentMethod: 'full',
      baseUrl: BASE_URL,
      bookingHost: 'book.rihlaah.com',
      returnBaseUrl: 'https://test.demotravel.nl/nl',
    });

    const params = sessionsCreateMock.mock.calls[0][0];
    expect(params.success_url).toBe(
      'https://test.demotravel.nl/nl/booking/success?booking_id=bk-1&session_id={CHECKOUT_SESSION_ID}',
    );
    expect(params.cancel_url).toBe(
      'https://test.demotravel.nl/nl/booking/cancel?booking_id=bk-1&token=tok-abc',
    );
  });
});

describe('processCheckout with a custom domain of another organization (card #807)', () => {
  afterEach(() => vi.unstubAllEnvs());

  async function successUrlFor(fallbackBookingHost: string | null) {
    vi.stubEnv('BOOKING_CUSTOM_DOMAINS', 'b.example.nl=org-b');
    const { processCheckout } = await importService();

    await processCheckout({
      bookingId: 'bk-1',
      paymentMethod: 'full',
      baseUrl: BASE_URL,
      bookingHost: 'b.example.nl',
      fallbackBookingHost,
    });

    return sessionsCreateMock.mock.calls[0][0].success_url as string;
  }

  it('returns to the app, as for an unknown host', async () => {
    expect(await successUrlFor(null)).toContain(`${BASE_URL}/booking/success`);
  });

  it('returns to the shared booking host of the request', async () => {
    expect(await successUrlFor('book.rihlaah.com')).toMatch(
      /^https:\/\/book\.rihlaah\.com\/.*booking\/success/,
    );
  });
});
