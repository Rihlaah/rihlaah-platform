import { describe, expect, it } from 'vitest';

import {
  readTokenFromSearch,
  stateFromValidation,
  transitionAfterActivation,
  transitionAfterResend,
} from '@/lib/activation/activation-page-state';

// A raw token is 43 base64url characters.
const TOKEN = 'a'.repeat(43); // eslint-disable-line no-magic-numbers
const VALID = { kind: 'valid' as const, displayName: 'Fatima' };

describe('readTokenFromSearch', () => {
  it('returns a well-formed token', () => {
    expect(readTokenFromSearch(`?token=${TOKEN}`)).toBe(TOKEN);
  });

  it.each(['', '?token=', '?token=short', `?token=${TOKEN}!`, `?other=${TOKEN}`])(
    'rejects %s without calling the backend',
    (search) => {
      expect(readTokenFromSearch(search)).toBeNull();
    },
  );
});

describe('stateFromValidation', () => {
  it.each([
    ['valid', { kind: 'valid', displayName: 'Fatima' }],
    ['expired', { kind: 'expired', reason: 'expired' }],
    ['revoked', { kind: 'expired', reason: 'revoked' }],
    ['used', { kind: 'used' }],
    ['invalid', { kind: 'invalid' }],
  ] as const)('maps status %s', (status, expected) => {
    expect(stateFromValidation({ ok: true, data: { status, displayName: 'Fatima' } })).toEqual(
      expected,
    );
  });

  it('shows a malformed request as an invalid link', () => {
    expect(stateFromValidation({ ok: false, errorCode: 'invalid_request' })).toEqual({
      kind: 'invalid',
    });
  });

  it('shows rate limiting as a retryable page with Dutch copy', () => {
    const state = stateFromValidation({ ok: false, errorCode: 'rate_limited' });
    expect(state.kind).toBe('unavailable');
    expect(state.kind === 'unavailable' && state.message).toContain('15 minuten');
  });
});

describe('transitionAfterActivation', () => {
  it('goes to success with the account e-mail', () => {
    expect(
      transitionAfterActivation(VALID, { ok: true, data: { email: 'fatima@example.com' } }),
    ).toEqual({ state: { kind: 'success', email: 'fatima@example.com' }, error: null });
  });

  it('keeps the form with an error on weak_password (the token stays usable)', () => {
    const transition = transitionAfterActivation(VALID, { ok: false, errorCode: 'weak_password' });
    expect(transition.state).toBe(VALID);
    expect(transition.error).toContain('12 tekens');
  });

  it.each([
    ['used', { kind: 'used' }],
    ['expired', { kind: 'expired', reason: 'expired' }],
    ['revoked', { kind: 'expired', reason: 'revoked' }],
    ['invalid', { kind: 'invalid' }],
  ] as const)('follows token_not_usable with status %s', (tokenStatus, expected) => {
    expect(
      transitionAfterActivation(VALID, {
        ok: false,
        errorCode: 'token_not_usable',
        tokenStatus,
      }),
    ).toEqual({ state: expected, error: null });
  });

  it.each(['rate_limited', 'internal_error', 'network_error'] as const)(
    'keeps the form on %s',
    (errorCode) => {
      const transition = transitionAfterActivation(VALID, { ok: false, errorCode });
      expect(transition.state).toBe(VALID);
      expect(transition.error).toBeTruthy();
    },
  );
});

describe('transitionAfterResend', () => {
  const EXPIRED = { kind: 'expired' as const, reason: 'expired' as const };

  it('confirms a new link', () => {
    expect(transitionAfterResend(EXPIRED, { ok: true, data: { expiresAt: null } })).toEqual({
      state: { kind: 'resent' },
      error: null,
    });
  });

  it('shows already_activated as the used state', () => {
    expect(transitionAfterResend(EXPIRED, { ok: false, errorCode: 'already_activated' })).toEqual({
      state: { kind: 'used' },
      error: null,
    });
  });

  it('shows invalid_token as an invalid link', () => {
    expect(transitionAfterResend(EXPIRED, { ok: false, errorCode: 'invalid_token' }).state).toEqual(
      { kind: 'invalid' },
    );
  });

  it.each(['send_failed', 'rate_limited', 'token_still_valid'] as const)(
    'stays on the expired screen with an error on %s',
    (errorCode) => {
      const transition = transitionAfterResend(EXPIRED, { ok: false, errorCode });
      expect(transition.state).toBe(EXPIRED);
      expect(transition.error).toBeTruthy();
    },
  );
});
