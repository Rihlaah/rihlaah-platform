import { createHash } from 'node:crypto';

import { isUuid } from '@/lib/utils/uuid';

// The mailed "gegevens aanvullen" link opens passport details, so its token must not stay in the
// address bar. The proxy moves it into a cookie (link-redirect.ts) and leaves a handle in the
// address: a one-way hash of the token. The cookie name holds the same handle, so two links open
// in two tabs each keep their own booking, also after a refresh.

export const COMPLETE_PROFILE_PATH = '/booking/complete-profile';
export const COMPLETE_PROFILE_LINK_PARAM = 'link';

// "token" in the name also makes Sentry filter the value out of its events.
const COOKIE_PREFIX = 'complete_profile_token_';
const HANDLE_LENGTH = 16;
const HANDLE_PATTERN = /^[0-9a-f]{16}$/;

export type ReadCookie = (name: string) => string | undefined;

export function completeProfileHandle(token: string): string {
  return createHash('sha256').update(token).digest('hex').slice(0, HANDLE_LENGTH);
}

export function completeProfileCookieName(handle: string): string {
  return `${COOKIE_PREFIX}${handle}`;
}

/** The token behind `?link=<handle>`, or null when this browser holds no matching cookie. */
export function completeProfileTokenOf(
  link: string | string[] | null | undefined,
  readCookie: ReadCookie,
): string | null {
  if (typeof link !== 'string' || !HANDLE_PATTERN.test(link)) {
    return null;
  }
  const token = readCookie(completeProfileCookieName(link));
  return isUuid(token) && completeProfileHandle(token) === link ? token : null;
}
