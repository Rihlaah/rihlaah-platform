import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const updateBookingPaymentProviderMock = vi.fn();

vi.mock('@/lib/services/booking/booking-payment-method-service', () => ({
  updateBookingPaymentProvider: updateBookingPaymentProviderMock,
}));

function makeRequest(
  body: unknown,
  headers: Record<string, string> = {},
): { req: NextRequest; params: Promise<{ bookingId: string }> } {
  const req = new NextRequest('https://preview.test/api/booking/bk-1/payment-method', {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  return { req, params: Promise.resolve({ bookingId: 'bk-1' }) };
}

async function callRoute(body: unknown, headers: Record<string, string> = {}) {
  const { PATCH } = await import('@/app/api/booking/[bookingId]/payment-method/route');
  const { req, params } = makeRequest(body, headers);
  return PATCH(req, { params });
}

let ipCounter = 0;
function uniqueIp(): string {
  ipCounter += 1;
  return `10.1.0.${ipCounter}`;
}

beforeEach(() => {
  updateBookingPaymentProviderMock.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('PATCH /api/booking/[bookingId]/payment-method', () => {
  it('returns 200 and updates the stored payment provider', async () => {
    updateBookingPaymentProviderMock.mockResolvedValue(undefined);

    const res = await callRoute(
      { payment_provider: 'bancontact' },
      { 'x-forwarded-for': uniqueIp() },
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(updateBookingPaymentProviderMock).toHaveBeenCalledWith('bk-1', 'bancontact');
  });

  it.each(['ideal', 'bancontact', 'creditcard', 'online', 'cash'])(
    'accepts the canonical provider value %s',
    async (provider) => {
      updateBookingPaymentProviderMock.mockResolvedValue(undefined);

      const res = await callRoute(
        { payment_provider: provider },
        { 'x-forwarded-for': uniqueIp() },
      );

      expect(res.status).toBe(200);
    },
  );

  it('returns 400 for an unrecognized payment_provider value', async () => {
    const res = await callRoute({ payment_provider: 'sofort' }, { 'x-forwarded-for': uniqueIp() });

    expect(res.status).toBe(400);
    expect(updateBookingPaymentProviderMock).not.toHaveBeenCalled();
  });

  it('maps a BookingConflictError from the service to HTTP 409', async () => {
    const { BookingConflictError } = await import('@/lib/services/booking/booking-errors');
    updateBookingPaymentProviderMock.mockRejectedValue(
      new BookingConflictError('Booking can no longer be retried'),
    );

    const res = await callRoute({ payment_provider: 'ideal' }, { 'x-forwarded-for': uniqueIp() });

    expect(res.status).toBe(409);
  });

  it('maps a BookingNotFoundError from the service to HTTP 404', async () => {
    const { BookingNotFoundError } = await import('@/lib/services/booking/booking-errors');
    updateBookingPaymentProviderMock.mockRejectedValue(
      new BookingNotFoundError('Booking not found'),
    );

    const res = await callRoute({ payment_provider: 'ideal' }, { 'x-forwarded-for': uniqueIp() });

    expect(res.status).toBe(404);
  });

  it('rate-limits to 10 requests per IP per 15 minutes, rejecting the 11th with 429', async () => {
    updateBookingPaymentProviderMock.mockResolvedValue(undefined);
    const ip = uniqueIp();
    const REQUESTS_WITHIN_LIMIT = 10;

    for (let i = 0; i < REQUESTS_WITHIN_LIMIT; i++) {
      const res = await callRoute({ payment_provider: 'ideal' }, { 'x-forwarded-for': ip });
      expect(res.status).toBe(200);
    }

    const eleventh = await callRoute({ payment_provider: 'ideal' }, { 'x-forwarded-for': ip });
    expect(eleventh.status).toBe(429);
    expect(updateBookingPaymentProviderMock).toHaveBeenCalledTimes(REQUESTS_WITHIN_LIMIT);
  });
});
