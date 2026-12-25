import { createHash } from 'node:crypto';

import type { PrivateLinkPage } from './private-link-pages';

// A mailed link opens passport details, so its token must not stay in the address bar. The proxy
// moves it into a cookie (link-redirect.ts) and leaves a handle in the address: a one-way hash of
// the token. The cookie name holds the same handle, so two links open in two tabs each keep their
// own booking or traveller, also after a refresh.

export const PRIVATE_LINK_PARAM = 'link';

const HANDLE_LENGTH = 16;
const HANDLE_PATTERN = /^[0-9a-f]{16}$/;

export type ReadCookie = (name: string) => string | undefined;

export function privateLinkHandle(token: string): string {
  return createHash('sha256').update(token).digest('hex').slice(0, HANDLE_LENGTH);
}

export function privateLinkCookieName(page: PrivateLinkPage, handle: string): string {
  return `${page.cookiePrefix}${handle}`;
}

/** The token behind `?link=<handle>`, or null when this browser holds no matching cookie. */
export function privateLinkTokenOf(
  page: PrivateLinkPage,
  link: string | string[] | null | undefined,
  readCookie: ReadCookie,
): string | null {
  if (typeof link !== 'string' || !HANDLE_PATTERN.test(link)) {
    return null;
  }
  const token = readCookie(privateLinkCookieName(page, link));
  return page.isToken(token) && privateLinkHandle(token) === link ? token : null;
}
