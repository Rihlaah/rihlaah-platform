import { activationErrorKey, activationErrorMessage } from './activation-messages';

import type { ActivationApiResult, ActivationTokenStatus, TokenValidation } from './activation-api';
import type { PasswordProblem } from '@/lib/auth-policy/password-policy';
import type { Translate } from '@/lib/i18n/translate';

// State machine of the /activeren page (card #618). Pure functions, so every
// transition is unit-tested without rendering. Opening the page only ever
// validates the token; it is consumed by activate-account on form submit.

export type ActivationPageState =
  | { kind: 'loading' }
  | { kind: 'valid'; displayName: string | null; appOnly: boolean | null }
  | { kind: 'success'; email: string | null; appOnly: boolean | null }
  | { kind: 'expired'; reason: 'expired' | 'revoked' }
  | { kind: 'resent' }
  | { kind: 'used'; appOnly: boolean | null }
  | { kind: 'invalid' }
  // validate-activation-token itself failed (rate limit, network, 500).
  | { kind: 'unavailable'; message: string; messageKey: string };

/** What a submit or a resend reports back: the next state plus an inline error. */
export interface ActivationTransition {
  state: ActivationPageState;
  error: string | null;
}

// Mirrors the backend's isWellFormedActivationToken: anything else is invalid
// without spending a request (and a rate-limit hit) on it.
const RAW_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function isActivationToken(token: string): boolean {
  return RAW_TOKEN_PATTERN.test(token);
}

export function readTokenFromSearch(search: string): string | null {
  const token = new URLSearchParams(search).get('token');
  return token && isActivationToken(token) ? token : null;
}

export function stateForTokenStatus(
  status: ActivationTokenStatus | undefined,
  displayName: string | null = null,
  appOnly: boolean | null = null,
): ActivationPageState {
  if (status === 'valid') {
    return { kind: 'valid', displayName, appOnly };
  }
  if (status === 'expired' || status === 'revoked') {
    return { kind: 'expired', reason: status };
  }
  if (status === 'used') {
    return { kind: 'used', appOnly };
  }
  return { kind: 'invalid' };
}

export function stateFromValidation(
  result: ActivationApiResult<TokenValidation>,
): ActivationPageState {
  if (result.ok) {
    return stateForTokenStatus(result.data.status, result.data.displayName, result.data.appOnly);
  }
  if (result.errorCode === 'invalid_request') {
    return { kind: 'invalid' };
  }
  return {
    kind: 'unavailable',
    message: activationErrorMessage(result.errorCode),
    messageKey: activationErrorKey(result.errorCode),
  };
}

// app_only is only learned while validating, so it travels with the state.
function appOnlyOf(state: ActivationPageState): boolean | null {
  return state.kind === 'valid' || state.kind === 'used' || state.kind === 'success'
    ? state.appOnly
    : null;
}

export function transitionAfterActivation(
  current: ActivationPageState,
  result: ActivationApiResult<{ email: string | null }>,
  translate?: Translate,
): ActivationTransition {
  if (result.ok) {
    return {
      state: { kind: 'success', email: result.data.email, appOnly: appOnlyOf(current) },
      error: null,
    };
  }
  if (result.errorCode === 'token_not_usable') {
    return {
      state: stateForTokenStatus(result.tokenStatus, null, appOnlyOf(current)),
      error: null,
    };
  }
  // rate_limited, internal_error...: the token is still usable, so the form
  // stays and says what went wrong. weak_password has no banner: the form
  // lists the named problems itself (see weakPasswordProblems).
  const error =
    result.errorCode === 'weak_password'
      ? null
      : activationErrorMessage(result.errorCode, translate);
  return { state: current, error };
}

/** The rule's problems of a `weak_password` answer (empty: none named), else null. */
export function weakPasswordProblems(
  result: ActivationApiResult<unknown>,
): PasswordProblem[] | null {
  return !result.ok && result.errorCode === 'weak_password' ? (result.problems ?? []) : null;
}

export function transitionAfterResend(
  current: ActivationPageState,
  result: ActivationApiResult<{ expiresAt: string | null }>,
  translate?: Translate,
): ActivationTransition {
  if (result.ok) {
    return { state: { kind: 'resent' }, error: null };
  }
  if (result.errorCode === 'already_activated') {
    return { state: { kind: 'used', appOnly: null }, error: null };
  }
  if (result.errorCode === 'invalid_token') {
    return { state: { kind: 'invalid' }, error: null };
  }
  return { state: current, error: activationErrorMessage(result.errorCode, translate) };
}
