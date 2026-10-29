import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const processCheckoutMock = vi.fn();
const sendAlertMock = vi.fn();

vi.mock('@/lib/services/booking/booking-checkout-service', () => ({
  processCheckout: processCheckoutMock,
}));
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: sendAlertMock }));

let ipCounter = 0;

async function callRoute() {
  ipCounter += 1;
  const { POST } = await import('@/app/api/booking/[bookingId]/checkout/route');
  const req = new NextRequest('https://preview.test/api/booking/bk-9/checkout', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.9.0.${ipCounter}` },
    body: JSON.stringify({ payment_method: 'full' }),
  });
  return POST(req, { params: Promise.resolve({ bookingId: 'bk-9' }) });
}

beforeEach(() => {
  processCheckoutMock.mockReset().mockRejectedValue(new Error('No such account: acct_x'));
  sendAlertMock.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('POST /api/booking/[bookingId]/checkout failure handling (card #319)', () => {
  it('answers 500 without leaking the exception and logs it with the booking id', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    const res = await callRoute();

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({
      code: 'INTERNAL',
      error: 'Er is een fout opgetreden. Probeer het later opnieuw.',
    });
    expect(consoleError).toHaveBeenCalledWith(
      '[api-error]',
      expect.objectContaining({
        context: 'booking/checkout',
        bookingId: 'bk-9',
        message: 'No such account: acct_x',
      }),
    );
  });

  it('waits for the P1 alert to be delivered before answering', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let alertDelivered = false;
    sendAlertMock.mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      alertDelivered = true;
    });

    await callRoute();

    expect(sendAlertMock).toHaveBeenCalledWith(
      expect.objectContaining({
        severity: 'P1',
        eventKey: 'api.booking.checkout.unhandled',
        bookingId: 'bk-9',
      }),
    );
    expect(alertDelivered).toBe(true);
  });
});
