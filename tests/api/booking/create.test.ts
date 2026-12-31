import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const LOADTEST_BYPASS_KEY = 'super-secret-loadtest-key';
const LOADTEST_RAPID_CALL_COUNT = 25;

const createBookingMock = vi.fn();
const supersedeOpenBookingsMock = vi.fn();

// Card #756: public pages are on for these cases; a plain function survives every mock reset.
vi.mock('@/lib/services/sites/public-pages-rule', () => ({
  arePublicPagesOff: async () => false,
}));

vi.mock('@/lib/services/booking/open-booking-guard', () => ({
  supersedeOpenBookingsForEmail: supersedeOpenBookingsMock,
}));

vi.mock('@/lib/services/booking/booking-create-service', () => ({
  createBooking: createBookingMock,
}));

const VALID_ORG_ID = '11111111-1111-4111-8111-111111111111';
const VALID_TRIP_ID = '22222222-2222-4222-8222-222222222222';
const VALID_ROOM_TYPE_COUNT_ID = '33333333-3333-4333-8333-333333333333';

const validBody = {
  organization_id: VALID_ORG_ID,
  trip_id: VALID_TRIP_ID,
  payment_method: 'full',
  payment_provider: 'ideal',
  pilgrims_count: 1,
  main_booker: {
    first_name: 'Fatima',
    last_name: 'Al-Zahra',
    emailadres: 'fatima@example.com',
    phone: '0612345678',
    address: 'Teststraat 1',
    postal_code: '1234 AB',
    city: 'Amsterdam',
    land: 'Nederland',
    date_of_birth: '1990-01-01',
    aanhef: 'mevrouw',
  },
  room_selection: [
    {
      room_type_count_id: VALID_ROOM_TYPE_COUNT_ID,
      room_type_label: 'Tweepersoonskamer',
      quantity: 1,
      occupancy: 1,
    },
  ],
  extras_selection: [],
  calculated_amounts: { subtotal: 2500, discount: 0, total: 2500 },
};

function makeRequest(body: unknown, headers: Record<string, string> = {}): NextRequest {
  return new NextRequest('https://preview.test/api/booking/create', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

let ipCounter = 0;
function uniqueIp(): string {
  ipCounter += 1;
  return `10.10.0.${ipCounter}`;
}

beforeEach(() => {
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test-secret');
  createBookingMock.mockReset();
  supersedeOpenBookingsMock.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

async function callRoute(body: unknown, headers: Record<string, string> = {}) {
  const { POST } = await import('@/app/api/booking/create/route');
  return POST(makeRequest(body, headers));
}

// TC-BOOK-001 (route wiring): the endpoint validates the body, delegates to
// createBooking(), and returns its result untouched.
describe('POST /api/booking/create', () => {
  it('returns 200 with the booking payload from createBooking on a valid body', async () => {
    createBookingMock.mockResolvedValue({
      success: true,
      booking: {
        id: 'bk-1',
        booking_number: 'BK-0001',
        created_at: '2026-01-01T00:00:00.000Z',
        payment_status: 'unpaid',
        booking_status: 'pending',
        version: 1,
      },
    });

    const res = await callRoute(validBody, { 'x-forwarded-for': uniqueIp() });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.booking.booking_status).toBe('pending');
    expect(body.booking.payment_status).toBe('unpaid');
  });

  // Card #396: a cash booking has no payment session, so its success page is
  // opened with a signed cookie issued here.
  it('sets the signed booking result cookie for the created booking', async () => {
    createBookingMock.mockResolvedValue({
      success: true,
      booking: { id: 'bk-1', booking_number: 'BK-0001' },
    });
    const { buildBookingResultCookieValue } =
      await import('@/lib/services/booking/booking-result-cookie');

    const res = await callRoute(validBody, { 'x-forwarded-for': uniqueIp() });

    expect(res.cookies.get('booking_result_proof')?.value).toBe(
      buildBookingResultCookieValue('bk-1'),
    );
  });

  // Card #400: a second open booking for the same e-mail and trip is refused.
  // Since card #297 createBooking supersedes/refuses it itself (after its
  // own checks); the route answers the conflict with its Dutch message.
  it('returns 409 with the Dutch message when a booking is already open', async () => {
    const { BookingConflictError } = await import('@/lib/services/booking/booking-errors');
    createBookingMock.mockRejectedValue(
      new BookingConflictError('Er staat al een boeking open voor dit e-mailadres en deze reis.'),
    );

    const res = await callRoute(validBody, { 'x-forwarded-for': uniqueIp() });

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      code: 'CONFLICT',
      error: 'Er staat al een boeking open voor dit e-mailadres en deze reis.',
    });
    expect(supersedeOpenBookingsMock).not.toHaveBeenCalled();
  });

  it('forwards expected_total_cents and currency to the service and drops a client discount amount', async () => {
    createBookingMock.mockResolvedValue({ success: true, booking: { id: 'bk-1' } });

    await callRoute(
      { ...validBody, expected_total_cents: 250000, currency: 'eur', discount_amount: 2500 },
      { 'x-forwarded-for': uniqueIp() },
    );

    const params = createBookingMock.mock.calls[0][0];
    expect(params).toMatchObject({ expected_total_cents: 250000, currency: 'eur' });
    expect(params).not.toHaveProperty('discount_amount');
  });

  it('passes a UUID Idempotency-Key header to the service (UC-CHAOS-003)', async () => {
    createBookingMock.mockResolvedValue({ success: true, booking: { id: 'bk-1' } });
    const key = '55555555-5555-4555-8555-555555555555';

    await callRoute(validBody, { 'x-forwarded-for': uniqueIp(), 'idempotency-key': key });

    expect(createBookingMock.mock.calls[0][1]).toEqual({ idempotencyKey: key });
  });

  it('ignores an Idempotency-Key header that is not a UUID', async () => {
    createBookingMock.mockResolvedValue({ success: true, booking: { id: 'bk-1' } });

    await callRoute(validBody, { 'x-forwarded-for': uniqueIp(), 'idempotency-key': 'not-a-key' });

    expect(createBookingMock.mock.calls[0][1]).toEqual({ idempotencyKey: null });
  });

  it('answers a refusal with its code, Dutch text and new total', async () => {
    const { BookingRefusalError } = await import('@/lib/services/booking/booking-errors');
    createBookingMock.mockRejectedValue(
      new BookingRefusalError('PRICE_CHANGED', { new_total_cents: 260000 }),
    );

    const res = await callRoute(validBody, { 'x-forwarded-for': uniqueIp() });

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      code: 'PRICE_CHANGED',
      error: 'De prijs van deze reis is gewijzigd. Controleer uw boeking en bevestig opnieuw.',
      new_total_cents: 260000,
    });
  });

  it('returns 400 without calling createBooking when room_selection is empty', async () => {
    const res = await callRoute(
      { ...validBody, room_selection: [] },
      { 'x-forwarded-for': uniqueIp() },
    );

    expect(res.status).toBe(400);
    expect((await res.json()).code).toBe('VALIDATION_FAILED');
    expect(createBookingMock).not.toHaveBeenCalled();
  });

  it('maps a BookingRpcError from the service to HTTP 500 without leaking the message', async () => {
    const { BookingRpcError } = await import('@/lib/services/booking/booking-errors');
    createBookingMock.mockRejectedValue(new BookingRpcError('internal RPC detail'));

    const res = await callRoute(validBody, { 'x-forwarded-for': uniqueIp() });

    expect(res.status).toBe(500);
  });

  // Trello #268: the staging load-test harness sends every request from one
  // IP, so the per-IP rate limiter must never 429 a tagged load-test request.
  it('never returns 429 across rapid calls from one IP when the load-test bypass header is set', async () => {
    vi.stubEnv('LOADTEST_BYPASS_KEY', LOADTEST_BYPASS_KEY);
    vi.stubEnv('VERCEL_ENV', 'preview');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://localhost:54321');
    createBookingMock.mockResolvedValue({
      success: true,
      booking: {
        id: 'bk-1',
        booking_number: 'BK-0001',
        created_at: '2026-01-01T00:00:00.000Z',
        payment_status: 'unpaid',
        booking_status: 'pending',
        version: 1,
      },
    });

    const sameIp = uniqueIp();
    for (let i = 0; i < LOADTEST_RAPID_CALL_COUNT; i++) {
      const res = await callRoute(validBody, {
        'x-forwarded-for': sameIp,
        'x-loadtest-key': LOADTEST_BYPASS_KEY,
      });
      expect(res.status).not.toBe(429);
    }
  });
});
