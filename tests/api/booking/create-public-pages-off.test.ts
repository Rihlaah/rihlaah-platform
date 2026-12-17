import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BookingRefusalError } from '@/lib/services/booking/booking-errors';

// Card #756: the booking form of the public booking page posts here. For an organization whose
// website runs on the site API nothing is created: the answer is the one an unknown trip gets
// (409 TRIP_NOT_BOOKABLE), so the refusal tells nothing about the reason.

const mocks = vi.hoisted(() => ({
  arePublicPagesOff: vi.fn(),
  createBooking: vi.fn(),
  consumeSharedRateLimit: vi.fn(),
}));

vi.mock('@/lib/services/sites/public-pages-rule', () => ({
  arePublicPagesOff: mocks.arePublicPagesOff,
}));
vi.mock('@/lib/services/booking/booking-create-service', () => ({
  createBooking: mocks.createBooking,
}));
vi.mock('@/lib/helpers/shared-rate-limit', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  consumeSharedRateLimit: mocks.consumeSharedRateLimit,
}));

const { POST } = await import('@/app/api/booking/create/route');

const ORGANIZATION_ID = '11111111-1111-4111-8111-111111111111';
const TRIP_ID = '22222222-2222-4222-8222-222222222222';
const ROOM_TYPE_COUNT_ID = '33333333-3333-4333-8333-333333333333';

const VALID_BODY = {
  organization_id: ORGANIZATION_ID,
  trip_id: TRIP_ID,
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
      room_type_count_id: ROOM_TYPE_COUNT_ID,
      room_type_label: 'Tweepersoonskamer',
      quantity: 1,
      occupancy: 1,
    },
  ],
  extras_selection: [],
  calculated_amounts: { subtotal: 2500, discount: 0, total: 2500 },
};

function createRequest(body: unknown): NextRequest {
  return new NextRequest('https://app.rihlaah.test/api/booking/create', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.7' },
    body: JSON.stringify(body),
  });
}

async function answerOf(body: unknown) {
  const response = await POST(createRequest(body));
  return { status: response.status, body: await response.json(), response };
}

beforeEach(() => {
  vi.clearAllMocks();
  // The signing secret of the booking cookies.
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test-secret');
  mocks.arePublicPagesOff.mockResolvedValue(false);
  mocks.consumeSharedRateLimit.mockResolvedValue({ allowed: true, retryAfterSeconds: 0 });
  mocks.createBooking.mockResolvedValue({ success: true, booking: { id: 'booking-1' } });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('POST /api/booking/create with public pages on', () => {
  it('creates the booking', async () => {
    const { status } = await answerOf(VALID_BODY);

    expect(status).toBe(200);
    expect(mocks.arePublicPagesOff).toHaveBeenCalledWith(ORGANIZATION_ID);
    expect(mocks.createBooking).toHaveBeenCalledOnce();
  });
});

describe('POST /api/booking/create with public pages off', () => {
  beforeEach(() => {
    mocks.arePublicPagesOff.mockResolvedValue(true);
  });

  it('answers like a trip that does not exist, and creates nothing', async () => {
    const gated = await answerOf(VALID_BODY);
    mocks.arePublicPagesOff.mockResolvedValue(false);
    mocks.createBooking.mockRejectedValue(new BookingRefusalError('TRIP_NOT_BOOKABLE'));

    const unknownTrip = await answerOf(VALID_BODY);

    expect(gated.status).toBe(409);
    expect(gated.body).toMatchObject({ code: 'TRIP_NOT_BOOKABLE' });
    expect({ status: gated.status, body: gated.body }).toEqual({
      status: unknownTrip.status,
      body: unknownTrip.body,
    });
  });

  it('never calls the booking service and sets no booking cookie', async () => {
    const { response } = await answerOf(VALID_BODY);

    expect(mocks.createBooking).not.toHaveBeenCalled();
    expect(response.cookies.getAll()).toEqual([]);
  });

  it('still refuses an invalid body as before, without asking about public pages', async () => {
    const { status, body } = await answerOf({ ...VALID_BODY, trip_id: 'not-a-uuid' });

    expect(status).toBe(400);
    expect(body).toMatchObject({ code: 'VALIDATION_FAILED' });
    expect(mocks.arePublicPagesOff).not.toHaveBeenCalled();
  });
});
