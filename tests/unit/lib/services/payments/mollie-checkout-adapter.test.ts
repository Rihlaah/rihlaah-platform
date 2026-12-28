import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getMolliePaymentSnapshot,
  startMollieCheckout,
} from '@/lib/services/payments/mollie-checkout-adapter';
import { PaymentConfigError } from '@/lib/services/payments/types';

const HTTP_OK = 200;
const getAccessToken = vi.fn(async () => 'access_1');

function paymentResponse(status: string, checkoutHref?: string): Response {
  const links = checkoutHref ? { checkout: { href: checkoutHref } } : {};
  return new Response(JSON.stringify({ id: 'tr_1', status, _links: links }), { status: HTTP_OK });
}

const INPUT = {
  organization: { mollie_profile_id: 'pfl_1' },
  booking: {
    id: 'bk-1',
    booking_number: 'BK-0001',
    organization_id: 'org-1',
    payment_provider: 'cash',
  },
  paymentAmount: 12.34,
  paymentMethod: undefined,
  customerEmail: null,
  returnBaseUrl: 'https://book.test',
  paymentId: 'pay-1',
};

beforeEach(() => {
  process.env.MOLLIE_WEBHOOK_BASE_URL = 'https://backend.test/functions/v1';
});

afterEach(() => {
  vi.clearAllMocks();
  delete process.env.MOLLIE_MODE;
});

describe('startMollieCheckout', () => {
  it('omits method for cash and defaults payment_method metadata to full', async () => {
    const fetchImpl = vi.fn(async () => paymentResponse('open', 'https://mollie.test/c'));

    await startMollieCheckout(INPUT, { fetchImpl, getAccessToken });

    const init = (fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1];
    const body = JSON.parse(String(init.body));
    expect(body.method).toBeUndefined();
    expect(body.amount).toEqual({ currency: 'EUR', value: '12.34' });
    expect(body.metadata.payment_method).toBe('full');
  });

  it('asks Mollie for the Dutch checkout unless a locale is given', async () => {
    const fetchImpl = vi.fn(async () => paymentResponse('open', 'https://mollie.test/c'));

    await startMollieCheckout(INPUT, { fetchImpl, getAccessToken });

    const init = (fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(JSON.parse(String(init.body)).locale).toBe('nl_NL');
  });

  it('asks Mollie for the checkout in the locale of the booker', async () => {
    const fetchImpl = vi.fn(async () => paymentResponse('open', 'https://mollie.test/c'));

    await startMollieCheckout({ ...INPUT, paymentLocale: 'en_GB' }, { fetchImpl, getAccessToken });

    const init = (fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(JSON.parse(String(init.body)).locale).toBe('en_GB');
  });

  it('sends testmode false when MOLLIE_MODE is live', async () => {
    process.env.MOLLIE_MODE = 'live';
    const fetchImpl = vi.fn(async () => paymentResponse('open', 'https://mollie.test/c'));

    await startMollieCheckout(INPUT, { fetchImpl, getAccessToken });

    const init = (fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(JSON.parse(String(init.body)).testmode).toBe(false);
  });

  it('throws PaymentConfigError when MOLLIE_WEBHOOK_BASE_URL is missing', async () => {
    delete process.env.MOLLIE_WEBHOOK_BASE_URL;
    const fetchImpl = vi.fn();

    await expect(startMollieCheckout(INPUT, { fetchImpl, getAccessToken })).rejects.toBeInstanceOf(
      PaymentConfigError,
    );
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe('getMolliePaymentSnapshot', () => {
  it.each([
    ['open', 'initiated'],
    ['pending', 'initiated'],
    ['authorized', 'initiated'],
    ['paid', 'paid'],
    ['failed', 'failed'],
    ['canceled', 'failed'],
    ['expired', 'failed'],
  ])('normalizes Mollie status %s to %s', async (status, normalized) => {
    const fetchImpl = vi.fn(async () => paymentResponse(status));

    const snapshot = await getMolliePaymentSnapshot('org-1', 'tr_1', { fetchImpl, getAccessToken });

    expect(snapshot).toEqual({ normalized, externalStatus: status, checkoutUrl: undefined });
  });

  it('reads the payment in test mode and returns the open checkout link', async () => {
    const fetchImpl = vi.fn(async () => paymentResponse('open', 'https://mollie.test/c'));

    const snapshot = await getMolliePaymentSnapshot('org-1', 'tr_1', { fetchImpl, getAccessToken });

    expect((fetchImpl.mock.calls[0] as unknown as [string])[0]).toBe(
      'https://api.mollie.com/v2/payments/tr_1?testmode=true',
    );
    expect(snapshot.checkoutUrl).toBe('https://mollie.test/c');
  });
});
