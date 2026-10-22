import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  MollieDisconnectedError,
  MollieTransientError,
  PaymentConfigError,
} from '@/lib/services/payments/types';

const { rpcMock } = vi.hoisted(() => ({ rpcMock: vi.fn() }));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ rpc: rpcMock }),
}));

const ORG = 'org-1';
const REFRESH_TOKEN = 'refresh_abc';
const HOUR_IN_SECONDS = 3600;
const HTTP_OK = 200;
const HTTP_BAD_REQUEST = 400;
const HTTP_UNAVAILABLE = 503;
const FIFTY_NINE_MINUTES_MS = 3_540_000;
const FIFTY_FOUR_MINUTES_MS = 3_240_000;
const START = 1_000_000;

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status });
}

function tokenResponse(accessToken: string): Response {
  return jsonResponse(HTTP_OK, {
    access_token: accessToken,
    refresh_token: REFRESH_TOKEN,
    expires_in: HOUR_IN_SECONDS,
  });
}

function stubRefreshToken(value: string | null) {
  rpcMock.mockImplementation(async (name: string) =>
    name === 'rpc_mollie_get_refresh_token'
      ? { data: value, error: null }
      : { data: null, error: null },
  );
}

async function importToken() {
  return import('@/lib/services/payments/mollie/token');
}

beforeEach(async () => {
  process.env.MOLLIE_CLIENT_ID = 'app_client';
  process.env.MOLLIE_CLIENT_SECRET = 'client_secret';
  stubRefreshToken(REFRESH_TOKEN);
  (await importToken()).clearMollieTokenCache();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('getMollieAccessToken', () => {
  it('exchanges the refresh token with Basic client credentials', async () => {
    const fetchImpl = vi.fn(async () => tokenResponse('access_1'));
    const { getMollieAccessToken } = await importToken();

    const token = await getMollieAccessToken(ORG, { fetchImpl, now: () => START });

    expect(token).toBe('access_1');
    expect(rpcMock).toHaveBeenCalledWith('rpc_mollie_get_refresh_token', { p_org: ORG });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.mollie.com/oauth2/tokens');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>).Authorization).toBe(
      `Basic ${Buffer.from('app_client:client_secret').toString('base64')}`,
    );
    expect(String(init.body)).toBe('grant_type=refresh_token&refresh_token=refresh_abc');
  });

  it('serves a cached token while it is more than five minutes from expiry', async () => {
    const fetchImpl = vi.fn(async () => tokenResponse('access_1'));
    const { getMollieAccessToken } = await importToken();

    await getMollieAccessToken(ORG, { fetchImpl, now: () => START });
    const cached = await getMollieAccessToken(ORG, {
      fetchImpl,
      now: () => START + FIFTY_FOUR_MINUTES_MS,
    });

    expect(cached).toBe('access_1');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('refreshes when the cached token is within five minutes of expiry', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(tokenResponse('access_1'))
      .mockResolvedValueOnce(tokenResponse('access_2'));
    const { getMollieAccessToken } = await importToken();

    await getMollieAccessToken(ORG, { fetchImpl, now: () => START });
    const refreshed = await getMollieAccessToken(ORG, {
      fetchImpl,
      now: () => START + FIFTY_NINE_MINUTES_MS,
    });

    expect(refreshed).toBe('access_2');
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('throws MollieDisconnectedError(not_connected) when no refresh token is stored', async () => {
    stubRefreshToken(null);
    const fetchImpl = vi.fn();
    const { getMollieAccessToken } = await importToken();

    const error = await getMollieAccessToken(ORG, { fetchImpl }).catch((err: unknown) => err);

    expect(error).toBeInstanceOf(MollieDisconnectedError);
    expect((error as MollieDisconnectedError).reason).toBe('not_connected');
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('disconnects the organization on invalid_grant', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(HTTP_BAD_REQUEST, { error: 'invalid_grant', error_description: 'revoked' }),
    );
    const { getMollieAccessToken } = await importToken();

    const error = await getMollieAccessToken(ORG, { fetchImpl }).catch((err: unknown) => err);

    expect(error).toBeInstanceOf(MollieDisconnectedError);
    expect((error as MollieDisconnectedError).reason).toBe('invalid_grant');
    expect(rpcMock).toHaveBeenCalledWith('rpc_mollie_disconnect', {
      p_org: ORG,
      p_reason: 'invalid_grant',
    });
  });

  it('maps a 5xx from the token endpoint to MollieTransientError', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(HTTP_UNAVAILABLE, {}));
    const { getMollieAccessToken } = await importToken();

    await expect(getMollieAccessToken(ORG, { fetchImpl })).rejects.toBeInstanceOf(
      MollieTransientError,
    );
  });

  it.each(['MOLLIE_CLIENT_ID', 'MOLLIE_CLIENT_SECRET'])(
    'throws PaymentConfigError when %s is missing',
    async (envName) => {
      delete process.env[envName];
      const fetchImpl = vi.fn();
      const { getMollieAccessToken } = await importToken();

      await expect(getMollieAccessToken(ORG, { fetchImpl })).rejects.toBeInstanceOf(
        PaymentConfigError,
      );
      expect(fetchImpl).not.toHaveBeenCalled();
    },
  );
});
