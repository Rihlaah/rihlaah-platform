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
  readTokenFromSearch,
  stateFromValidation,
  transitionAfterActivation,
  transitionAfterResend,
  weakPasswordProblems,
} from '@/lib/activation/activation-page-state';
import { useCaptchaChallenge } from '@/hooks/useCaptchaChallenge';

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
}

// Opening the page only VALIDATES the token (read-only), so a mail scanner or
// a second visit never uses it up. activate-account runs on submit only.
function useInitialValidation(tokenRef: React.RefObject<string | null>) {
  const [state, setState] = useState<ActivationPageState>({ kind: 'loading' });

  useEffect(() => {
    const token = readTokenFromSearch(window.location.search);
    tokenRef.current = token;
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
  }, [tokenRef]);

  return { state, setState };
}

export function useActivationFlow(): ActivationFlow {
  const tokenRef = useRef<string | null>(null);
  const busyRef = useRef(false);
  const translate = useTranslations('auth');
  const { state, setState } = useInitialValidation(tokenRef);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [weakProblems, setWeakProblems] = useState<PasswordProblem[] | null>(null);
  const captcha = useCaptchaChallenge();

  const run = useCallback(
    async (action: (token: string) => Promise<ActivationTransition>) => {
      const token = tokenRef.current;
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
    [setState],
  );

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

  return { state, error, busy, weakProblems, submitPassword, requestNewLink, captcha };
}
