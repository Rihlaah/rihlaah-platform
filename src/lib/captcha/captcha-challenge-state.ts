// Card #690: the state of the Turnstile step on a web form. Pure, so it can be
// tested without a browser. The notices are neutral on purpose: they never say
// whether an account exists, only that the form needs the check.

import { dutchText } from '@/lib/i18n/dutch-text';

// Card #703: the text lives in the catalog (namespace `auth`). The keys are for
// screens that translate; the Dutch constants are for plain callers and tests.

const REQUIRED_KEY = 'flowErrors.captchaRequired';
const FAILED_KEY = 'flowErrors.captchaFailed';
const LOAD_FAILED_KEY = 'captcha.loadFailed';

const dutch = dutchText('auth');
export const CAPTCHA_REQUIRED_NOTICE = dutch(REQUIRED_KEY);
export const CAPTCHA_FAILED_NOTICE = dutch(FAILED_KEY);
export const CAPTCHA_LOAD_FAILED_NOTICE = dutch(LOAD_FAILED_KEY);

export interface CaptchaState {
  /** The widget is on screen (the backend asked for it). */
  visible: boolean;
  /** One-time token from the widget; null until it is solved. */
  token: string | null;
  failed: boolean;
  loadFailed: boolean;
  /** Bumped to make the widget reset itself. */
  resetCount: number;
}

export type CaptchaEvent =
  | { type: 'required' }
  | { type: 'failed' }
  | { type: 'token'; token: string }
  | { type: 'expired' }
  | { type: 'spent' }
  | { type: 'load_failed' }
  | { type: 'retry' };

export const INITIAL_CAPTCHA_STATE: CaptchaState = {
  visible: false,
  token: null,
  failed: false,
  loadFailed: false,
  resetCount: 0,
};

export function isCaptchaAnswer(errorCode: string): boolean {
  return errorCode === 'captcha_required' || errorCode === 'captcha_failed';
}

export function captchaReducer(state: CaptchaState, event: CaptchaEvent): CaptchaState {
  switch (event.type) {
    case 'required':
      return { ...state, visible: true, token: null, failed: false };
    case 'failed':
      return {
        ...state,
        visible: true,
        token: null,
        failed: true,
        resetCount: state.resetCount + 1,
      };
    case 'token':
      return { ...state, token: event.token, failed: false, loadFailed: false };
    case 'expired':
      return { ...state, token: null };
    case 'spent':
      return { ...state, token: null, resetCount: state.resetCount + 1 };
    case 'load_failed':
      return { ...state, token: null, loadFailed: true };
    case 'retry':
      return { ...state, loadFailed: false, resetCount: state.resetCount + 1 };
  }
}

/** Catalog key (namespace `auth`) of the one line to show above the widget, or null. */
export function captchaNoticeKey(state: CaptchaState): string | null {
  if (!state.visible) {
    return null;
  }
  if (state.loadFailed) {
    return LOAD_FAILED_KEY;
  }
  if (state.failed) {
    return FAILED_KEY;
  }
  return state.token ? null : REQUIRED_KEY;
}

/** The Dutch line to show above the widget, or null. */
export function captchaNotice(state: CaptchaState): string | null {
  const key = captchaNoticeKey(state);
  return key === null ? null : dutch(key);
}
