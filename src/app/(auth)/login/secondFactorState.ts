import type { LoginState, SecondFactorKind } from './loginTypes';

// Card #691: pure state moves of the second sign-in step. The password stays
// in `LoginState` only while the step is open: leaving the step wipes it.

const TOTP_LENGTH = 6;
const RECOVERY_LENGTH = 10;

export function startSecondFactor(state: LoginState): LoginState {
  return { ...state, secondFactor: 'code', secondFactorCode: '', error: '', loading: false };
}

export function switchSecondFactorKind(state: LoginState): LoginState {
  const next: SecondFactorKind = state.secondFactor === 'recovery' ? 'code' : 'recovery';
  return { ...state, secondFactor: next, secondFactorCode: '', error: '' };
}

export function leaveSecondFactor(state: LoginState): LoginState {
  return { ...state, secondFactor: null, secondFactorCode: '', password: '' };
}

// After a correct code the page must not fall back to the password form while
// the access checks and the redirect run: `signingIn` shows a loader instead.
export function startSigningIn(state: LoginState): LoginState {
  return { ...leaveSecondFactor(state), signingIn: true };
}

export function stopSigningIn(state: LoginState): LoginState {
  return { ...state, signingIn: false };
}

export function showRecoveryNotice(state: LoginState, userId: string): LoginState {
  return { ...leaveSecondFactor(state), recoveryNoticeUserId: userId };
}

export function cleanTotpCode(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, TOTP_LENGTH);
}

export function cleanRecoveryCode(raw: string): string {
  return raw.replace(/\s/g, '').toUpperCase();
}

function recoveryLettersOf(code: string): string {
  return code.replace(/-/g, '');
}

export function isCodeComplete(kind: SecondFactorKind, code: string): boolean {
  if (kind === 'code') {
    return code.length === TOTP_LENGTH;
  }
  return recoveryLettersOf(code).length === RECOVERY_LENGTH;
}
