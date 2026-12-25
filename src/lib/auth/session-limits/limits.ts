/**
 * Browser sessions of the organizer platform end after 8 hours without user
 * activity, or 7 days after sign-in, whichever comes first. The Supabase
 * project setting is wider on purpose (it also covers the mobile app), and its
 * inactivity timer counts token refreshes, not activity. So the web app
 * enforces these two limits itself. Bearer-token API calls are not browser
 * sessions and are never subject to them.
 */

const MILLISECONDS_PER_HOUR = 60 * 60 * 1000;

export const IDLE_LIMIT_MS = 8 * MILLISECONDS_PER_HOUR;
export const ABSOLUTE_LIMIT_MS = 7 * 24 * MILLISECONDS_PER_HOUR;

/** `?error=` codes the login page turns into a notice (catalog keys in `loginNoticeKey`). */
export const SESSION_IDLE_NOTICE = 'session_idle';
export const SESSION_MAX_AGE_NOTICE = 'session_max_age';

export type SessionLimitVerdict = 'ok' | 'idle' | 'expired';

export interface SessionLimitFacts {
  /** When the session was first signed in; `null` when unknown (never signs out). */
  signedInAt: number | null;
  /** Last user activity; `null` when unknown (never signs out). */
  lastActivityAt: number | null;
  now: number;
}

function isOlderThan(timestamp: number | null, limitMs: number, now: number): boolean {
  return timestamp !== null && now - timestamp > limitMs;
}

/** The absolute limit wins over the idle one: it is the stricter reason to sign in again. */
export function sessionLimitVerdict({
  signedInAt,
  lastActivityAt,
  now,
}: SessionLimitFacts): SessionLimitVerdict {
  if (isOlderThan(signedInAt, ABSOLUTE_LIMIT_MS, now)) {
    return 'expired';
  }
  return isOlderThan(lastActivityAt, IDLE_LIMIT_MS, now) ? 'idle' : 'ok';
}
