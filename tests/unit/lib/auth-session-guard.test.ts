import { describe, expect, it } from 'vitest';

import {
  buildLoginUrl,
  classifySessionLookup,
  draftStorageKey,
  isUnauthorizedFailure,
  isUnreachableError,
  loginNoticeKey,
  resolveLoginNotice,
  resolveSafeNextPath,
  saveDraft,
  takeDraft,
  UnauthorizedError,
} from '@/lib/auth/session-guard';

function memoryStorage() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
}

describe('classifySessionLookup', () => {
  it('treats a user without error as authenticated', () => {
    expect(classifySessionLookup({ user: { id: 'u' }, error: null })).toBe('authenticated');
  });

  it('treats a missing session as unauthenticated', () => {
    expect(classifySessionLookup({ user: null, error: null })).toBe('unauthenticated');
    const missing = {
      name: 'AuthSessionMissingError',
      status: 400,
      message: 'Auth session missing',
    };
    expect(classifySessionLookup({ user: null, error: missing })).toBe('unauthenticated');
  });

  it('treats network failures and 5xx as unreachable, not signed out', () => {
    expect(classifySessionLookup({ user: null, error: new TypeError('fetch failed') })).toBe(
      'unreachable',
    );
    expect(classifySessionLookup({ user: null, error: { status: 503 } })).toBe('unreachable');
    expect(classifySessionLookup({ user: null, error: { name: 'AuthRetryableFetchError' } })).toBe(
      'unreachable',
    );
    expect(isUnreachableError({ message: 'Failed to fetch' })).toBe(true);
    expect(isUnreachableError(null)).toBe(false);
  });
});

describe('isUnauthorizedFailure', () => {
  it('recognises 401 responses and UnauthorizedError', () => {
    expect(isUnauthorizedFailure({ status: 401 })).toBe(true);
    expect(isUnauthorizedFailure(new UnauthorizedError())).toBe(true);
    expect(isUnauthorizedFailure(new Error('Unauthorized'))).toBe(true);
    expect(isUnauthorizedFailure(new Error('Boom'))).toBe(false);
    expect(isUnauthorizedFailure(undefined)).toBe(false);
  });
});

describe('draft storage', () => {
  it('saves under draft:<pathname> and restores exactly once', () => {
    const storage = memoryStorage();
    expect(saveDraft('/dashboard/x', { name: 'Umrah' }, storage)).toBe(true);
    expect(storage.getItem(draftStorageKey('/dashboard/x'))).toBe('{"name":"Umrah"}');
    expect(takeDraft('/dashboard/x', storage)).toEqual({ name: 'Umrah' });
    expect(takeDraft('/dashboard/x', storage)).toBeNull();
  });

  it('survives missing storage and corrupt JSON', () => {
    expect(saveDraft('/a', {}, null)).toBe(false);
    const storage = memoryStorage();
    storage.setItem(draftStorageKey('/a'), '{oops');
    expect(takeDraft('/a', storage)).toBeNull();
  });
});

describe('login url helpers', () => {
  it('encodes the next path and rejects open redirects', () => {
    expect(buildLoginUrl('/dashboard/organisator/reizen/nieuw')).toBe(
      '/login?next=%2Fdashboard%2Forganisator%2Freizen%2Fnieuw',
    );
    expect(buildLoginUrl('/dashboard', 'session_idle')).toBe(
      '/login?error=session_idle&next=%2Fdashboard',
    );
    expect(resolveSafeNextPath('/dashboard/organisator/reizen')).toBe(
      '/dashboard/organisator/reizen',
    );
    expect(resolveSafeNextPath('//evil.com')).toBe('/dashboard');
    expect(resolveSafeNextPath('https://evil.com')).toBe('/dashboard');
    expect(resolveSafeNextPath(null)).toBe('/dashboard');
  });

  it('maps middleware error codes to Dutch notices', () => {
    expect(resolveLoginNotice('account_deactivated')).toBe('Je account is gedeactiveerd.');
    expect(resolveLoginNotice('session_idle')).toBe(
      'Je bent uitgelogd omdat je 8 uur niet actief was. Log opnieuw in.',
    );
    expect(resolveLoginNotice('session_max_age')).toBe(
      'Je sessie is na 7 dagen verlopen. Log opnieuw in.',
    );
    expect(resolveLoginNotice('nope')).toBe('');
  });
});

describe('loginNoticeKey', () => {
  it('names the catalog key of the notice for a login error code', () => {
    expect(loginNoticeKey('session_expired')).toBe('session.expired');
    expect(loginNoticeKey('web_access_denied')).toBe('flowErrors.roleNotAllowed');
    expect(loginNoticeKey('session_idle')).toBe('session.idleTimeout');
    expect(loginNoticeKey('session_max_age')).toBe('session.maxAge');
  });

  it('has no key for an unknown or missing code', () => {
    expect(loginNoticeKey('nope')).toBeNull();
    expect(loginNoticeKey(null)).toBeNull();
  });
});
