import { IDLE_LIMIT_MS } from './limits';

/**
 * The last user activity as a plain epoch-ms cookie. The browser writes it
 * (throttled) while the user is active; the proxy refreshes it on page
 * navigations and checks it, so a browser that was closed and reopened later
 * cannot show a protected page. Cookies are shared by every tab, so activity in
 * one tab keeps all of them signed in.
 */
export const LAST_ACTIVITY_COOKIE = 'rihlaah_last_activity';

/** Longest the cookie is worth keeping: past the idle limit it only says "idle". */
export const LAST_ACTIVITY_COOKIE_MAX_AGE_SECONDS = Math.ceil((IDLE_LIMIT_MS * 2) / 1000);

/** Epoch ms from the cookie value, or `null` for a missing or malformed one. */
export function parseLastActivity(value: string | undefined | null): number | null {
  if (!value || !/^\d{1,15}$/.test(value)) {
    return null;
  }
  const timestamp = Number(value);
  return Number.isSafeInteger(timestamp) && timestamp > 0 ? timestamp : null;
}

export interface LastActivityCookieOptions {
  secure: boolean;
}

/** `document.cookie` assignment string for the browser. */
export function serializeLastActivityCookie(
  now: number,
  { secure }: LastActivityCookieOptions,
): string {
  const attributes = [
    `${LAST_ACTIVITY_COOKIE}=${now}`,
    'Path=/',
    'SameSite=Lax',
    `Max-Age=${LAST_ACTIVITY_COOKIE_MAX_AGE_SECONDS}`,
  ];
  return (secure ? [...attributes, 'Secure'] : attributes).join('; ');
}

/** `document.cookie` assignment string that removes the cookie. */
export function expiredLastActivityCookie(): string {
  return `${LAST_ACTIVITY_COOKIE}=; Path=/; SameSite=Lax; Max-Age=0`;
}
