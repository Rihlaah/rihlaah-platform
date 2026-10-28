import { describe, expect, it } from 'vitest';

import {
  DEFAULT_POST_LOGIN_PATH,
  isBrowserCallbackPath,
  resolvePostLoginPath,
} from '@/lib/auth/post-login-path';

describe('resolvePostLoginPath', () => {
  it('keeps a same-origin path with its query', () => {
    const path = '/dashboard/organisator/mijn-organisatie?mollie=error&reason=user';
    expect(resolvePostLoginPath(path)).toBe(path);
  });

  it.each([null, undefined, '', 'https://evil.test', '//evil.test', '/\\evil.test', 'dashboard'])(
    'falls back to the dashboard for %s',
    (value) => {
      expect(resolvePostLoginPath(value)).toBe(DEFAULT_POST_LOGIN_PATH);
    },
  );
});

describe('isBrowserCallbackPath', () => {
  it('matches only GET on the two provider callbacks', () => {
    expect(isBrowserCallbackPath('/api/organizer/mollie-connect/callback', 'GET')).toBe(true);
    expect(isBrowserCallbackPath('/api/organizer/stripe-connect/authorize', 'GET')).toBe(true);
    expect(isBrowserCallbackPath('/api/organizer/stripe-connect/authorize', 'POST')).toBe(false);
    expect(isBrowserCallbackPath('/api/organizer/mollie-connect/status', 'GET')).toBe(false);
  });
});
