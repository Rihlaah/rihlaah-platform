'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

import {
  buildPasswordFormState,
  type PasswordFormState,
  type PolicyLoadStatus,
} from '@/lib/auth-policy/password-form-state';
import { isStrengthEstimatorReady, type PasswordContext } from '@/lib/auth-policy/password-policy';
import { loadPasswordPolicy } from '@/lib/auth-policy/password-policy-loader';

export interface NewPasswordValue {
  password: string;
  valid: boolean;
}

function initialStatus(): PolicyLoadStatus {
  return isStrengthEstimatorReady() ? 'ready' : 'loading';
}

function usePolicyStatus(): PolicyLoadStatus {
  const [status, setStatus] = useState<PolicyLoadStatus>(initialStatus);
  useEffect(() => {
    let active = true;
    loadPasswordPolicy().then(
      () => active && setStatus('ready'),
      () => active && setStatus('failed'),
    );
    return () => {
      active = false;
    };
  }, []);
  return status;
}

function useReportedValue(value: NewPasswordValue, onChange: (value: NewPasswordValue) => void) {
  const latestOnChange = useRef(onChange);
  useEffect(() => {
    latestOnChange.current = onChange;
  });
  useEffect(() => {
    latestOnChange.current({ password: value.password, valid: value.valid });
  }, [value.password, value.valid]);
}

export function useNewPasswordForm(
  context: PasswordContext,
  onChange: (value: NewPasswordValue) => void,
) {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const policy = usePolicyStatus();
  const contextKey = JSON.stringify(context);
  const state: PasswordFormState = useMemo(
    () =>
      buildPasswordFormState({
        password,
        confirmation,
        context: JSON.parse(contextKey) as PasswordContext,
        policy,
      }),
    [password, confirmation, contextKey, policy],
  );
  useReportedValue({ password, valid: state.valid }, onChange);
  return { password, setPassword, confirmation, setConfirmation, state, policy };
}

/**
 * Server problems stay visible until the person edits a field again.
 * Returns the problems to show and a wrapper that dismisses them on edit.
 */
export function useDismissOnEdit<T>(serverValue: T | null) {
  const [dismissed, setDismissed] = useState<T | null>(null);
  const shown = serverValue !== null && serverValue !== dismissed ? serverValue : null;
  const dismissOnEdit = (setter: (value: string) => void) => (value: string) => {
    setDismissed(serverValue);
    setter(value);
  };
  return { shown, dismissOnEdit };
}
