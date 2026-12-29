import { describe, expect, it } from 'vitest';

import {
  privateLinkCookieName,
  privateLinkHandle,
  privateLinkTokenOf,
} from '@/lib/private-link/link-cookie';
import { COMPLETE_PROFILE_LINK, PASSPORT_UPDATE_LINK } from '@/lib/private-link/private-link-pages';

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
      tokens.map((token) => [
        privateLinkCookieName(COMPLETE_PROFILE_LINK, privateLinkHandle(token)),
        token,
      ]),
    ),
  );
}

describe('privateLinkHandle', () => {
  it('is short, stable and does not show the token', () => {
    const handle = privateLinkHandle(FIRST_TOKEN);

    expect(handle).toMatch(/^[0-9a-f]{16}$/);
    expect(privateLinkHandle(FIRST_TOKEN)).toBe(handle);
    expect(FIRST_TOKEN.replaceAll('-', '')).not.toContain(handle);
  });

  it('differs per token', () => {
    expect(privateLinkHandle(FIRST_TOKEN)).not.toBe(privateLinkHandle(SECOND_TOKEN));
  });
});

describe('privateLinkTokenOf', () => {
  it('reads the token of its own link, also with two links in one browser', () => {
    const readCookie = jarOf(FIRST_TOKEN, SECOND_TOKEN);

    expect(
      privateLinkTokenOf(COMPLETE_PROFILE_LINK, privateLinkHandle(FIRST_TOKEN), readCookie),
    ).toBe(FIRST_TOKEN);
    expect(
      privateLinkTokenOf(COMPLETE_PROFILE_LINK, privateLinkHandle(SECOND_TOKEN), readCookie),
    ).toBe(SECOND_TOKEN);
  });

  it('reads a token as the database makes it (card #833)', () => {
    const token = '00112233445566778899aabbccddeeff0011223344556677';

    expect(privateLinkTokenOf(COMPLETE_PROFILE_LINK, privateLinkHandle(token), jarOf(token))).toBe(
      token,
    );
  });

  it('has no token without the cookie of this link', () => {
    const handle = privateLinkHandle(FIRST_TOKEN);

    expect(privateLinkTokenOf(COMPLETE_PROFILE_LINK, handle, cookieJar({}))).toBeNull();
    expect(privateLinkTokenOf(COMPLETE_PROFILE_LINK, handle, jarOf(SECOND_TOKEN))).toBeNull();
  });

  it('refuses a cookie that holds the token of another link', () => {
    const handle = privateLinkHandle(FIRST_TOKEN);
    const readCookie = cookieJar({
      [privateLinkCookieName(COMPLETE_PROFILE_LINK, handle)]: SECOND_TOKEN,
    });

    expect(privateLinkTokenOf(COMPLETE_PROFILE_LINK, handle, readCookie)).toBeNull();
  });

  it('never reads the cookie of another page', () => {
    const token = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718';
    const handle = privateLinkHandle(token);
    const readCookie = cookieJar({ [privateLinkCookieName(PASSPORT_UPDATE_LINK, handle)]: token });

    expect(privateLinkTokenOf(PASSPORT_UPDATE_LINK, handle, readCookie)).toBe(token);
    expect(privateLinkTokenOf(COMPLETE_PROFILE_LINK, handle, readCookie)).toBeNull();
  });

  it('refuses a cookie that holds no token', () => {
    const handle = privateLinkHandle('abc');
    const readCookie = cookieJar({ [privateLinkCookieName(COMPLETE_PROFILE_LINK, handle)]: 'abc' });

    expect(privateLinkTokenOf(COMPLETE_PROFILE_LINK, handle, readCookie)).toBeNull();
  });

  it.each([undefined, null, '', 'abc', FIRST_TOKEN])('has no token for the link %s', (link) => {
    expect(privateLinkTokenOf(COMPLETE_PROFILE_LINK, link, () => FIRST_TOKEN)).toBeNull();
  });

  it('has no token for a link that is in the address twice', () => {
    const handle = privateLinkHandle(FIRST_TOKEN);

    expect(
      privateLinkTokenOf(COMPLETE_PROFILE_LINK, [handle, handle], jarOf(FIRST_TOKEN)),
    ).toBeNull();
  });
});
