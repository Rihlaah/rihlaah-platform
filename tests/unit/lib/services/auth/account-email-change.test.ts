/* eslint-disable no-magic-numbers -- HTTP statuses are the test fixtures */
import { describe, expect, it, vi } from 'vitest';

import {
  changeAccountEmail,
  describeEmailChangeError,
  EMAIL_CHANGE_ERROR_MESSAGES,
  GENERIC_EMAIL_CHANGE_MESSAGE,
  needsLoginEmailChange,
} from '@/lib/services/auth/account-email-change';

vi.mock('@/lib/supabase/client', () => ({ supabase: {} }));

const CONTRACT_ERROR_CODES = [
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

const REQUEST = {
  table: 'guides' as const,
  id: 'guide-1',
  newEmail: ' Nieuw@Example.com ',
  password: 'eigen-wachtwoord',
};

function httpError(status: number, body: unknown) {
  return {
    name: 'FunctionsHttpError',
    message: 'Edge Function returned a non-2xx status code',
    context: new Response(JSON.stringify(body), { status }),
  };
}

function clientAnswering(result: { data: unknown; error: unknown }) {
  const invoke = vi.fn().mockResolvedValue(result);
  return { client: { functions: { invoke } }, invoke };
}

describe('changeAccountEmail request', () => {
  it('sends the target, the normalised address and the password in one call', async () => {
    const { client, invoke } = clientAnswering({
      data: { success: true, changed: true },
      error: null,
    });

    await changeAccountEmail(REQUEST, client);

    expect(invoke).toHaveBeenCalledWith('change-account-email', {
      body: {
        target: { table: 'guides', id: 'guide-1' },
        new_email: 'nieuw@example.com',
        password: 'eigen-wachtwoord',
      },
      region: 'eu-central-1',
    });
  });

  it.each([
    [
      { success: true, changed: true },
      { ok: true, changed: true },
    ],
    [
      { success: true, changed: false },
      { ok: true, changed: false },
    ],
  ])('maps the success body %j', async (data, expected) => {
    const { client } = clientAnswering({ data, error: null });

    await expect(changeAccountEmail(REQUEST, client)).resolves.toEqual(expected);
  });
});

describe('changeAccountEmail error mapping', () => {
  it.each([
    [401, 'reauth_failed', 'Het wachtwoord is onjuist. Probeer het opnieuw.'],
    [409, 'not_allowed_for_login', EMAIL_CHANGE_ERROR_MESSAGES.not_allowed_for_login],
    [409, 'email_unavailable', EMAIL_CHANGE_ERROR_MESSAGES.email_unavailable],
    [403, 'forbidden', EMAIL_CHANGE_ERROR_MESSAGES.forbidden],
    [429, 'rate_limited', EMAIL_CHANGE_ERROR_MESSAGES.rate_limited],
  ])('maps %s %s to its Dutch message', async (status, code, message) => {
    const { client } = clientAnswering({
      data: null,
      error: httpError(status, { success: false, error_code: code }),
    });

    await expect(changeAccountEmail(REQUEST, client)).resolves.toEqual({
      ok: false,
      errorCode: code,
      message,
    });
  });

  it('never shows backend text that comes with an unknown code', async () => {
    const { client } = clientAnswering({
      data: null,
      error: httpError(500, { error_code: 'gotrue_exploded', message: 'User already registered' }),
    });

    const outcome = await changeAccountEmail(REQUEST, client);

    expect(outcome).toMatchObject({ ok: false, message: GENERIC_EMAIL_CHANGE_MESSAGE });
    expect(JSON.stringify(outcome)).not.toContain('already registered');
  });

  it('answers the generic message on a relay or network error without a body', async () => {
    const { client } = clientAnswering({
      data: null,
      error: { name: 'FunctionsFetchError', message: 'Failed to send a request' },
    });

    await expect(changeAccountEmail(REQUEST, client)).resolves.toEqual({
      ok: false,
      errorCode: 'unknown',
      message: GENERIC_EMAIL_CHANGE_MESSAGE,
    });
  });

  it('treats a 200 without success as a failure', async () => {
    const { client } = clientAnswering({ data: { success: false }, error: null });

    await expect(changeAccountEmail(REQUEST, client)).resolves.toMatchObject({ ok: false });
  });
});

describe('describeEmailChangeError', () => {
  it.each(CONTRACT_ERROR_CODES)('has a Dutch message for contract code %s', (code) => {
    expect(EMAIL_CHANGE_ERROR_MESSAGES[code]).toBeTruthy();
  });

  it.each([null, 'unknown', 'constructor', '__proto__'])('falls back for %s', (code) => {
    expect(describeEmailChangeError(code)).toBe(GENERIC_EMAIL_CHANGE_MESSAGE);
  });
});

describe('needsLoginEmailChange', () => {
  it.each([
    [{ auth_user_id: 'auth-1', email: 'oud@example.com' }, 'nieuw@example.com', true],
    [{ auth_user_id: 'auth-1', email: 'oud@example.com' }, ' OUD@example.com ', false],
    [{ auth_user_id: null, email: 'oud@example.com' }, 'nieuw@example.com', false],
    [{ email: 'oud@example.com' }, 'nieuw@example.com', false],
    [{ auth_user_id: 'auth-1', email: 'oud@example.com' }, undefined, false],
  ])('row %j with %j → %s', (row, newEmail, expected) => {
    expect(needsLoginEmailChange(row, newEmail)).toBe(expected);
  });
});
