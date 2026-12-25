import {
  expiredLastActivityCookie,
  LAST_ACTIVITY_COOKIE,
  parseLastActivity,
  serializeLastActivityCookie,
} from './activity-cookie';

/** Browser side of the last-activity cookie (see activity-cookie.ts). */

export function readLastActivity(cookieHeader: string = document.cookie): number | null {
  const prefix = `${LAST_ACTIVITY_COOKIE}=`;
  const entry = cookieHeader.split('; ').find((part) => part.startsWith(prefix));
  return parseLastActivity(entry?.slice(prefix.length));
}

export function recordActivity(now: number): void {
  const secure = window.location.protocol === 'https:';
  document.cookie = serializeLastActivityCookie(now, { secure });
}

export function clearRecordedActivity(): void {
  document.cookie = expiredLastActivityCookie();
}
