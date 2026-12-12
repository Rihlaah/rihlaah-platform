'use client';

import { useEffect } from 'react';

import {
  identifyPosthogUser,
  isPosthogUserIdentified,
  resetPosthogUser,
} from '@/lib/observability/posthog/posthog-identity';
import { supabase } from '@/lib/supabase/client';
import { useCurrentUser } from '@/hooks/queries/useCurrentUser';

// Card #667: who PostHog records. Only mount these while PostHog is active.

/**
 * Identifies the signed-in user from the cached current-user query. Mount it
 * on signed-in pages only: elsewhere the query would cache a `null` user that
 * the dashboard then reads after a client-side sign-in.
 */
export function usePosthogIdentify(): void {
  const { data: user } = useCurrentUser();

  useEffect(() => {
    if (user) {
      identifyPosthogUser(user);
    }
  }, [user]);
}

async function resetWhenSessionIsGone(): Promise<void> {
  if (!isPosthogUserIdentified()) {
    return;
  }
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) {
    resetPosthogUser();
  }
}

/**
 * Every sign-out resets PostHog. A browser sign-out fires SIGNED_OUT; one the
 * server does (the proxy, the auth callback) leaves no session behind, which
 * the next navigation notices.
 */
export function usePosthogSignOutReset(pathname: string): void {
  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        resetPosthogUser();
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    void resetWhenSessionIsGone();
  }, [pathname]);
}
