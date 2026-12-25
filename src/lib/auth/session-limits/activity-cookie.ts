/**
 * The last user activity as a plain epoch-ms cookie. The browser writes it
 * (throttled) while the user is active; the proxy refreshes it on page
 * navigations and checks it, so a browser that was closed and reopened later
 * cannot show a protected page. Cookies are shared by every tab, so activity in
 * one tab keeps all of them signed in.
 */
export const LAST_ACTIVITY_COOKIE = 'rihlaah_last_activity';

const SECONDS_PER_DAY = 86_400;
const COOKIE_LIFETIME_DAYS = 30;

/**
 * Outlives the absolute limit (7 days) by far: the cookie must still be there
 * when a browser that stayed closed comes back, so "absent" only means a first
 * visit after the deploy or cleared cookies.
 */
export const LAST_ACTIVITY_COOKIE_MAX_AGE_SECONDS = COOKIE_LIFETIME_DAYS * SECONDS_PER_DAY;

/** A cookie value further ahead of the server clock than this is not believed. */
export const FUTURE_ACTIVITY_TOLERANCE_MS = 300_000;

/** A value from the future (a skewed browser clock) counts as now, never as "active forever". */
export function clampFutureActivity(timestamp: number | null, now: number): number | null {
  if (timestamp === null) {
    return null;
  }
  return timestamp - now > FUTURE_ACTIVITY_TOLERANCE_MS ? now : timestamp;
}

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
