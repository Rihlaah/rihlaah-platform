import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  buildPaymentStatusUrl,
  fetchPaymentStatus,
} from '@/lib/services/payment/payment-status-client';

const SUPABASE_URL = 'https://project.supabase.co';
const PAYMENT_ID = '11111111-1111-4111-8111-111111111111';
const BOOKING_ID = '22222222-2222-4222-8222-222222222222';

const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const HTTP_TOO_MANY_REQUESTS = 429;
const HTTP_SERVER_ERROR = 500;
const HTTP_UNAVAILABLE = 503;

const PAID_BODY = {
  booking_id: BOOKING_ID,
  payment_id: PAYMENT_ID,
  processor: 'mollie',
  normalized: 'paid',
  external_status: 'paid',
};

function stubFetch(response: Response | Error) {
  const fetchMock = vi.fn(async () => {
    if (response instanceof Error) {
      throw response;
    }
    return response;
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('buildPaymentStatusUrl', () => {
  it('queries by payment_id and pins the function region', () => {
    expect(buildPaymentStatusUrl(SUPABASE_URL, { paymentId: PAYMENT_ID })).toBe(
      `${SUPABASE_URL}/functions/v1/payment-status?payment_id=${PAYMENT_ID}&forceFunctionRegion=eu-central-1`,
    );
  });

  it('falls back to booking_id when there is no payment id', () => {
    expect(buildPaymentStatusUrl(`${SUPABASE_URL}/`, { bookingId: BOOKING_ID })).toBe(
      `${SUPABASE_URL}/functions/v1/payment-status?booking_id=${BOOKING_ID}&forceFunctionRegion=eu-central-1`,
    );
  });

  it('prefers payment_id when both are given', () => {
    const url = buildPaymentStatusUrl(SUPABASE_URL, {
      paymentId: PAYMENT_ID,
      bookingId: BOOKING_ID,
    });
    expect(url).toContain(`payment_id=${PAYMENT_ID}`);
    expect(url).not.toContain('booking_id=');
  });
});

describe('fetchPaymentStatus', () => {
  it('returns the typed status on 200', async () => {
    stubFetch(jsonResponse(PAID_BODY));
    await expect(
      fetchPaymentStatus({ paymentId: PAYMENT_ID }, { supabaseUrl: SUPABASE_URL }),
    ).resolves.toEqual({ kind: 'found', status: PAID_BODY });
  });

  it('sends no auth header and bypasses the fetch cache', async () => {
    const fetchMock = stubFetch(jsonResponse(PAID_BODY));
    await fetchPaymentStatus({ paymentId: PAYMENT_ID }, { supabaseUrl: SUPABASE_URL });

    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.cache).toBe('no-store');
    expect(init.headers).toBeUndefined();
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('maps 404 to not_found', async () => {
    stubFetch(jsonResponse({ error: { message: 'Payment not found' } }, HTTP_NOT_FOUND));
    await expect(
      fetchPaymentStatus({ paymentId: PAYMENT_ID }, { supabaseUrl: SUPABASE_URL }),
    ).resolves.toEqual({ kind: 'not_found' });
  });

  it('maps 400 (bad uuid) to not_found', async () => {
    stubFetch(jsonResponse({ error: { message: 'Invalid id' } }, HTTP_BAD_REQUEST));
    await expect(
      fetchPaymentStatus({ paymentId: 'nope' }, { supabaseUrl: SUPABASE_URL }),
    ).resolves.toEqual({ kind: 'not_found' });
  });

  it.each([HTTP_SERVER_ERROR, HTTP_UNAVAILABLE, HTTP_TOO_MANY_REQUESTS])(
    'maps HTTP %i to unavailable',
    async (status) => {
      stubFetch(jsonResponse({ error: { message: 'down' } }, status));
      await expect(
        fetchPaymentStatus({ paymentId: PAYMENT_ID }, { supabaseUrl: SUPABASE_URL }),
      ).resolves.toEqual({ kind: 'unavailable' });
    },
  );

  it('maps a timeout to unavailable', async () => {
    stubFetch(new DOMException('The operation was aborted due to timeout', 'TimeoutError'));
    await expect(
      fetchPaymentStatus({ paymentId: PAYMENT_ID }, { supabaseUrl: SUPABASE_URL, timeoutMs: 1 }),
    ).resolves.toEqual({ kind: 'unavailable' });
  });

  it('maps an unexpected body to unavailable', async () => {
    stubFetch(jsonResponse({ normalized: 'weird' }));
    await expect(
      fetchPaymentStatus({ paymentId: PAYMENT_ID }, { supabaseUrl: SUPABASE_URL }),
    ).resolves.toEqual({ kind: 'unavailable' });
  });

  it('returns unavailable without calling fetch when no id is given', async () => {
    const fetchMock = stubFetch(jsonResponse(PAID_BODY));
    await expect(fetchPaymentStatus({}, { supabaseUrl: SUPABASE_URL })).resolves.toEqual({
      kind: 'unavailable',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
