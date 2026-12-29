/* eslint-disable no-magic-numbers -- HTTP statuses are the test fixtures */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  describeFlowError,
  describeUnusableLink,
  GENERIC_FLOW_MESSAGE,
} from '@/lib/services/auth/flows/auth-flow-messages';
import {
  cancelEmailChange,
  confirmEmailChange,
  requestEmailChange,
  validateEmailChangeToken,
} from '@/lib/services/auth/flows/email-change-client';
import { changePassword, signOutEverywhere } from '@/lib/services/auth/flows/own-password-client';
import {
  requestPasswordReset,
  resetPassword,
  validateResetToken,
} from '@/lib/services/auth/flows/password-reset-client';
import { sendPasswordReset } from '@/lib/services/auth/flows/staff-password-reset-client';

const getSession = vi.hoisted(() => vi.fn());
vi.mock('@/lib/supabase/client', () => ({ supabase: { auth: { getSession } } }));

const CONTRACT_CODES = [
  'invalid_request',
  'weak_password',
  'same_password',
  'unauthorized',
  'reauth_failed',
  'forbidden',
  'origin_not_allowed',
  'not_allowed_for_login',
  'email_unavailable',
  'email_in_use',
  'no_login',
  'token_not_usable',
  'rate_limited',
  'internal_error',
];

const fetchMock = vi.fn();

function answer(status: number, body: unknown) {
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));
}

function lastRequest() {
  const [url, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit];
  return {
    url,
    headers: init.headers as Record<string, string>,
    body: JSON.parse(String(init.body)),
  };
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
  getSession.mockResolvedValue({ data: { session: { access_token: 'jwt-1' } } });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('describeFlowError', () => {
  it.each(CONTRACT_CODES)('maps %s to Dutch text', (code) => {
    const text = describeFlowError(code);
    expect(text.length).toBeGreaterThan(0);
    expect(text).not.toMatch(/[a-z]+_[a-z_]+/);
  });

  it('gives the generic line for an unknown or missing code', () => {
    expect(describeFlowError('boom')).toBe(GENERIC_FLOW_MESSAGE);
    expect(describeFlowError(null)).toBe(GENERIC_FLOW_MESSAGE);
  });

  it('has an explanation for every unusable status of every link', () => {
    for (const kind of ['password-reset', 'email-change', 'email-change-cancel'] as const) {
      for (const status of ['used', 'expired', 'revoked', 'invalid'] as const) {
        expect(describeUnusableLink(kind, status)).toMatch(/link/);
      }
    }
  });
});

describe('captcha token pass-through', () => {
  it('forgot-password sends captcha_token only when given', async () => {
    answer(200, { success: true });
    await requestPasswordReset('a@b.nl', 'tok');
    expect(lastRequest().body).toEqual({ email: 'a@b.nl', platform: 'web', captcha_token: 'tok' });
  });

  it('forgot-password turns captcha_required into a code and a neutral line', async () => {
    answer(400, { success: false, error_code: 'captcha_required' });
    expect(await requestPasswordReset('a@b.nl')).toMatchObject({
      ok: false,
      errorCode: 'captcha_required',
      message: 'Bevestig hieronder dat je een mens bent en probeer het opnieuw.',
    });
  });

  it('request-email-change sends captcha_token only when given', async () => {
    getSession.mockResolvedValue({ data: { session: { access_token: 'jwt-1' } } });
    answer(200, { success: true });
    await requestEmailChange('n@x.nl', 'geheim', 'tok');
    expect(lastRequest().body).toEqual({
      new_email: 'n@x.nl',
      password: 'geheim',
      captcha_token: 'tok',
    });
  });

  it('request-email-change sends a 2FA code and the captcha token together', async () => {
    getSession.mockResolvedValue({ data: { session: { access_token: 'jwt-1' } } });
    answer(200, { success: true });
    await requestEmailChange('n@x.nl', { mfaCode: '123456' }, 'tok');
    expect(lastRequest().body).toEqual({
      new_email: 'n@x.nl',
      mfa_code: '123456',
      captcha_token: 'tok',
    });
  });
});

describe('password reset client', () => {
  it('forgot-password: posts the address and returns ok for any 200', async () => {
    answer(200, { success: true });
    expect((await requestPasswordReset(' a@b.nl ')).ok).toBe(true);
    const request = lastRequest();
    expect(request.url).toContain('/functions/v1/forgot-password');
    expect(request.body).toEqual({ email: 'a@b.nl', platform: 'web' });
    expect(request.headers.Authorization).toBeUndefined();
  });

  it('forgot-password: 400 asks for a valid address, other errors are generic', async () => {
    answer(400, { success: false, error_code: 'invalid_request' });
    expect(await requestPasswordReset('x')).toMatchObject({
      ok: false,
      message: 'Vul een geldig e-mailadres in.',
    });
    answer(500, { success: false, error_code: 'internal_error', message: 'secret backend text' });
    expect(await requestPasswordReset('x@y.nl')).toMatchObject({
      ok: false,
      message: GENERIC_FLOW_MESSAGE,
    });
  });

  it('never shows text the backend sent', async () => {
    answer(500, { success: false, error_code: 'internal_error', error: 'relation x missing' });
    const result = await requestPasswordReset('x@y.nl');
    expect(JSON.stringify(result)).not.toContain('relation');
  });

  it('validate-reset-token: returns the status, unknown statuses are invalid', async () => {
    answer(200, { success: true, status: 'expired' });
    expect(await validateResetToken('tok')).toEqual({ ok: true, data: 'expired' });
    answer(200, { success: true, status: 'weird' });
    expect(await validateResetToken('tok')).toEqual({ ok: true, data: 'invalid' });
    expect(lastRequest().body).toEqual({ token: 'tok' });
  });

  it('reset-password: success carries the app the login signs in to, nothing else is trusted', async () => {
    answer(200, { success: true, sign_in_client: 'admin' });
    expect(await resetPassword('tok', 'pw')).toEqual({ ok: true, data: 'admin' });
    answer(200, { success: true });
    expect(await resetPassword('tok', 'pw')).toEqual({ ok: true, data: null });
    answer(200, { success: true, sign_in_client: 'root' });
    expect(await resetPassword('tok', 'pw')).toEqual({ ok: true, data: null });
  });

  it('reset-password: 400 weak_password carries the problems', async () => {
    answer(400, { success: false, error_code: 'weak_password', problems: ['too_short', 'nope'] });
    expect(await resetPassword('tok', 'pw')).toMatchObject({
      ok: false,
      errorCode: 'weak_password',
      problems: ['too_short'],
    });
  });

  it('reset-password: 410 carries the status, same_password and 429 map to Dutch', async () => {
    answer(410, { success: false, error_code: 'token_not_usable', status: 'used' });
    expect(await resetPassword('tok', 'pw')).toMatchObject({ status: 'used' });
    answer(400, { success: false, error_code: 'same_password' });
    expect(await resetPassword('tok', 'pw')).toMatchObject({
      message: 'Kies een ander wachtwoord dan je huidige.',
    });
    answer(429, { success: false, error_code: 'rate_limited' });
    expect(await resetPassword('tok', 'pw')).toMatchObject({
      message: 'Te veel pogingen. Probeer het over 15 minuten opnieuw.',
    });
  });

  it('a network failure or a non-JSON answer is generic', async () => {
    fetchMock.mockRejectedValueOnce(new Error('offline'));
    expect(await resetPassword('tok', 'pw')).toMatchObject({ errorCode: 'network_error' });
    fetchMock.mockResolvedValueOnce(new Response('<html>', { status: 502 }));
    expect(await resetPassword('tok', 'pw')).toMatchObject({ message: GENERIC_FLOW_MESSAGE });
  });
});

describe('email change client', () => {
  it('request-email-change: sends the session and the password, answers ok for any 200', async () => {
    answer(200, { success: true });
    expect((await requestEmailChange(' nieuw@x.nl ', 'geheim')).ok).toBe(true);
    const request = lastRequest();
    expect(request.body).toEqual({ new_email: 'nieuw@x.nl', password: 'geheim' });
    expect(request.headers.Authorization).toBe('Bearer jwt-1');
  });

  it('request-email-change: wrong password, rate limit and no session', async () => {
    answer(401, { success: false, error_code: 'reauth_failed' });
    expect(await requestEmailChange('a@b.nl', 'x')).toMatchObject({
      message: 'Het wachtwoord is onjuist.',
    });
    answer(429, { success: false, error_code: 'rate_limited' });
    expect(await requestEmailChange('a@b.nl', 'x')).toMatchObject({ errorCode: 'rate_limited' });
    getSession.mockResolvedValue({ data: { session: null } });
    expect(await requestEmailChange('a@b.nl', 'x')).toMatchObject({ errorCode: 'unauthorized' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('validate-email-change-token sends the purpose', async () => {
    answer(200, { success: true, status: 'valid' });
    expect(await validateEmailChangeToken('tok', 'email_change_cancel')).toEqual({
      ok: true,
      data: 'valid',
    });
    expect(lastRequest().body).toEqual({ token: 'tok', purpose: 'email_change_cancel' });
  });

  it('confirm and cancel post only the token, without a session', async () => {
    answer(200, { success: true });
    await confirmEmailChange('tok');
    expect(lastRequest().url).toContain('confirm-email-change');
    answer(410, { success: false, error_code: 'token_not_usable' });
    const refused = await cancelEmailChange('tok');
    expect(refused).toMatchObject({ ok: false, errorCode: 'token_not_usable' });
    expect(refused).not.toHaveProperty('status');
    expect(lastRequest().headers.Authorization).toBeUndefined();
  });
});

describe('own password client', () => {
  it('change-password: sends both passwords with the session', async () => {
    answer(200, { success: true });
    expect((await changePassword({ currentPassword: 'oud', newPassword: 'nieuw' })).ok).toBe(true);
    expect(lastRequest().body).toEqual({ current_password: 'oud', new_password: 'nieuw' });
  });

  it('change-password: weak, same and wrong current password', async () => {
    answer(400, { success: false, error_code: 'weak_password', problems: ['leaked'] });
    expect(await changePassword({ currentPassword: 'a', newPassword: 'b' })).toMatchObject({
      problems: ['leaked'],
    });
    answer(400, { success: false, error_code: 'same_password' });
    expect(await changePassword({ currentPassword: 'a', newPassword: 'a' })).toMatchObject({
      errorCode: 'same_password',
    });
    answer(401, { success: false, error_code: 'reauth_failed' });
    expect(await changePassword({ currentPassword: 'x', newPassword: 'b' })).toMatchObject({
      message: 'Het wachtwoord is onjuist.',
    });
  });

  it('sign-out-everywhere posts the password', async () => {
    answer(200, { success: true });
    expect((await signOutEverywhere('geheim')).ok).toBe(true);
    expect(lastRequest().body).toEqual({ password: 'geheim' });
  });
});

describe('own password or 2FA code (card #691)', () => {
  it('sign-out-everywhere sends the code instead of the password', async () => {
    answer(200, { success: true });
    expect((await signOutEverywhere({ mfaCode: '123456' })).ok).toBe(true);
    expect(lastRequest().body).toEqual({ mfa_code: '123456' });
  });

  it('request-email-change sends the code instead of the password', async () => {
    answer(200, { success: true });
    await requestEmailChange('nieuw@x.nl', { mfaCode: '123456' });
    expect(lastRequest().body).toEqual({ new_email: 'nieuw@x.nl', mfa_code: '123456' });
  });

  it('a wrong code says the code, not the password, is wrong', async () => {
    answer(401, { success: false, error_code: 'reauth_failed' });
    expect(await signOutEverywhere({ mfaCode: '000000' })).toMatchObject({
      message: 'De code is onjuist of verlopen.',
    });
  });
});

describe('staff password reset client', () => {
  it('posts only the target', async () => {
    answer(200, { success: true });
    expect((await sendPasswordReset({ table: 'guides', id: 'g-1' })).ok).toBe(true);
    expect(lastRequest().body).toEqual({ target: { table: 'guides', id: 'g-1' } });
    expect(lastRequest().headers.Authorization).toBe('Bearer jwt-1');
  });

  it('maps no_login, forbidden and rate limits to Dutch', async () => {
    answer(409, { success: false, error_code: 'no_login' });
    expect(await sendPasswordReset({ table: 'pilgrims', id: 'p' })).toMatchObject({
      message: 'Deze persoon heeft nog geen inlogaccount.',
    });
    answer(403, { success: false, error_code: 'forbidden' });
    expect(await sendPasswordReset({ table: 'pilgrims', id: 'p' })).toMatchObject({
      errorCode: 'forbidden',
    });
    answer(429, { success: false, error_code: 'rate_limited' });
    expect(await sendPasswordReset({ table: 'pilgrims', id: 'p' })).toMatchObject({
      errorCode: 'rate_limited',
    });
  });
});
