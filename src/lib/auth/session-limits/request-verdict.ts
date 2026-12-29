import { clampFutureActivity, parseLastActivity } from './activity-cookie';
import { type SessionLimitVerdict, sessionLimitVerdict } from './limits';
import { signInTimeOfAccessToken } from './sign-in-time';

export interface RequestSessionFacts {
  accessToken: string | null | undefined;
  /** Raw value of the last-activity cookie, if the browser sent one. */
  lastActivityCookie: string | undefined;
  now: number;
}

/**
 * Verdict for one browser request. A missing or malformed cookie counts as
 * "active now", so sessions that exist when this ships are not signed out; the
 * proxy then writes the cookie.
 */
export function verdictOfRequest({
  accessToken,
  lastActivityCookie,
  now,
}: RequestSessionFacts): SessionLimitVerdict {
  return sessionLimitVerdict({
    signedInAt: signInTimeOfAccessToken(accessToken),
    lastActivityAt: clampFutureActivity(parseLastActivity(lastActivityCookie), now),
    now,
  });
}
