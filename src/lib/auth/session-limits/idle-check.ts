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
