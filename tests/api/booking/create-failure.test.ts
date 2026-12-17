import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const createBookingMock = vi.fn();
const sendAlertMock = vi.fn();

// Card #756: public pages are on for these cases; a plain function survives every mock reset.
vi.mock('@/lib/services/sites/public-pages-rule', () => ({
  arePublicPagesOff: async () => false,
}));

vi.mock('@/lib/services/booking/open-booking-guard', () => ({
  supersedeOpenBookingsForEmail: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('@/lib/services/booking/booking-create-service', () => ({
  createBooking: createBookingMock,
}));
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: sendAlertMock }));

const validBody = {
  organization_id: '11111111-1111-4111-8111-111111111111',
  trip_id: '22222222-2222-4222-8222-222222222222',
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
      room_type_count_id: '33333333-3333-4333-8333-333333333333',
      room_type_label: 'Tweepersoonskamer',
      quantity: 1,
      occupancy: 1,
    },
  ],
  extras_selection: [],
  calculated_amounts: { subtotal: 2500, discount: 0, total: 2500 },
};

let ipCounter = 0;

async function callRoute() {
  ipCounter += 1;
  const { POST } = await import('@/app/api/booking/create/route');
  return POST(
    new NextRequest('https://preview.test/api/booking/create', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.8.0.${ipCounter}` },
      body: JSON.stringify(validBody),
    }),
  );
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  createBookingMock.mockReset().mockRejectedValue(new Error('boom'));
  sendAlertMock.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('POST /api/booking/create failure handling (card #430)', () => {
  it('answers 500 and sends a P1 alert', async () => {
    const res = await callRoute();

    expect(res.status).toBe(500);
    expect(sendAlertMock).toHaveBeenCalledWith(
      expect.objectContaining({ severity: 'P1', eventKey: 'api.booking.create.unhandled' }),
    );
  });

  it('waits for the P1 alert to be delivered before answering', async () => {
    let alertDelivered = false;
    sendAlertMock.mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      alertDelivered = true;
    });

    await callRoute();

    expect(alertDelivered).toBe(true);
  });

  it('answers a discount refusal with 409 and sends no P1 alert', async () => {
    const { BookingRefusalError } = await import('@/lib/services/booking/booking-errors');
    createBookingMock.mockRejectedValue(new BookingRefusalError('DISCOUNT_EXHAUSTED'));

    const res = await callRoute();

    expect(res.status).toBe(409);
    expect((await res.json()).code).toBe('DISCOUNT_EXHAUSTED');
    expect(sendAlertMock).not.toHaveBeenCalled();
  });
});
