'use client';

import { isCaptchaAnswer } from '@/lib/captcha/captcha-challenge-state';
import { flowFailureText } from '@/lib/services/auth/flows/flow-failure-text';
import { signInThroughGateway } from '@/lib/services/auth/flows/sign-in-client';

import {
  cleanRecoveryCode,
  cleanTotpCode,
  leaveSecondFactor,
  showRecoveryNotice,
  startSigningIn,
  stopSigningIn,
  switchSecondFactorKind,
} from './secondFactorState';

import type { LoginState } from './loginTypes';
import type { CaptchaChallenge } from '@/hooks/useCaptchaChallenge';
import type { Translate } from '@/lib/i18n/translate';

// Card #691: the code step after a correct password. The password is resent
// from memory once and wiped when the step ends; nothing is stored.

type StateUpdater = (updater: (prev: LoginState) => LoginState) => void;
type FinishSignIn = (userId: string) => Promise<void>;

const GENERIC_ERROR_KEY = 'login.genericError';
const WRONG_CODE_ERROR_CODE = 'mfa_code_invalid';

export interface SecondFactorDependencies {
  finishSignIn: FinishSignIn;
  captcha: CaptchaChallenge;
  /** The translator of the `auth` namespace. */
  translate: Translate;
}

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
  { finishSignIn, translate }: Pick<SecondFactorDependencies, 'finishSignIn' | 'translate'>,
): () => Promise<void> {
  return async () => {
    const userId = state.recoveryNoticeUserId;
    if (!userId) {
      return;
    }
    setState((prev) => startSigningIn({ ...prev, recoveryNoticeUserId: null, loading: true }));
    try {
      await finishSignIn(userId);
    } catch {
      setState((prev) => ({ ...stopSigningIn(prev), error: translate(GENERIC_ERROR_KEY) }));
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
  { finishSignIn, captcha, translate }: SecondFactorDependencies,
): SecondFactorHandlers {
  const handleSecondFactorSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!captcha.canSubmit) {
      return;
    }
    const sentToken = captcha.token;
    setState((prev) => ({ ...stopSigningIn(prev), loading: true, error: '' }));
    try {
      const signedIn = await signInThroughGateway({
        email: state.email,
        password: state.password,
        ...codeFieldsOf(state),
        captchaToken: sentToken,
      });
      if (!signedIn.ok) {
        const shownByWidget = captcha.settle(signedIn, sentToken) && captcha.enabled;
        const message = flowFailureText(translate, signedIn);
        setState((prev) => rejectedState(prev, { ...signedIn, message }, shownByWidget));
        return;
      }
      if (signedIn.data.recoveryCodeUsed) {
        setState((prev) => showRecoveryNotice(prev, signedIn.data.id));
        return;
      }
      setState((prev) => startSigningIn(prev));
      await finishSignIn(signedIn.data.id);
    } catch {
      setState((prev) => ({ ...stopSigningIn(prev), error: translate(GENERIC_ERROR_KEY) }));
    } finally {
      setState((prev) => ({ ...prev, loading: false }));
    }
  };

  return {
    handleSecondFactorSubmit,
    ...useSecondFactorEditing(setState),
    handleRecoveryNoticeContinue: useRecoveryNoticeContinue(state, setState, {
      finishSignIn,
      translate,
    }),
  };
}

// A wrong code keeps the step; anything else (a block looks like a wrong
// password) goes back to the password form with the neutral message.
// A captcha answer also keeps the step and the typed code: the widget (or, with
// no widget, the neutral line) asks for one more try with the same code.
function rejectedState(
  prev: LoginState,
  answer: { errorCode: string; message: string },
  shownByWidget: boolean,
): LoginState {
  if (isCaptchaAnswer(answer.errorCode)) {
    return { ...prev, error: shownByWidget ? '' : answer.message };
  }
  if (answer.errorCode === WRONG_CODE_ERROR_CODE) {
    return { ...prev, secondFactorCode: '', error: answer.message };
  }
  return { ...leaveSecondFactor(prev), error: answer.message };
}
