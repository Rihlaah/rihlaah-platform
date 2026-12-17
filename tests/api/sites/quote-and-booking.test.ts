// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BookingRefusalError } from '@/lib/services/booking/booking-errors';

import { createFakeDb, type FakeDb, fakeSupabaseClient } from './fake-site-db';
import { ORG_ID, OTHER_ORG_ID, segment, SITE_ID, siteRequest, siteTables } from './site-fixtures';

// Card #756: quote and create take the organization from the key, the trip by
// slug inside it, and only rooms of that trip; create passes the server's own
// refusals (PRICE_CHANGED) through unchanged.

const ROOM_ID = '55555555-5555-4555-8555-555555555555';
const FOREIGN_ROOM_ID = '66666666-6666-4666-8666-666666666666';
const TRIP = { id: '77777777-7777-4777-8777-777777777777', slug: 'umrah-maart' };
const IDEMPOTENCY_KEY = '88888888-8888-4888-8888-888888888888';

const mocks = vi.hoisted(() => ({
  db: null as FakeDb | null,
  consumeSharedRateLimit: vi.fn(),
  sendAlert: vi.fn(),
  findTripBySlug: vi.fn(),
  findTripRoomTypeIds: vi.fn(),
  loadBookableContext: vi.fn(),
  priceBookingSelections: vi.fn(),
  createBooking: vi.fn(),
  validateDiscountCode: vi.fn(),
}));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => fakeSupabaseClient(mocks.db!),
}));
vi.mock('@/lib/helpers/shared-rate-limit', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  consumeSharedRateLimit: mocks.consumeSharedRateLimit,
}));
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: mocks.sendAlert }));
vi.mock('@/lib/repositories/sites/site-trip-repository', () => ({
  findTripBySlug: mocks.findTripBySlug,
  findTripRoomTypeIds: mocks.findTripRoomTypeIds,
}));
vi.mock('@/lib/services/booking/booking-create-service', () => ({
  loadBookableContext: mocks.loadBookableContext,
  priceBookingSelections: mocks.priceBookingSelections,
  discountPaxCount: () => 2,
  createBooking: mocks.createBooking,
}));
vi.mock('@/lib/services/discount/discount-validation-orchestrator', () => ({
  validateDiscountCode: mocks.validateDiscountCode,
}));

const { POST: quoteRoute } = await import('@/app/api/sites/v1/trips/[tripSlug]/quote/route');
const { POST: bookingsRoute } = await import('@/app/api/sites/v1/bookings/route');
const { isBookingResultCookieValid } = await import('@/lib/services/booking/booking-result-cookie');

const PRICED = {
  roomsAmount: 2998,
  personsAmount: 0,
  personsDiscountAmount: 0,
  extrasAmount: 150.5,
  totalAmount: 3148.5,
  depositAmount: 787.13,
};

function quoteBody(overrides: Record<string, unknown> = {}) {
  return {
    travelers: { Volwassenen: 2 },
    room_selection: [{ room_type_count_id: ROOM_ID, quantity: 1 }],
    payment_method: 'deposit',
    ...overrides,
  };
}

function bookingBody(overrides: Record<string, unknown> = {}) {
  return {
    trip_slug: TRIP.slug,
    main_booker: {
      first_name: 'Fatima',
      last_name: 'Al-Zahra',
      email: 'fatima@example.com',
      gender: 'female',
    },
    ...quoteBody(),
    payment_provider: 'ideal',
    expected_total_cents: 314850,
    ...overrides,
  };
}

function quote(body: unknown, headers: Record<string, string> = {}) {
  return quoteRoute(
    siteRequest(`/trips/${TRIP.slug}/quote`, { method: 'POST', body, headers }),
    segment({ tripSlug: TRIP.slug }),
  );
}

function book(body: unknown, headers: Record<string, string> = {}) {
  return bookingsRoute(siteRequest('/bookings', { method: 'POST', body, headers }), segment({}));
}

beforeEach(() => {
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test-signing-secret');
  mocks.db = createFakeDb(siteTables());
  for (const mock of Object.values(mocks)) {
    if (typeof mock === 'function') {
      mock.mockReset();
    }
  }
  mocks.consumeSharedRateLimit.mockResolvedValue({ allowed: true, retryAfterSeconds: 0 });
  mocks.findTripBySlug.mockResolvedValue(TRIP);
  mocks.findTripRoomTypeIds.mockResolvedValue(new Set([ROOM_ID]));
  mocks.loadBookableContext.mockResolvedValue({ deposit: { enabled: true, percentage: 25 } });
  mocks.priceBookingSelections.mockResolvedValue({ priced: PRICED });
  mocks.createBooking.mockResolvedValue({
    success: true,
    booking: {
      id: TRIP.id,
      booking_number: 'B-1001',
      payment_status: 'pending',
      booking_status: 'pending',
    },
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('POST /api/sites/v1/trips/{tripSlug}/quote', () => {
  it('prices the selection in cents for the trip of the key organization', async () => {
    const response = await quote(quoteBody());

    expect(response.status).toBe(200);
    expect(mocks.findTripBySlug).toHaveBeenCalledWith({ organizationId: ORG_ID, slug: TRIP.slug });
    expect(mocks.loadBookableContext.mock.calls[0]![0]).toMatchObject({
      organization_id: ORG_ID,
      trip_id: TRIP.id,
    });
    expect(await response.json()).toEqual({
      currency: 'EUR',
      rooms_cents: 299800,
      persons_cents: 0,
      persons_discount_cents: 0,
      extras_cents: 15050,
      subtotal_cents: 314850,
      promo_discount_cents: 0,
      total_cents: 314850,
      deposit_cents: 78713,
      discount: null,
    });
  });

  it('skips the payment method check only when no provider is sent', async () => {
    await quote(quoteBody());
    await quote(quoteBody({ payment_provider: 'ideal' }));

    expect(mocks.priceBookingSelections.mock.calls[0]![2]).toEqual({ checkPaymentMethod: false });
    expect(mocks.priceBookingSelections.mock.calls[1]![2]).toEqual({ checkPaymentMethod: true });
  });

  it('answers a refused discount code with its reason and the price without it', async () => {
    mocks.validateDiscountCode.mockResolvedValue({
      success: false,
      refusal: 'DISCOUNT_EXPIRED',
      message: 'Verlopen',
      discountAmount: 0,
    });

    const body = await (await quote(quoteBody({ discount_code: 'OUD' }))).json();

    expect(body.discount).toEqual({ refusal: 'DISCOUNT_EXPIRED', message: 'Verlopen' });
    expect(body.total_cents).toBe(314850);
    expect(mocks.validateDiscountCode.mock.calls[0]![0]).toMatchObject({
      organizationId: ORG_ID,
      tripId: TRIP.id,
      paxCount: 2,
    });
  });

  it('answers 404 for a slug that is not a trip of the key organization', async () => {
    mocks.findTripBySlug.mockResolvedValue(null);

    const response = await quote(quoteBody());

    expect(response.status).toBe(404);
    expect(mocks.loadBookableContext).not.toHaveBeenCalled();
  });

  it('answers 404 for a room of another trip, before pricing', async () => {
    const body = quoteBody({
      room_selection: [{ room_type_count_id: FOREIGN_ROOM_ID, quantity: 1 }],
    });

    const response = await quote(body);

    expect(response.status).toBe(404);
    expect(mocks.loadBookableContext).not.toHaveBeenCalled();
  });

  it.each([
    ['an organization id', { organization_id: OTHER_ORG_ID }],
    ['a client price', { total_amount: 1 }],
    ['an unknown payment method', { payment_method: 'later' }],
    ['no rooms', { room_selection: [] }],
  ])('refuses a body with %s as VALIDATION_FAILED', async (_label, overrides) => {
    const response = await quote(quoteBody(overrides));

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.code).toBe('VALIDATION_FAILED');
    expect(body.details.length).toBeGreaterThan(0);
    expect(mocks.findTripBySlug).not.toHaveBeenCalled();
  });

  it('counts calls per site and visitor IP', async () => {
    mocks.consumeSharedRateLimit.mockResolvedValue({ allowed: false, retryAfterSeconds: 42 });

    const response = await quote(quoteBody(), { 'x-rihlaah-visitor-ip': '203.0.113.9' });

    expect(response.status).toBe(429);
    expect(mocks.consumeSharedRateLimit).toHaveBeenCalledWith(
      expect.objectContaining({
        bucket: `sites:${SITE_ID}:quote`,
        clientIp: '203.0.113.9',
        limit: 120,
      }),
    );
  });
});

describe('POST /api/sites/v1/bookings', () => {
  it('books for the key organization and answers the result proof without a cookie', async () => {
    const response = await book(bookingBody(), { 'idempotency-key': IDEMPOTENCY_KEY });

    expect(response.status).toBe(201);
    const [params, options] = mocks.createBooking.mock.calls[0]!;
    expect(params).toMatchObject({
      organization_id: ORG_ID,
      trip_id: TRIP.id,
      expected_total_cents: 314850,
      calculated_amounts: {},
      main_booker: { email: 'fatima@example.com', gender: 'female' },
    });
    expect(options).toEqual({ idempotencyKey: IDEMPOTENCY_KEY });
    const body = await response.json();
    expect(body.booking).toEqual({
      id: TRIP.id,
      booking_number: 'B-1001',
      payment_status: 'pending',
      booking_status: 'pending',
    });
    expect(isBookingResultCookieValid(TRIP.id, body.result_proof)).toBe(true);
    expect(response.headers.get('set-cookie')).toBeNull();
  });

  it('passes PRICE_CHANGED through with the server total', async () => {
    mocks.createBooking.mockRejectedValue(
      new BookingRefusalError('PRICE_CHANGED', { new_total_cents: 320000 }),
    );

    const response = await book(bookingBody());

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ code: 'PRICE_CHANGED', new_total_cents: 320000 });
    expect(mocks.sendAlert).not.toHaveBeenCalled();
  });

  it('alerts on an unhandled failure and answers 500', async () => {
    mocks.createBooking.mockRejectedValue(new Error('database gone'));

    const response = await book(bookingBody());

    expect(response.status).toBe(500);
    expect(mocks.sendAlert).toHaveBeenCalledWith(
      expect.objectContaining({ eventKey: 'api.sites.booking.create.unhandled', severity: 'P1' }),
    );
  });

  it.each([
    ['a trip of another organization', () => mocks.findTripBySlug.mockResolvedValue(null)],
    [
      'a room of another trip',
      () => mocks.findTripRoomTypeIds.mockResolvedValue(new Set([FOREIGN_ROOM_ID])),
    ],
  ])('answers 404 for %s without booking', async (_label, arrange) => {
    arrange();

    const response = await book(bookingBody());

    expect(response.status).toBe(404);
    expect(mocks.createBooking).not.toHaveBeenCalled();
  });

  it.each([
    ['no expected total', { expected_total_cents: undefined }],
    ['an organization id', { organization_id: OTHER_ORG_ID }],
    ['a trip id', { trip_id: TRIP.id }],
    ['another currency', { currency: 'USD' }],
  ])('refuses a body with %s as VALIDATION_FAILED', async (_label, overrides) => {
    const response = await book(bookingBody(overrides));

    expect(response.status).toBe(400);
    expect(mocks.createBooking).not.toHaveBeenCalled();
  });
});
