import { sessionLimitVerdict } from './limits';

/** How often activity is written to the cookie, at most. */
export const ACTIVITY_WRITE_INTERVAL_MS = 30_000;

/** How often an open tab asks whether the user has been away too long. */
export const IDLE_CHECK_INTERVAL_MS = 60_000;

/** True when the user was last active longer ago than the idle limit. Unknown activity is not idle. */
export function isIdle(lastActivityAt: number | null, now: number): boolean {
  return sessionLimitVerdict({ signedInAt: null, lastActivityAt, now }) === 'idle';
}

/** Activity events come in bursts: write the cookie only when the last write is old enough. */
export function isWriteDue(lastWriteAt: number | null, now: number): boolean {
  return lastWriteAt === null || now - lastWriteAt >= ACTIVITY_WRITE_INTERVAL_MS;
}

/**
 * How far this browser's clock is behind the server's, learned from the cookie
 * the proxy wrote on this page load (server time). 0 when there is no cookie.
 * Add it to `Date.now()` before writing or comparing the cookie.
 */
export function clockOffsetFromCookie(cookieTimestamp: number | null, browserNow: number): number {
  return cookieTimestamp === null ? 0 : cookieTimestamp - browserNow;
}
