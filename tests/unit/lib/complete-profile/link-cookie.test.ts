import { describe, expect, it } from 'vitest';

import {
  completeProfileCookieName,
  completeProfileHandle,
  completeProfileTokenOf,
} from '@/lib/complete-profile/link-cookie';

// The page behind the mailed "gegevens aanvullen" link keeps its token in a cookie; the address
// only holds a handle that says which cookie belongs to this tab.

const FIRST_TOKEN = '3b9f1c52-7d24-4e8a-9c61-5a0e2d7f8b13';
const SECOND_TOKEN = '6f1c2a34-5b6d-4e7f-8a9b-0c1d2e3f4a5b';

function cookieJar(cookies: Record<string, string>) {
  return (name: string) => cookies[name];
}

function jarOf(...tokens: string[]) {
  return cookieJar(
    Object.fromEntries(
      tokens.map((token) => [completeProfileCookieName(completeProfileHandle(token)), token]),
    ),
  );
}

describe('completeProfileHandle', () => {
  it('is short, stable and does not show the token', () => {
    const handle = completeProfileHandle(FIRST_TOKEN);

    expect(handle).toMatch(/^[0-9a-f]{16}$/);
    expect(completeProfileHandle(FIRST_TOKEN)).toBe(handle);
    expect(FIRST_TOKEN.replaceAll('-', '')).not.toContain(handle);
  });

  it('differs per token', () => {
    expect(completeProfileHandle(FIRST_TOKEN)).not.toBe(completeProfileHandle(SECOND_TOKEN));
  });
});

describe('completeProfileTokenOf', () => {
  it('reads the token of its own link, also with two links in one browser', () => {
    const readCookie = jarOf(FIRST_TOKEN, SECOND_TOKEN);

    expect(completeProfileTokenOf(completeProfileHandle(FIRST_TOKEN), readCookie)).toBe(
      FIRST_TOKEN,
    );
    expect(completeProfileTokenOf(completeProfileHandle(SECOND_TOKEN), readCookie)).toBe(
      SECOND_TOKEN,
    );
  });

  it('has no token without the cookie of this link', () => {
    const handle = completeProfileHandle(FIRST_TOKEN);

    expect(completeProfileTokenOf(handle, cookieJar({}))).toBeNull();
    expect(completeProfileTokenOf(handle, jarOf(SECOND_TOKEN))).toBeNull();
  });

  it('refuses a cookie that holds the token of another link', () => {
    const handle = completeProfileHandle(FIRST_TOKEN);
    const readCookie = cookieJar({ [completeProfileCookieName(handle)]: SECOND_TOKEN });

    expect(completeProfileTokenOf(handle, readCookie)).toBeNull();
  });

  it('refuses a cookie that holds no uuid', () => {
    const handle = completeProfileHandle('abc');
    const readCookie = cookieJar({ [completeProfileCookieName(handle)]: 'abc' });

    expect(completeProfileTokenOf(handle, readCookie)).toBeNull();
  });

  it.each([undefined, null, '', 'abc', FIRST_TOKEN])('has no token for the link %s', (link) => {
    expect(completeProfileTokenOf(link, () => FIRST_TOKEN)).toBeNull();
  });

  it('has no token for a link that is in the address twice', () => {
    const handle = completeProfileHandle(FIRST_TOKEN);

    expect(completeProfileTokenOf([handle, handle], jarOf(FIRST_TOKEN))).toBeNull();
  });
});
