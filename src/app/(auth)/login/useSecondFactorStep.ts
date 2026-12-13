'use client';

import { signInThroughGateway } from '@/lib/services/auth/flows/sign-in-client';

import {
  cleanRecoveryCode,
  cleanTotpCode,
  leaveSecondFactor,
  showRecoveryNotice,
  switchSecondFactorKind,
} from './secondFactorState';

import type { LoginState } from './loginTypes';

// Card #691: the code step after a correct password. The password is resent
// from memory once and wiped when the step ends; nothing is stored.

type StateUpdater = (updater: (prev: LoginState) => LoginState) => void;
type FinishSignIn = (userId: string) => Promise<void>;

const GENERIC_ERROR = 'Er is een fout opgetreden. Probeer het opnieuw.';
const WRONG_CODE_ERROR_CODE = 'mfa_code_invalid';

export interface SecondFactorHandlers {
  handleSecondFactorSubmit: (event: React.FormEvent) => Promise<void>;
  handleSecondFactorCodeChange: (value: string) => void;
  handleSecondFactorSwitch: () => void;
  handleSecondFactorCancel: () => void;
  handleRecoveryNoticeContinue: () => Promise<void>;
}

function codeFieldsOf(state: LoginState): { mfaCode?: string; recoveryCode?: string } {
  return state.secondFactor === 'recovery'
    ? { recoveryCode: state.secondFactorCode }
    : { mfaCode: state.secondFactorCode };
}

function useRecoveryNoticeContinue(
  state: LoginState,
  setState: StateUpdater,
  finishSignIn: FinishSignIn,
): () => Promise<void> {
  return async () => {
    const userId = state.recoveryNoticeUserId;
    if (!userId) {
      return;
    }
    setState((prev) => ({ ...prev, recoveryNoticeUserId: null, loading: true }));
    try {
      await finishSignIn(userId);
    } catch {
      setState((prev) => ({ ...prev, error: GENERIC_ERROR }));
    } finally {
      setState((prev) => ({ ...prev, loading: false }));
    }
  };
}

function useSecondFactorEditing(setState: StateUpdater) {
  return {
    handleSecondFactorCodeChange: (value: string) =>
      setState((prev) => ({
        ...prev,
        secondFactorCode:
          prev.secondFactor === 'recovery' ? cleanRecoveryCode(value) : cleanTotpCode(value),
      })),
    handleSecondFactorSwitch: () => setState((prev) => switchSecondFactorKind(prev)),
    handleSecondFactorCancel: () => setState((prev) => ({ ...leaveSecondFactor(prev), error: '' })),
  };
}

export function useSecondFactorStep(
  state: LoginState,
  setState: StateUpdater,
  finishSignIn: FinishSignIn,
): SecondFactorHandlers {
  const handleSecondFactorSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setState((prev) => ({ ...prev, loading: true, error: '' }));
    try {
      const signedIn = await signInThroughGateway({
        email: state.email,
        password: state.password,
        ...codeFieldsOf(state),
      });
      if (!signedIn.ok) {
        setState((prev) => rejectedState(prev, signedIn.errorCode, signedIn.message));
        return;
      }
      if (signedIn.data.recoveryCodeUsed) {
        setState((prev) => showRecoveryNotice(prev, signedIn.data.id));
        return;
      }
      setState((prev) => leaveSecondFactor(prev));
      await finishSignIn(signedIn.data.id);
    } catch {
      setState((prev) => ({ ...prev, error: GENERIC_ERROR }));
    } finally {
      setState((prev) => ({ ...prev, loading: false }));
    }
  };

  return {
    handleSecondFactorSubmit,
    ...useSecondFactorEditing(setState),
    handleRecoveryNoticeContinue: useRecoveryNoticeContinue(state, setState, finishSignIn),
  };
}

// A wrong code keeps the step; anything else (a block looks like a wrong
// password) goes back to the password form with the neutral message.
function rejectedState(prev: LoginState, errorCode: string, message: string): LoginState {
  if (errorCode === WRONG_CODE_ERROR_CODE) {
    return { ...prev, secondFactorCode: '', error: message };
  }
  return { ...leaveSecondFactor(prev), error: message };
}
