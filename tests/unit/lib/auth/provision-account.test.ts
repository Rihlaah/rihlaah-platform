/* eslint-disable no-magic-numbers -- HTTP statuses are the test fixtures */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  provisionAccount,
  ProvisionAccountError,
  type ProvisionAccountInput,
} from '@/lib/auth/provision-account';

const SERVICE_KEY = 'sb_secret_test-service-key';
const ANON_KEY = 'anon-test-key';
const SUPABASE_URL = 'https://project.supabase.test';

const INPUT: ProvisionAccountInput = {
  email: 'nieuw@example.com',
  organizationId: 'org-1',
  role: 'organizer',
  actorAuthUserId: 'actor-1',
};

const fetchMock = vi.fn();

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function lastRequest(): { url: string; init: RequestInit } {
  const [url, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit];
  return { url, init };
}

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', SUPABASE_URL);
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', ANON_KEY);
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', SERVICE_KEY);
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('provisionAccount request', () => {
  it('posts to provision-account in the pinned region with the server key header', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(200, {
        success: true,
        auth_user_id: 'auth-1',
        app_id: 'rihlaah',
        created: true,
        never_signed_in: true,
      }),
    );

    await provisionAccount(INPUT);

    const { url, init } = lastRequest();
    expect(url).toBe(
      `${SUPABASE_URL}/functions/v1/provision-account?forceFunctionRegion=eu-central-1`,
    );
    expect(init.method).toBe('POST');
    const headers = init.headers as Record<string, string>;
    expect(headers['x-rihlaah-server-key']).toBe(SERVICE_KEY);
    expect(headers['Content-Type']).toBe('application/json');
    expect(headers.Authorization).toBeUndefined();
  });

  it('sends the contract body with notify_existing_owner true by default', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(200, {
        success: true,
        auth_user_id: 'auth-1',
        app_id: 'rihlaah',
        created: false,
        never_signed_in: false,
      }),
    );

    await provisionAccount(INPUT);

    expect(JSON.parse(lastRequest().init.body as string)).toEqual({
      email: 'nieuw@example.com',
      organization_id: 'org-1',
      role: 'organizer',
      actor_auth_user_id: 'actor-1',
      notify_existing_owner: true,
    });
  });

  it('passes notify_existing_owner false and a null actor through', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(200, {
        success: true,
        auth_user_id: 'auth-1',
        app_id: 'rihlaah',
        created: false,
        never_signed_in: true,
      }),
    );

    await provisionAccount({ ...INPUT, actorAuthUserId: null, notifyExistingOwner: false });

    const body = JSON.parse(lastRequest().init.body as string);
    expect(body.actor_auth_user_id).toBeNull();
    expect(body.notify_existing_owner).toBe(false);
  });

  it('never sends a password field', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(200, {
        success: true,
        auth_user_id: 'auth-1',
        app_id: 'rihlaah',
        created: true,
        never_signed_in: true,
      }),
    );

    await provisionAccount(INPUT);

    expect(lastRequest().init.body).not.toMatch(/password/i);
  });
});

describe('provisionAccount result', () => {
  it('maps the success envelope to a typed result', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(200, {
        success: true,
        auth_user_id: 'auth-9',
        app_id: 'rihlaah',
        created: false,
        never_signed_in: true,
      }),
    );

    await expect(provisionAccount(INPUT)).resolves.toEqual({
      authUserId: 'auth-9',
      appId: 'rihlaah',
      created: false,
      neverSignedIn: true,
    });
  });

  it.each([
    [400, 'invalid_request'],
    [401, 'unauthorized'],
    [500, 'internal_error'],
  ])('throws a typed error carrying status %s and code %s', async (status, code) => {
    fetchMock.mockResolvedValue(jsonResponse(status, { success: false, error_code: code }));

    const error = await provisionAccount(INPUT).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ProvisionAccountError);
    expect(error).toMatchObject({ status, errorCode: code });
  });

  it('falls back to internal_error when a failure has no readable body', async () => {
    fetchMock.mockResolvedValue(new Response('<html>Bad gateway</html>', { status: 502 }));

    await expect(provisionAccount(INPUT)).rejects.toMatchObject({
      status: 502,
      errorCode: 'internal_error',
    });
  });

  it('rejects a 200 answer without the contract fields', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { success: true }));

    await expect(provisionAccount(INPUT)).rejects.toMatchObject({
      errorCode: 'invalid_response',
    });
  });

  const ANSWER = {
    success: true,
    auth_user_id: 'auth-9',
    app_id: 'demotravel',
    created: true,
    never_signed_in: true,
  };

  // Card #817: the caller must know which login it got, so no app is no answer.
  it.each([undefined, null, ''])('rejects a 200 answer with app_id %j', async (appId) => {
    fetchMock.mockResolvedValue(jsonResponse(200, { ...ANSWER, app_id: appId }));

    await expect(provisionAccount({ ...INPUT, role: 'pilgrim' })).rejects.toMatchObject({
      errorCode: 'invalid_response',
    });
  });

  it.each(['guide', 'pilgrim'] as const)('returns the app login of a %s', async (role) => {
    fetchMock.mockResolvedValue(jsonResponse(200, ANSWER));

    await expect(provisionAccount({ ...INPUT, role })).resolves.toMatchObject({
      authUserId: 'auth-9',
      appId: 'demotravel',
    });
  });

  it.each(['organizer', 'marketer'] as const)('refuses an app login for a %s', async (role) => {
    fetchMock.mockResolvedValue(jsonResponse(200, ANSWER));

    await expect(provisionAccount({ ...INPUT, role })).rejects.toMatchObject({
      errorCode: 'wrong_login_app',
    });
  });

  it('maps a network failure to network_error', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));

    await expect(provisionAccount(INPUT)).rejects.toMatchObject({
      status: 0,
      errorCode: 'network_error',
    });
  });

  it('throws when the service key is missing instead of falling back', async () => {
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '');

    await expect(provisionAccount(INPUT)).rejects.toThrow(
      'Missing SUPABASE_SERVICE_ROLE_KEY environment variable',
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('provisionAccount secrecy', () => {
  it('never logs or puts the service key in an error message', async () => {
    const logSpies = [
      vi.spyOn(console, 'log').mockImplementation(() => undefined),
      vi.spyOn(console, 'warn').mockImplementation(() => undefined),
      vi.spyOn(console, 'error').mockImplementation(() => undefined),
    ];
    fetchMock.mockResolvedValue(jsonResponse(401, { success: false, error_code: 'unauthorized' }));

    const error = (await provisionAccount(INPUT).catch((caught: unknown) => caught)) as Error;

    expect(error.message).not.toContain(SERVICE_KEY);
    for (const spy of logSpies) {
      expect(JSON.stringify(spy.mock.calls)).not.toContain(SERVICE_KEY);
    }
  });
});
