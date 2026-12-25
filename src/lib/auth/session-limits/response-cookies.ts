import { LAST_ACTIVITY_COOKIE, LAST_ACTIVITY_COOKIE_MAX_AGE_SECONDS } from './activity-cookie';

import type { NextResponse } from 'next/server';

/** Refreshes the last-activity cookie on a response (the browser writes it too, so it is not httpOnly). */
export function writeLastActivityCookie(
  response: NextResponse,
  { now, secure }: { now: number; secure: boolean },
): void {
  response.cookies.set(LAST_ACTIVITY_COOKIE, String(now), {
    path: '/',
    sameSite: 'lax',
    secure,
    maxAge: LAST_ACTIVITY_COOKIE_MAX_AGE_SECONDS,
  });
}

export function deleteLastActivityCookie(response: NextResponse): void {
  response.cookies.delete(LAST_ACTIVITY_COOKIE);
}
