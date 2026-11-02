import { describe, expect, it, vi } from 'vitest';

import { mollieFetch } from '@/lib/services/payments/mollie/client';
import {
  MollieAuthError,
  MollieTransientError,
  MollieValidationError,
} from '@/lib/services/payments/types';

const TOKEN = 'access_SECRET_token_value';
const HTTP_OK = 200;
const HTTP_CREATED = 201;
const HTTP_UNAUTHORIZED = 401;
const HTTP_UNPROCESSABLE = 422;
const HTTP_TOO_MANY_REQUESTS = 429;
const HTTP_INTERNAL = 500;
const HTTP_BAD_GATEWAY = 502;
const HTTP_UNAVAILABLE = 503;

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function captureError(promise: Promise<unknown>): Promise<Error> {
  try {
    await promise;
  } catch (error) {
    return error as Error;
  }
  throw new Error('expected a rejection');
}

describe('mollieFetch', () => {
  it('POSTs JSON with the bearer token and returns the parsed body', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(HTTP_CREATED, { id: 'tr_1' }));

    const result = await mollieFetch<{ id: string }>('/v2/payments', {
      token: TOKEN,
      method: 'POST',
      body: { description: 'x' },
      fetchImpl,
    });

    expect(result).toEqual({ id: 'tr_1' });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.mollie.com/v2/payments');
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({
      Authorization: `Bearer ${TOKEN}`,
      'Content-Type': 'application/json',
    });
    expect(init.body).toBe(JSON.stringify({ description: 'x' }));
  });

  it('adds ?testmode=true on GET requests in test mode', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(HTTP_OK, { id: 'tr_1' }));

    await mollieFetch('/v2/payments/tr_1', { token: TOKEN, testmode: true, fetchImpl });

    expect((fetchImpl.mock.calls[0] as unknown as [string])[0]).toBe(
      'https://api.mollie.com/v2/payments/tr_1?testmode=true',
    );
  });

  it('merges testmode into a GET path that already has a query string', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(HTTP_OK, { _embedded: { methods: [] } }));

    await mollieFetch('/v2/methods/all?profileId=pfl_1', {
      token: TOKEN,
      testmode: true,
      fetchImpl,
    });

    expect((fetchImpl.mock.calls[0] as unknown as [string])[0]).toBe(
      'https://api.mollie.com/v2/methods/all?profileId=pfl_1&testmode=true',
    );
  });

  it('maps 401 to MollieAuthError without leaking the token', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(HTTP_UNAUTHORIZED, { detail: `bad token ${TOKEN}` }),
    );

    const error = await captureError(mollieFetch('/v2/payments', { token: TOKEN, fetchImpl }));

    expect(error).toBeInstanceOf(MollieAuthError);
    expect(error.message).not.toContain(TOKEN);
  });

  it('maps 422 to MollieValidationError with field and detail', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(HTTP_UNPROCESSABLE, {
        status: HTTP_UNPROCESSABLE,
        title: 'Unprocessable Entity',
        detail: 'The amount is lower than the minimum',
        field: 'amount',
      }),
    );

    const error = await captureError(mollieFetch('/v2/payments', { token: TOKEN, fetchImpl }));

    expect(error).toBeInstanceOf(MollieValidationError);
    expect((error as MollieValidationError).field).toBe('amount');
    expect((error as MollieValidationError).detail).toBe('The amount is lower than the minimum');
    expect(error.message).not.toContain(TOKEN);
  });

  it.each([HTTP_INTERNAL, HTTP_BAD_GATEWAY, HTTP_UNAVAILABLE, HTTP_TOO_MANY_REQUESTS])(
    'maps %i to MollieTransientError',
    async (status) => {
      const fetchImpl = vi.fn(async () => jsonResponse(status, {}));

      const error = await captureError(mollieFetch('/v2/payments', { token: TOKEN, fetchImpl }));

      expect(error).toBeInstanceOf(MollieTransientError);
      expect(error.message).not.toContain(TOKEN);
    },
  );

  it('maps a network failure to MollieTransientError', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError(`fetch failed for ${TOKEN}`);
    });

    const error = await captureError(mollieFetch('/v2/payments', { token: TOKEN, fetchImpl }));

    expect(error).toBeInstanceOf(MollieTransientError);
    expect(error.message).toBe('Mollie request failed');
  });

  it('maps a timeout to MollieTransientError', async () => {
    const fetchImpl = vi.fn(
      (_url: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    );

    const error = await captureError(
      mollieFetch('/v2/payments', { token: TOKEN, fetchImpl, timeoutMs: 5 }),
    );

    expect(error).toBeInstanceOf(MollieTransientError);
    expect(error.message).toBe('Mollie request timed out');
  });
});
