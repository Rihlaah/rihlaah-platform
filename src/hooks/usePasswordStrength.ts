'use client';

import { useEffect, useMemo, useState } from 'react';

import { loadPasswordPolicy } from '@/lib/auth-policy/password-policy-loader';
import {
  isStrengthEstimatorReady,
  type PasswordContext,
  passwordScore,
} from '@/lib/auth-policy/password-strength';

/** The zxcvbn score 0 to 4 for the meter, or null while empty or loading. Advice only. */
export function usePasswordStrength(password: string, context: PasswordContext): number | null {
  const [ready, setReady] = useState(isStrengthEstimatorReady);
  useEffect(() => {
    let active = true;
    loadPasswordPolicy().then(
      () => active && setReady(true),
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, []);
  const contextKey = JSON.stringify(context);
  return useMemo(
    () =>
      ready && password !== ''
        ? passwordScore(password, JSON.parse(contextKey) as PasswordContext)
        : null,
    [ready, password, contextKey],
  );
}
