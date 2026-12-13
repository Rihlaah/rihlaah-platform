// Card #690: the state of the Turnstile step on a web form. Pure, so it can be
// tested without a browser. The notices are neutral on purpose: they never say
// whether an account exists, only that the form needs the check.

export const CAPTCHA_REQUIRED_NOTICE =
  'Bevestig hieronder dat je een mens bent en probeer het opnieuw.';
export const CAPTCHA_FAILED_NOTICE = 'De controle is niet gelukt. Probeer het opnieuw.';
export const CAPTCHA_LOAD_FAILED_NOTICE = 'Controle kon niet laden, probeer het opnieuw';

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

/** The one line to show above the widget, or null. */
export function captchaNotice(state: CaptchaState): string | null {
  if (!state.visible) {
    return null;
  }
  if (state.loadFailed) {
    return CAPTCHA_LOAD_FAILED_NOTICE;
  }
  if (state.failed) {
    return CAPTCHA_FAILED_NOTICE;
  }
  return state.token ? null : CAPTCHA_REQUIRED_NOTICE;
}
