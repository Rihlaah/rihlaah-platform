'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';

import {
  activateAccount,
  resendActivationByToken,
  validateActivationToken,
} from '@/lib/activation/activation-api';
import {
  type ActivationPageState,
  type ActivationTransition,
  isActivationToken,
  stateFromValidation,
  transitionAfterActivation,
  transitionAfterResend,
  weakPasswordProblems,
} from '@/lib/activation/activation-page-state';
import { useCaptchaChallenge } from '@/hooks/useCaptchaChallenge';
import { useLinkToken } from '@/hooks/useLinkToken';

import type { CaptchaChallenge } from '@/hooks/useCaptchaChallenge';
import type { PasswordProblem } from '@/lib/auth-policy/password-policy';

export interface ActivationFlow {
  state: ActivationPageState;
  error: string | null;
  busy: boolean;
  /** From a `weak_password` answer: the named problems, `[]` when none were named. */
  weakProblems: PasswordProblem[] | null;
  submitPassword: (password: string) => Promise<void>;
  requestNewLink: () => Promise<void>;
  /** Turnstile step of the expired-link screen (card #690). */
  captcha: CaptchaChallenge;
  /** The token of the link, which is no longer in the address bar. */
  token: string | null;
  /** Checks the link again after the check itself failed. */
  retry: () => void;
}

// Card #819: the token leaves the address bar as soon as it is read and is held
// in memory; null means the link carries none we could have made.
function useActivationToken(): { reading: boolean; token: string | null } {
  const link = useLinkToken();
  const token = link.kind === 'token' && isActivationToken(link.token) ? link.token : null;
  return { reading: link.kind === 'reading', token };
}

// Opening the page only VALIDATES the token (read-only), so a mail scanner or
// a second visit never uses it up. activate-account runs on submit only.
function useInitialValidation() {
  const { reading, token } = useActivationToken();
  const [state, setState] = useState<ActivationPageState>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (reading) {
      return;
    }
    if (!token) {
      setState({ kind: 'invalid' });
      return;
    }
    let cancelled = false;
    void validateActivationToken(token).then((result) => {
      if (!cancelled) {
        setState(stateFromValidation(result));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [reading, token, attempt]);

  const retry = useCallback(() => {
    setState({ kind: 'loading' });
    setAttempt((count) => count + 1);
  }, []);

  return { state, setState, token, retry };
}

// Runs one request with the token of the link and shows where it leads.
function useTokenAction(token: string | null, setState: (state: ActivationPageState) => void) {
  const busyRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = useCallback(
    async (action: (token: string) => Promise<ActivationTransition>) => {
      // A double click must not send a second request while one is in flight.
      if (!token || busyRef.current) {
        return;
      }
      busyRef.current = true;
      setBusy(true);
      setError(null);
      const transition = await action(token);
      setState(transition.state);
      setError(transition.error);
      busyRef.current = false;
      setBusy(false);
    },
    [setState, token],
  );

  return { run, error, busy };
}

export function useActivationFlow(): ActivationFlow {
  const translate = useTranslations('auth');
  const { state, setState, token, retry } = useInitialValidation();
  const { run, error, busy } = useTokenAction(token, setState);
  const [weakProblems, setWeakProblems] = useState<PasswordProblem[] | null>(null);
  const captcha = useCaptchaChallenge();

  const submitPassword = useCallback(
    (password: string) =>
      run(async (token) => {
        const result = await activateAccount(token, password);
        setWeakProblems(weakPasswordProblems(result));
        return transitionAfterActivation(state, result, translate);
      }),
    [run, state, translate],
  );

  const requestNewLink = useCallback(
    () =>
      run(async (token) => {
        const sentToken = captcha.token;
        const result = await resendActivationByToken(token, sentToken);
        const transition = transitionAfterResend(state, result, translate);
        const shownByWidget = !result.ok && captcha.settle(result, sentToken) && captcha.enabled;
        return shownByWidget ? { ...transition, error: null } : transition;
      }),
    [run, state, captcha, translate],
  );

  return {
    state,
    error,
    busy,
    weakProblems,
    submitPassword,
    requestNewLink,
    captcha,
    token,
    retry,
  };
}
