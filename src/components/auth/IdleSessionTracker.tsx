'use client';

import { useEffect } from 'react';

import { createActivityReporter } from '@/lib/auth/activity-report';
import { buildLoginUrl } from '@/lib/auth/session-guard';
import {
  clearRecordedActivity,
  readLastActivity,
  recordActivity,
} from '@/lib/auth/session-limits/browser-activity';
import {
  clockOffsetFromCookie,
  IDLE_CHECK_INTERVAL_MS,
  isIdle,
  isWriteDue,
} from '@/lib/auth/session-limits/idle-check';
import { SESSION_IDLE_NOTICE } from '@/lib/auth/session-limits/limits';
import { supabase } from '@/lib/supabase/client';

const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'wheel', 'scroll', 'touchstart'] as const;

async function signOutForIdleness(): Promise<void> {
  await supabase.auth.signOut({ scope: 'local' });
  clearRecordedActivity();
  const path = `${window.location.pathname}${window.location.search}`;
  window.location.assign(buildLoginUrl(path, SESSION_IDLE_NOTICE));
}

/**
 * Keeps the idle limit of a signed-in browser session. User activity is written
 * to a cookie every tab shares, so activity in one tab keeps all tabs signed in.
 * An open tab checks about once a minute and when it becomes visible again. The
 * proxy checks the same cookie on navigation, for a browser that was closed.
 * The same activity is reported to the backend for the admin panel.
 */
function useIdleSessionTracking(): void {
  useEffect(() => {
    // The proxy wrote the cookie in server time on this page load: learn the
    // browser clock's offset from it before the browser writes anything.
    const clockOffset = clockOffsetFromCookie(readLastActivity(), Date.now());
    const serverNow = () => Date.now() + clockOffset;
    const reportActivity = createActivityReporter(supabase);
    let lastWriteAt: number | null = null;
    let signingOut = false;

    const expireWhenIdle = (now: number): boolean => {
      if (signingOut || !isIdle(readLastActivity(), now)) {
        return signingOut;
      }
      signingOut = true;
      void signOutForIdleness();
      return true;
    };

    // The check runs before the write: a first click after a long sleep must not
    // count as the activity that keeps the session alive.
    const onActivity = () => {
      const now = serverNow();
      if (!isWriteDue(lastWriteAt, now) || expireWhenIdle(now)) {
        return;
      }
      lastWriteAt = now;
      recordActivity(now);
      void reportActivity(now);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        onActivity();
      }
    };

    ACTIVITY_EVENTS.forEach((name) => window.addEventListener(name, onActivity, { passive: true }));
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', onVisibilityChange);
    const timer = window.setInterval(() => expireWhenIdle(serverNow()), IDLE_CHECK_INTERVAL_MS);
    onActivity();

    return () => {
      ACTIVITY_EVENTS.forEach((name) => window.removeEventListener(name, onActivity));
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', onVisibilityChange);
      window.clearInterval(timer);
    };
  }, []);
}

export default function IdleSessionTracker() {
  useIdleSessionTracking();
  return null;
}
