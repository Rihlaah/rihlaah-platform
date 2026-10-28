'use client';

import { createElement, useCallback, useEffect, useRef } from 'react';
import { usePathname, useRouter } from 'next/navigation';

import { toast } from 'sonner';

import {
  buildLoginUrl,
  classifySessionLookup,
  DRAFT_RESTORED_MESSAGE,
  saveDraft,
  SERVER_UNREACHABLE_MESSAGE,
  SESSION_EXPIRED_MESSAGE,
  SIGNED_OUT_OTHER_TAB_MESSAGE,
  takeDraft,
} from '@/lib/auth/session-guard';
import { supabase } from '@/lib/supabase/client';
import { ErrorToast } from '@/components/ui/ErrorToast';
import { SuccessToast } from '@/components/ui/SuccessToast';

const TOAST_DURATION_MS = 6000;

function showErrorToast(message: string): void {
  toast.custom(() => createElement(ErrorToast, { message }), { duration: TOAST_DURATION_MS });
}

function showSuccessToast(message: string): void {
  toast.custom(() => createElement(SuccessToast, { message }), { duration: TOAST_DURATION_MS });
}

async function lookUpSession() {
  try {
    const { data, error } = await supabase.auth.getUser();
    return { user: data.user, error };
  } catch (thrown) {
    return { user: null, error: thrown };
  }
}

interface SessionGuardOptions<T> {
  /** Current form values, saved as the draft when the session ends. */
  values: T;
  /** Applies a restored draft to the form state. */
  restore: (draft: T) => void;
  /** Only a dirty form needs protecting from a sign-out in another tab. */
  isDirty: boolean;
}

export interface SessionGuard {
  /** Verifies the session before a submit; false means the caller must stop. */
  ensureSession: () => Promise<boolean>;
  /** Call from a catch/response branch that saw a 401. */
  handleSessionExpired: () => void;
}

function useLatest<T>(value: T) {
  const ref = useRef(value);
  useEffect(() => {
    ref.current = value;
  });
  return ref;
}

/** Keeps a draft of an organizer form across a lost session and restores it after login. */
export function useSessionGuard<T>(options: SessionGuardOptions<T>): SessionGuard {
  const pathname = usePathname();
  const router = useRouter();
  const latest = useLatest(options);

  const sendToLogin = useCallback(
    (message: string) => {
      saveDraft(pathname, latest.current.values);
      showErrorToast(message);
      router.replace(buildLoginUrl(pathname));
    },
    [pathname, router, latest],
  );

  useEffect(() => {
    const draft = takeDraft<T>(pathname);
    if (draft !== null) {
      latest.current.restore(draft);
      showSuccessToast(DRAFT_RESTORED_MESSAGE);
    }
  }, [pathname, latest]);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT' && latest.current.isDirty) {
        sendToLogin(SIGNED_OUT_OTHER_TAB_MESSAGE);
      }
    });
    return () => data.subscription.unsubscribe();
  }, [sendToLogin, latest]);

  const ensureSession = useCallback(async () => {
    const result = classifySessionLookup(await lookUpSession());
    if (result === 'unauthenticated') {
      sendToLogin(SESSION_EXPIRED_MESSAGE);
    } else if (result === 'unreachable') {
      showErrorToast(SERVER_UNREACHABLE_MESSAGE);
    }
    return result === 'authenticated';
  }, [sendToLogin]);

  const handleSessionExpired = useCallback(
    () => sendToLogin(SESSION_EXPIRED_MESSAGE),
    [sendToLogin],
  );

  return { ensureSession, handleSessionExpired };
}
