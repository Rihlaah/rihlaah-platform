import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const processCheckoutMock = vi.fn();

vi.mock('@/lib/services/booking/booking-checkout-service', () => ({
  processCheckout: processCheckoutMock,
}));

function makeRequest(
  body: unknown,
  headers: Record<string, string> = {},
): { req: NextRequest; params: Promise<{ bookingId: string }> } {
  const req = new NextRequest('https://preview.test/api/booking/bk-1/checkout', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  return { req, params: Promise.resolve({ bookingId: 'bk-1' }) };
}

async function callRoute(body: unknown, headers: Record<string, string> = {}) {
  const { POST } = await import('@/app/api/booking/[bookingId]/checkout/route');
  const { req, params } = makeRequest(body, headers);
  return POST(req, { params });
}

let ipCounter = 0;
function uniqueIp(): string {
  ipCounter += 1;
  return `10.0.0.${ipCounter}`;
}

beforeEach(() => {
  processCheckoutMock.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('POST /api/booking/[bookingId]/checkout', () => {
  it('returns 200 with the url and session_id from processCheckout', async () => {
    processCheckoutMock.mockResolvedValue({
      url: 'https://checkout.stripe.com/c/pay/cs_test_1',
      session_id: 'cs_test_1',
    });

    const res = await callRoute({ payment_method: 'full' }, { 'x-forwarded-for': uniqueIp() });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({
      url: 'https://checkout.stripe.com/c/pay/cs_test_1',
      session_id: 'cs_test_1',
    });
    expect(processCheckoutMock).toHaveBeenCalledWith(
      expect.objectContaining({ bookingId: 'bk-1', paymentMethod: 'full' }),
    );
  });

  it('returns 400 for an invalid payment_method value', async () => {
    const res = await callRoute({ payment_method: 'crypto' }, { 'x-forwarded-for': uniqueIp() });

    expect(res.status).toBe(400);
    expect(processCheckoutMock).not.toHaveBeenCalled();
  });

  it('maps a BookingConflictError from the service to HTTP 409', async () => {
    const { BookingConflictError } = await import('@/lib/services/booking/booking-errors');
    processCheckoutMock.mockRejectedValue(new BookingConflictError('Already paid'));

    const res = await callRoute({ payment_method: 'full' }, { 'x-forwarded-for': uniqueIp() });

    expect(res.status).toBe(409);
  });

  // TC-BOOK-008: 10 checkout requests per IP per 15 minutes; the 11th is
  // rejected with 429 before processCheckout is even called.
  it('rate-limits to 10 requests per IP per 15 minutes, rejecting the 11th with 429', async () => {
    processCheckoutMock.mockResolvedValue({
      url: 'https://checkout.stripe.com/c/pay/cs',
      session_id: 'cs',
    });
    const ip = uniqueIp();
    const REQUESTS_WITHIN_LIMIT = 10;

    for (let i = 0; i < REQUESTS_WITHIN_LIMIT; i++) {
      const res = await callRoute({ payment_method: 'full' }, { 'x-forwarded-for': ip });
      expect(res.status).toBe(200);
    }

    const eleventh = await callRoute({ payment_method: 'full' }, { 'x-forwarded-for': ip });
    expect(eleventh.status).toBe(429);
    expect(processCheckoutMock).toHaveBeenCalledTimes(REQUESTS_WITHIN_LIMIT);
  });
});
