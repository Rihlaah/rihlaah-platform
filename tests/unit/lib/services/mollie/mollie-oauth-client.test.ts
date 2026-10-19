import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  exchangeAuthorizationCode,
  revokeRefreshToken,
} from '@/lib/services/mollie/mollie-oauth-client';
import { MollieAuthError, MollieTransientError } from '@/lib/services/payments/types';

const CONFIG = {
  clientId: 'app_client',
  clientSecret: 'secret',
  redirectUri: 'https://app.test/api/organizer/mollie-connect/callback',
};
const BASIC = `Basic ${Buffer.from('app_client:secret').toString('base64')}`;

const HTTP_OK = 200;
const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const HTTP_BAD_GATEWAY = 502;
const HTTP_UNAVAILABLE = 503;

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status });
}

function firstCall(fetchImpl: ReturnType<typeof vi.fn>): [string, RequestInit] {
  return fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('exchangeAuthorizationCode', () => {
  it('posts the code with Basic client credentials and returns both tokens', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(HTTP_OK, {
        access_token: 'access_1',
        refresh_token: 'refresh_1',
        expires_in: 3600,
      }),
    );

    const tokens = await exchangeAuthorizationCode('code_1', CONFIG, fetchImpl);

    expect(tokens).toEqual({ accessToken: 'access_1', refreshToken: 'refresh_1' });
    const [url, init] = firstCall(fetchImpl);
    expect(url).toBe('https://api.mollie.com/oauth2/tokens');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>).Authorization).toBe(BASIC);
    expect(String(init.body)).toBe(
      `grant_type=authorization_code&code=code_1&redirect_uri=${encodeURIComponent(CONFIG.redirectUri)}`,
    );
  });

  it('throws MollieAuthError when Mollie rejects the code', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(HTTP_BAD_REQUEST, { error: 'invalid_grant' }));

    await expect(exchangeAuthorizationCode('expired', CONFIG, fetchImpl)).rejects.toBeInstanceOf(
      MollieAuthError,
    );
  });

  it('throws MollieTransientError on a Mollie outage', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(HTTP_UNAVAILABLE, {}));

    await expect(exchangeAuthorizationCode('code', CONFIG, fetchImpl)).rejects.toBeInstanceOf(
      MollieTransientError,
    );
  });
});

describe('revokeRefreshToken', () => {
  it('deletes the refresh token with Basic client credentials', async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 204 }));

    const result = await revokeRefreshToken('refresh_1', CONFIG, fetchImpl);

    expect(result).toEqual({ revoked: true });
    const [url, init] = firstCall(fetchImpl);
    expect(url).toBe('https://api.mollie.com/oauth2/tokens');
    expect(init.method).toBe('DELETE');
    expect((init.headers as Record<string, string>).Authorization).toBe(BASIC);
    expect(String(init.body)).toBe('token=refresh_1&token_type_hint=refresh_token');
  });

  it("reports a 4xx answer with Mollie's error body", async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const fetchImpl = vi.fn(async () =>
      jsonResponse(HTTP_BAD_REQUEST, {
        error: 'invalid_client',
        error_description: 'Client authentication failed',
      }),
    );

    const result = await revokeRefreshToken('refresh_secret', CONFIG, fetchImpl);

    expect(result).toEqual({
      revoked: false,
      status: HTTP_BAD_REQUEST,
      error: 'invalid_client: Client authentication failed',
    });
    expect(JSON.stringify(warn.mock.calls)).not.toContain('refresh_secret');
  });

  it('reports a 4xx answer without a JSON body', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const fetchImpl = vi.fn(async () => new Response('Not found', { status: HTTP_NOT_FOUND }));

    const result = await revokeRefreshToken('gone', CONFIG, fetchImpl);

    expect(result).toEqual({ revoked: false, status: HTTP_NOT_FOUND, error: null });
  });

  it('throws on a Mollie outage', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(HTTP_BAD_GATEWAY, {}));

    await expect(revokeRefreshToken('refresh_1', CONFIG, fetchImpl)).rejects.toBeInstanceOf(
      MollieTransientError,
    );
  });
});
