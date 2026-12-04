import { describe, expect, it } from 'vitest';

import { signInLinkFor, toSignInClient } from '@/lib/auth/sign-in-link';

describe('signInLinkFor', () => {
  it('sends an admin to the admin app login', () => {
    expect(signInLinkFor('admin', 'https://admin.rihlaah.com')).toBe(
      'https://admin.rihlaah.com/login',
    );
  });

  it('ignores whitespace and trailing slashes on the admin app URL', () => {
    expect(signInLinkFor('admin', ' https://admin.rihlaah.com// ')).toBe(
      'https://admin.rihlaah.com/login',
    );
  });

  it('keeps this app login for an admin when the admin app URL is not set', () => {
    expect(signInLinkFor('admin', undefined)).toBe('/login');
    expect(signInLinkFor('admin', '  ')).toBe('/login');
  });

  it.each(['platform', 'app', null, undefined] as const)(
    'keeps this app login for %s',
    (signInClient) => {
      expect(signInLinkFor(signInClient, 'https://admin.rihlaah.com')).toBe('/login');
    },
  );
});

describe('toSignInClient', () => {
  it('accepts only the three client names', () => {
    expect(['admin', 'platform', 'app'].map(toSignInClient)).toEqual(['admin', 'platform', 'app']);
    expect([undefined, null, 0, 'owner', ''].map(toSignInClient)).toEqual([
      null,
      null,
      null,
      null,
      null,
    ]);
  });
});
