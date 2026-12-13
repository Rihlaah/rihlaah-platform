'use client';

import { useCallback, useEffect, useState } from 'react';

import {
  describeUnusableLink,
  LEGACY_RESET_LINK_MESSAGE,
  type LinkTokenStatus,
} from '@/lib/services/auth/flows/auth-flow-messages';
import { resetPassword, validateResetToken } from '@/lib/services/auth/flows/password-reset-client';
import { useLinkToken } from '@/hooks/useLinkToken';

import type { SignInClient } from '@/lib/auth/sign-in-link';
import type { PasswordProblem } from '@/lib/auth-policy/password-policy';

export type ResetPasswordView =
  | { kind: 'loading' }
  | { kind: 'form' }
  | { kind: 'unusable'; message: string }
  | { kind: 'error'; message: string }
  | { kind: 'done'; signInClient: SignInClient | null };

const LOADING: ResetPasswordView = { kind: 'loading' };

function unusable(status: LinkTokenStatus): ResetPasswordView {
  return { kind: 'unusable', message: describeUnusableLink('password-reset', status) };
}

/** Asks the backend what the token is; never uses it up. */
function useTokenCheck(token: string | null) {
  const [checked, setChecked] = useState<ResetPasswordView>(LOADING);
  useEffect(() => {
    if (!token) {
      return;
    }
    let cancelled = false;
    void validateResetToken(token).then((result) => {
      if (cancelled) {
        return;
      }
      if (!result.ok) {
        setChecked({ kind: 'error', message: result.message });
      } else {
        setChecked(result.data === 'valid' ? { kind: 'form' } : unusable(result.data));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [token]);
  return [checked, setChecked] as const;
}

export interface ResetPasswordFlow {
  view: ResetPasswordView;
  submitting: boolean;
  submitError: string | null;
  serverProblems: PasswordProblem[] | null;
  submit: (password: string) => Promise<void>;
}

export function useResetPasswordFlow(): ResetPasswordFlow {
  const reading = useLinkToken();
  const token = reading.kind === 'token' ? reading.token : null;
  const [checked, setChecked] = useTokenCheck(token);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [serverProblems, setServerProblems] = useState<PasswordProblem[] | null>(null);

  const submit = useCallback(
    async (password: string) => {
      if (!token) {
        return;
      }
      setSubmitting(true);
      setSubmitError(null);
      setServerProblems(null);
      const result = await resetPassword(token, password);
      setSubmitting(false);
      if (result.ok) {
        setChecked({ kind: 'done', signInClient: result.data ?? null });
      } else if (result.errorCode === 'token_not_usable') {
        setChecked(unusable(result.status ?? 'invalid'));
      } else if (result.errorCode === 'weak_password') {
        setServerProblems(result.problems ?? []);
      } else {
        setSubmitError(result.message);
      }
    },
    [token, setChecked],
  );

  let view = checked;
  if (reading.kind === 'legacy') {
    view = { kind: 'unusable', message: LEGACY_RESET_LINK_MESSAGE };
  } else if (reading.kind === 'missing') {
    view = unusable('invalid');
  } else if (reading.kind === 'reading') {
    view = LOADING;
  }
  return { view, submitting, submitError, serverProblems, submit };
}
