import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  activateAccount,
  resendActivationByOrganizer,
  resendActivationByToken,
  validateActivationToken,
} from '@/lib/activation/activation-api';

const fetchMock = vi.fn();
const HTTP_OK = 200;
const HTTP_BAD_REQUEST = 400;
const HTTP_GONE = 410;
const HTTP_INTERNAL_ERROR = 500;

function answer(status: number, body: unknown) {
  return Promise.resolve(new Response(JSON.stringify(body), { status }));
}

function lastCall() {
  const [url, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit];
  return { url, init, body: JSON.parse(String(init.body)) };
}

describe('activation api client', () => {
  it('sends captcha_token only when given and keeps the captcha codes', async () => {
    fetchMock.mockReturnValue(answer(HTTP_OK, { success: true }));
    await resendActivationByToken('raw-token', 'tok');
    expect(JSON.parse(String(lastCall().init.body))).toEqual({
      token: 'raw-token',
      captcha_token: 'tok',
    });
    fetchMock.mockReturnValue(
      answer(HTTP_BAD_REQUEST, { success: false, error_code: 'captcha_required' }),
    );
    expect(await resendActivationByToken('raw-token')).toMatchObject({
      ok: false,
      errorCode: 'captcha_required',
    });
  });

  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://project.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key');
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('validates with a POST body, never a token in the URL', async () => {
    fetchMock.mockReturnValue(answer(HTTP_OK, { status: 'valid', display_name: 'Fatima' }));

    const result = await validateActivationToken('raw-token');

    const { url, init, body } = lastCall();
    expect(url).toContain('/functions/v1/validate-activation-token');
    expect(url).not.toContain('raw-token');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>).apikey).toBe('anon-key');
    expect(body).toEqual({ token: 'raw-token' });
    expect(result).toEqual({
      ok: true,
      data: { status: 'valid', displayName: 'Fatima', appOnly: null },
    });
  });

  it('reads app_only when the backend reports it', async () => {
    fetchMock.mockReturnValue(answer(HTTP_OK, { status: 'valid', app_only: true }));

    expect(await validateActivationToken('raw-token')).toEqual({
      ok: true,
      data: { status: 'valid', displayName: null, appOnly: true },
    });
  });

  it('reads token_not_usable with its status from a 410', async () => {
    fetchMock.mockReturnValue(
      answer(HTTP_GONE, { success: false, error_code: 'token_not_usable', status: 'used' }),
    );

    expect(await activateAccount('raw-token', 'twelve-chars')).toEqual({
      ok: false,
      errorCode: 'token_not_usable',
      tokenStatus: 'used',
    });
    expect(lastCall().body).toEqual({ token: 'raw-token', password: 'twelve-chars' });
  });

  it('maps an unknown error code to internal_error', async () => {
    fetchMock.mockReturnValue(answer(HTTP_INTERNAL_ERROR, { success: false, error_code: 'boom' }));

    const result = await resendActivationByToken('raw-token');
    expect(result).toEqual({ ok: false, errorCode: 'internal_error', tokenStatus: undefined });
  });

  it('carries the named problems of a weak_password answer, unknown ones dropped', async () => {
    fetchMock.mockReturnValue(
      answer(HTTP_BAD_REQUEST, {
        success: false,
        error_code: 'weak_password',
        problems: ['missing_digit', 'leaked', 'from_the_future'],
      }),
    );

    expect(await activateAccount('raw-token', 'password')).toEqual({
      ok: false,
      errorCode: 'weak_password',
      tokenStatus: undefined,
      problems: ['missing_digit', 'leaked'],
    });
  });

  it('gives an empty problem list when weak_password names none', async () => {
    fetchMock.mockReturnValue(
      answer(HTTP_BAD_REQUEST, { success: false, error_code: 'weak_password' }),
    );

    const result = await activateAccount('raw-token', 'password');
    expect(result).toMatchObject({ ok: false, errorCode: 'weak_password', problems: [] });
  });

  it('reports a failed request as network_error', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    expect(await validateActivationToken('raw-token')).toEqual({
      ok: false,
      errorCode: 'network_error',
    });
  });

  it('sends organizer mode with the bearer token and the organization', async () => {
    fetchMock.mockReturnValue(
      answer(HTTP_OK, { success: true, expires_at: '2026-12-10T00:00:00Z' }),
    );

    const result = await resendActivationByOrganizer({
      userId: 'user-1',
      organizationId: 'org-1',
      accessToken: 'access-token',
    });

    const { url, init, body } = lastCall();
    expect(url).toContain('/functions/v1/resend-activation');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer access-token');
    expect(body).toEqual({ user_id: 'user-1', organization_id: 'org-1' });
    expect(result).toEqual({ ok: true, data: { expiresAt: '2026-12-10T00:00:00Z' } });
  });
});
