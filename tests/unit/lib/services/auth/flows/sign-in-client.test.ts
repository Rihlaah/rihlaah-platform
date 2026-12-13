// @vitest-environment jsdom
/* eslint-disable no-magic-numbers -- HTTP statuses are the test fixtures */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  ACCOUNT_INACTIVE_MESSAGE,
  MFA_CODE_INVALID_MESSAGE,
  SIGN_IN_UNAVAILABLE_MESSAGE,
  signInThroughGateway,
  WEB_ROLE_REFUSED_MESSAGE,
  WRONG_CREDENTIALS_MESSAGE,
} from '@/lib/services/auth/flows/sign-in-client';
import { SIGN_IN_DEVICE_ID_KEY } from '@/lib/services/auth/flows/sign-in-device-id';

const setSession = vi.hoisted(() => vi.fn());
vi.mock('@/lib/supabase/client', () => ({ supabase: { auth: { setSession } } }));

const fetchMock = vi.fn();
const INPUT = { email: 'a@b.nl', password: 'geheim-wachtwoord' };
const SESSION = { access_token: 'at', refresh_token: 'rt' };

function answer(status: number, body: unknown) {
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));
}

function request(index = -1) {
  const [url, init] = fetchMock.mock.calls.at(index) as [string, RequestInit];
  return {
    url,
    headers: init.headers as Record<string, string>,
    body: JSON.parse(String(init.body)),
  };
}

beforeEach(() => {
  fetchMock.mockReset();
  setSession.mockReset().mockResolvedValue({ error: null });
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://x.supabase.co');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon');
  window.localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('signInThroughGateway captcha', () => {
  it('sends no captcha_token until the form has one', async () => {
    answer(200, { success: true, session: SESSION, user: { id: 'u1' } });
    await signInThroughGateway(INPUT);
    expect(request().body).not.toHaveProperty('captcha_token');
  });

  it('resends with captcha_token', async () => {
    answer(200, { success: true, session: SESSION, user: { id: 'u1' } });
    await signInThroughGateway({ ...INPUT, captchaToken: 'XXXX.DUMMY.TOKEN' });
    expect(request().body.captcha_token).toBe('XXXX.DUMMY.TOKEN');
  });

  it.each(['captcha_required', 'captcha_failed'])(
    'keeps %s as a code with a neutral line',
    async (code) => {
      answer(400, { success: false, error_code: code });
      const result = await signInThroughGateway(INPUT);
      expect(result).toMatchObject({ ok: false, errorCode: code });
      expect(JSON.stringify(result)).not.toMatch(/wachtwoord|account/i);
    },
  );
});

describe('signInThroughGateway request', () => {
  it('posts the platform client with a device id to auth-sign-in', async () => {
    answer(200, { success: true, session: SESSION, user: { id: 'u1' } });
    await signInThroughGateway(INPUT);
    const sent = request();
    expect(sent.url).toContain('https://x.supabase.co/functions/v1/auth-sign-in');
    expect(sent.headers.apikey).toBe('anon');
    expect(sent.body).toMatchObject({ ...INPUT, client: 'platform' });
    expect(sent.body.device_id).toMatch(/^[0-9a-f]{64}$/);
  });

  it('creates the device id once and reuses it', async () => {
    answer(200, { success: true, session: SESSION, user: { id: 'u1' } });
    answer(401, { success: false, error_code: 'invalid_credentials' });
    await signInThroughGateway(INPUT);
    await signInThroughGateway(INPUT);
    expect(request(0).body.device_id).toBe(request(1).body.device_id);
    expect(window.localStorage.getItem(SIGN_IN_DEVICE_ID_KEY)).toBe(request(0).body.device_id);
  });

  it('sends no device id when storage is unavailable', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    answer(200, { success: true, session: SESSION, user: { id: 'u1' } });
    await signInThroughGateway(INPUT);
    expect(request().body).not.toHaveProperty('device_id');
    vi.restoreAllMocks();
  });
});

describe('signInThroughGateway answers', () => {
  it('installs the session only on a 200 and returns the user', async () => {
    answer(200, { success: true, session: SESSION, user: { id: 'u1' } });
    const result = await signInThroughGateway(INPUT);
    expect(setSession).toHaveBeenCalledWith(SESSION);
    expect(result).toEqual({ ok: true, data: { id: 'u1' } });
  });

  it.each([
    [401, 'invalid_credentials', WRONG_CREDENTIALS_MESSAGE],
    [403, 'role_not_allowed', WEB_ROLE_REFUSED_MESSAGE],
    [403, 'account_inactive', ACCOUNT_INACTIVE_MESSAGE],
    [503, 'try_again', SIGN_IN_UNAVAILABLE_MESSAGE],
    [400, 'invalid_request', SIGN_IN_UNAVAILABLE_MESSAGE],
    [403, 'origin_not_allowed', SIGN_IN_UNAVAILABLE_MESSAGE],
    [500, 'internal_error', SIGN_IN_UNAVAILABLE_MESSAGE],
    [429, 'rate_limited', SIGN_IN_UNAVAILABLE_MESSAGE],
    [401, 'sign_in_blocked', SIGN_IN_UNAVAILABLE_MESSAGE],
  ])('%i %s shows the Dutch line and installs nothing', async (status, code, message) => {
    answer(status, { success: false, error_code: code, message: 'backend text' });
    const result = await signInThroughGateway(INPUT);
    expect(result).toMatchObject({ ok: false, message });
    expect(setSession).not.toHaveBeenCalled();
  });

  it('shows the generic line for a missing function, a network error and a bad 200', async () => {
    fetchMock.mockResolvedValueOnce(new Response('<html>', { status: 404 }));
    fetchMock.mockRejectedValueOnce(new Error('offline'));
    answer(200, { success: true });
    for (let call = 0; call < 3; call += 1) {
      expect(await signInThroughGateway(INPUT)).toMatchObject({
        ok: false,
        message: SIGN_IN_UNAVAILABLE_MESSAGE,
      });
    }
    expect(setSession).not.toHaveBeenCalled();
  });

  it('shows the generic line when the session cannot be installed', async () => {
    setSession.mockResolvedValue({ error: new Error('bad') });
    answer(200, { success: true, session: SESSION, user: { id: 'u1' } });
    expect(await signInThroughGateway(INPUT)).toMatchObject({ ok: false });
  });

  it('logs nothing', async () => {
    const spies = (['log', 'error', 'warn'] as const).map((name) => vi.spyOn(console, name));
    answer(401, { success: false, error_code: 'invalid_credentials' });
    await signInThroughGateway(INPUT);
    spies.forEach((spy) => expect(spy).not.toHaveBeenCalled());
  });
});

describe('signInThroughGateway second factor', () => {
  it('reports mfa_required without installing a session', async () => {
    answer(401, { success: false, error_code: 'mfa_required' });
    const result = await signInThroughGateway(INPUT);
    expect(result).toMatchObject({ ok: false, errorCode: 'mfa_required' });
    expect(setSession).not.toHaveBeenCalled();
  });

  it('sends the app code with the same credentials', async () => {
    answer(200, { success: true, session: SESSION, user: { id: 'u1' } });
    await signInThroughGateway({ ...INPUT, mfaCode: '123456' });
    expect(request().body).toMatchObject({ ...INPUT, client: 'platform', mfa_code: '123456' });
    expect(request().body).not.toHaveProperty('recovery_code');
  });

  it('sends the code and the captcha token in one request', async () => {
    answer(200, { success: true, session: SESSION, user: { id: 'u1' } });
    await signInThroughGateway({ ...INPUT, mfaCode: '123456', captchaToken: 'tok' });
    expect(request().body).toMatchObject({ mfa_code: '123456', captcha_token: 'tok' });
  });

  it('sends a recovery code and reports that it was used', async () => {
    answer(200, { success: true, session: SESSION, user: { id: 'u1' }, recovery_code_used: true });
    const result = await signInThroughGateway({ ...INPUT, recoveryCode: 'ABCDE-FGH23' });
    expect(request().body).toMatchObject({ recovery_code: 'ABCDE-FGH23' });
    expect(request().body).not.toHaveProperty('mfa_code');
    expect(result).toEqual({ ok: true, data: { id: 'u1', recoveryCodeUsed: true } });
  });

  it('shows one neutral line for a wrong or expired code', async () => {
    answer(401, { success: false, error_code: 'mfa_code_invalid' });
    expect(await signInThroughGateway({ ...INPUT, mfaCode: '000000' })).toMatchObject({
      ok: false,
      errorCode: 'mfa_code_invalid',
      message: MFA_CODE_INVALID_MESSAGE,
    });
  });

  it('keeps a blocked account on the normal neutral line', async () => {
    answer(401, { success: false, error_code: 'invalid_credentials' });
    expect(await signInThroughGateway({ ...INPUT, mfaCode: '000000' })).toMatchObject({
      message: WRONG_CREDENTIALS_MESSAGE,
    });
  });
});
