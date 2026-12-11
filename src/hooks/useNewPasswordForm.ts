'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

import {
  buildPasswordFormState,
  type PasswordFormState,
} from '@/lib/auth-policy/password-form-state';

export interface NewPasswordValue {
  password: string;
  valid: boolean;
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

export function useNewPasswordForm(onChange: (value: NewPasswordValue) => void) {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const state: PasswordFormState = useMemo(
    () => buildPasswordFormState({ password, confirmation }),
    [password, confirmation],
  );
  useReportedValue({ password, valid: state.valid }, onChange);
  return { password, setPassword, confirmation, setConfirmation, state };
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
