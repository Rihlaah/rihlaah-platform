'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import {
  activateAccount,
  resendActivationByToken,
  validateActivationToken,
} from '@/lib/activation/activation-api';
import { validateActivationPassword } from '@/lib/activation/activation-messages';
import {
  type ActivationPageState,
  type ActivationTransition,
  readTokenFromSearch,
  stateFromValidation,
  transitionAfterActivation,
  transitionAfterResend,
} from '@/lib/activation/activation-page-state';

export interface ActivationFlow {
  state: ActivationPageState;
  error: string | null;
  busy: boolean;
  submitPassword: (password: string, confirmation: string) => Promise<void>;
  requestNewLink: () => Promise<void>;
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
  const { state, setState } = useInitialValidation(tokenRef);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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
    async (password: string, confirmation: string) => {
      const inputError = validateActivationPassword(password, confirmation);
      if (inputError) {
        setError(inputError);
        return;
      }
      await run(async (token) =>
        transitionAfterActivation(state, await activateAccount(token, password)),
      );
    },
    [run, state],
  );

  const requestNewLink = useCallback(
    () => run(async (token) => transitionAfterResend(state, await resendActivationByToken(token))),
    [run, state],
  );

  return { state, error, busy, submitPassword, requestNewLink };
}
