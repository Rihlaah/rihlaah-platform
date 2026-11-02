import { describe, expect, it, vi } from 'vitest';

import {
  decideRecoverySessionStrategy,
  establishRecoverySession,
  parseHashRecoveryTokens,
  parseRecoveryCode,
  type RecoveryAuthClient,
  resolveSuccessCopyVariant,
  shouldValidateFromAuthEvent,
} from '@/lib/auth/reset-password';

describe('parseHashRecoveryTokens', () => {
  it('extracts both tokens from a recovery hash fragment', () => {
    expect(parseHashRecoveryTokens('#access_token=abc&refresh_token=def&type=recovery')).toEqual({
      accessToken: 'abc',
      refreshToken: 'def',
    });
  });

  it('accepts a fragment without a leading hash character', () => {
    expect(parseHashRecoveryTokens('access_token=abc&refresh_token=def')).toEqual({
      accessToken: 'abc',
      refreshToken: 'def',
    });
  });

  it('returns null when the refresh token is missing', () => {
    expect(parseHashRecoveryTokens('#access_token=abc&type=recovery')).toBeNull();
  });

  it('returns null for an empty fragment', () => {
    expect(parseHashRecoveryTokens('')).toBeNull();
  });
});

describe('parseRecoveryCode', () => {
  it('extracts a code from the query string', () => {
    expect(parseRecoveryCode('?code=xyz')).toBe('xyz');
  });

  it('accepts a query without a leading question mark', () => {
    expect(parseRecoveryCode('code=xyz')).toBe('xyz');
  });

  it('returns null when there is no code', () => {
    expect(parseRecoveryCode('?foo=bar')).toBeNull();
  });

  it('returns null for an empty query', () => {
    expect(parseRecoveryCode('')).toBeNull();
  });
});

describe('decideRecoverySessionStrategy', () => {
  it('chooses the hash strategy when hash tokens are present', () => {
    // A pre-existing browser session is irrelevant: the decision is made purely
    // from the URL, so URL credentials always take priority over any session.
    expect(
      decideRecoverySessionStrategy({
        hash: '#access_token=abc&refresh_token=def&type=recovery',
        search: '',
      }),
    ).toEqual({ kind: 'hash', tokens: { accessToken: 'abc', refreshToken: 'def' } });
  });

  it('prefers hash tokens over a query code when both are present', () => {
    expect(
      decideRecoverySessionStrategy({
        hash: '#access_token=abc&refresh_token=def',
        search: '?code=xyz',
      }),
    ).toEqual({ kind: 'hash', tokens: { accessToken: 'abc', refreshToken: 'def' } });
  });

  it('chooses the code strategy when only a query code is present', () => {
    expect(decideRecoverySessionStrategy({ hash: '', search: '?code=xyz' })).toEqual({
      kind: 'code',
      code: 'xyz',
    });
  });

  it('falls back to none when neither hash tokens nor a code are present', () => {
    expect(decideRecoverySessionStrategy({ hash: '', search: '' })).toEqual({ kind: 'none' });
  });

  it('falls back to none when the hash lacks a refresh token', () => {
    expect(decideRecoverySessionStrategy({ hash: '#access_token=abc', search: '' })).toEqual({
      kind: 'none',
    });
  });
});

function createAuthClientStub(session: unknown, error: unknown = null): RecoveryAuthClient {
  return {
    setSession: vi.fn().mockResolvedValue({ data: { session }, error }),
    exchangeCodeForSession: vi.fn().mockResolvedValue({ data: { session }, error }),
  };
}

describe('establishRecoverySession', () => {
  it('calls setSession with the hash tokens and reports success', async () => {
    const client = createAuthClientStub({ id: 'session' });

    const result = await establishRecoverySession(client, {
      kind: 'hash',
      tokens: { accessToken: 'abc', refreshToken: 'def' },
    });

    expect(result).toBe(true);
    expect(client.setSession).toHaveBeenCalledWith({
      access_token: 'abc',
      refresh_token: 'def',
    });
    expect(client.exchangeCodeForSession).not.toHaveBeenCalled();
  });

  it('calls exchangeCodeForSession for the code strategy', async () => {
    const client = createAuthClientStub({ id: 'session' });

    const result = await establishRecoverySession(client, { kind: 'code', code: 'xyz' });

    expect(result).toBe(true);
    expect(client.exchangeCodeForSession).toHaveBeenCalledWith('xyz');
    expect(client.setSession).not.toHaveBeenCalled();
  });

  it('reports failure and touches nothing for the none strategy', async () => {
    const client = createAuthClientStub({ id: 'session' });

    const result = await establishRecoverySession(client, { kind: 'none' });

    expect(result).toBe(false);
    expect(client.setSession).not.toHaveBeenCalled();
    expect(client.exchangeCodeForSession).not.toHaveBeenCalled();
  });

  it('reports failure when the client returns an error', async () => {
    const client = createAuthClientStub(null, { message: 'expired' });

    const result = await establishRecoverySession(client, {
      kind: 'hash',
      tokens: { accessToken: 'abc', refreshToken: 'def' },
    });

    expect(result).toBe(false);
  });

  it('reports failure when no session is returned', async () => {
    const client = createAuthClientStub(null);

    const result = await establishRecoverySession(client, { kind: 'code', code: 'xyz' });

    expect(result).toBe(false);
  });
});

describe('resolveSuccessCopyVariant', () => {
  it('returns dashboard for an organizer', () => {
    expect(resolveSuccessCopyVariant(['organizer'])).toBe('dashboard');
  });

  // Card #281: admins pick an organization first, so never promise a dashboard.
  it.each([[['admin']], [['admin', 'organizer']]])('returns neutral for a %j account', (roles) => {
    expect(resolveSuccessCopyVariant(roles)).toBe('neutral');
  });

  it('returns app for a guide', () => {
    expect(resolveSuccessCopyVariant(['guide'])).toBe('app');
  });

  it('returns app for a pilgrim', () => {
    expect(resolveSuccessCopyVariant(['pilgrim'])).toBe('app');
  });

  it('prefers app copy when a user has both app and dashboard roles', () => {
    expect(resolveSuccessCopyVariant(['organizer', 'guide'])).toBe('app');
  });

  it('returns neutral for null roles', () => {
    expect(resolveSuccessCopyVariant(null)).toBe('neutral');
  });

  it('returns neutral for an empty role list', () => {
    expect(resolveSuccessCopyVariant([])).toBe('neutral');
  });
});

describe('shouldValidateFromAuthEvent', () => {
  it('validates on PASSWORD_RECOVERY', () => {
    expect(shouldValidateFromAuthEvent('PASSWORD_RECOVERY')).toBe(true);
  });

  it('validates on SIGNED_IN', () => {
    expect(shouldValidateFromAuthEvent('SIGNED_IN')).toBe(true);
  });

  it('does NOT validate on INITIAL_SESSION (a stale session must not pass)', () => {
    expect(shouldValidateFromAuthEvent('INITIAL_SESSION')).toBe(false);
  });

  it('does NOT validate on TOKEN_REFRESHED', () => {
    expect(shouldValidateFromAuthEvent('TOKEN_REFRESHED')).toBe(false);
  });

  it('does NOT validate on SIGNED_OUT', () => {
    expect(shouldValidateFromAuthEvent('SIGNED_OUT')).toBe(false);
  });
});
