import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  cashSuccessUrl,
  patchPaymentProvider,
  retryPayment,
  startStripeCheckout,
} from '@/lib/services/booking/booking-payment-retry';

function jsonResponse(body: unknown, ok = true): Response {
  return { ok, json: () => Promise.resolve(body) } as Response;
}

const fetchMock = vi.fn();
const originalLocation = window.location;

function stubLocation(hostname: string) {
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: { hostname, href: '' },
  });
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  stubLocation('localhost');
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
});

describe('patchPaymentProvider', () => {
  it('PATCHes the chosen provider onto the booking', async () => {
    fetchMock.mockResolvedValue(jsonResponse({}));

    await patchPaymentProvider('booking-1', 'ideal');

    expect(fetchMock).toHaveBeenCalledWith('/api/booking/booking-1/payment-method', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ payment_provider: 'ideal' }),
    });
  });

  it('throws the API error message when the PATCH fails', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: 'Boeking niet gevonden' }, false));

    await expect(patchPaymentProvider('booking-1', 'ideal')).rejects.toThrow(
      'Boeking niet gevonden',
    );
  });
});

describe('startStripeCheckout', () => {
  it('returns the checkout url from the POST response', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ url: 'https://checkout.stripe.test/s1' }));

    await expect(startStripeCheckout('booking-1', 'deposit')).resolves.toBe(
      'https://checkout.stripe.test/s1',
    );
    expect(fetchMock).toHaveBeenCalledWith('/api/booking/booking-1/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ payment_method: 'deposit' }),
    });
  });

  it('throws when the response carries no url', async () => {
    fetchMock.mockResolvedValue(jsonResponse({}));

    await expect(startStripeCheckout('booking-1', 'full')).rejects.toThrow(
      'Geen checkout URL ontvangen',
    );
  });
});

describe('cashSuccessUrl', () => {
  it('builds the bare success path off the shared booking hosts', () => {
    expect(cashSuccessUrl('booking-1', 'demo-org')).toBe(
      '/booking/success?booking_id=booking-1&method=cash',
    );
  });
});

describe('retryPayment', () => {
  const request = {
    bookingId: 'booking-1',
    orgSlug: 'demo-org',
    selectedProvider: 'ideal',
    paymentMethod: 'full',
  };

  it('patches the provider, then redirects to the Stripe checkout url', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({}))
      .mockResolvedValueOnce(jsonResponse({ url: 'https://checkout.stripe.test/s2' }));

    await retryPayment(request);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(window.location.href).toBe('https://checkout.stripe.test/s2');
  });

  it('skips Stripe and lands on the cash success page for cash', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({}));

    await retryPayment({ ...request, selectedProvider: 'cash' });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(window.location.href).toBe('/booking/success?booking_id=booking-1&method=cash');
  });
});
