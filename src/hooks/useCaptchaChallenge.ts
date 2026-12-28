'use client';

import { useCallback, useMemo, useReducer } from 'react';

import {
  captchaNoticeKey,
  captchaReducer,
  type CaptchaState,
  INITIAL_CAPTCHA_STATE,
} from '@/lib/captcha/captcha-challenge-state';
import { turnstileSiteKey } from '@/lib/captcha/turnstile-site-key';

// Card #690: the Turnstile step of one web form. Own hook so a form only adds
// `captcha.token` to its request and passes the answer to `captcha.settle`.

interface RequestOutcome {
  ok: boolean;
  errorCode?: string;
}

export interface CaptchaChallenge {
  enabled: boolean;
  state: CaptchaState;
  /** Catalog key (namespace `auth`) of the line above the widget. */
  noticeKey: string | null;
  /** The form may send: no challenge is up, it is off, or it is solved. */
  canSubmit: boolean;
  /** Token to put in the request (null: send none). */
  token: string | null;
  onToken: (token: string) => void;
  onExpired: () => void;
  onLoadFailed: () => void;
  retry: () => void;
  /**
   * Call after every request. Returns true when the answer was a captcha
   * answer: show `notice`, not the result's own message.
   */
  settle: (outcome: RequestOutcome, sentToken: string | null) => boolean;
}

export function useCaptchaChallenge(): CaptchaChallenge {
  const [state, dispatch] = useReducer(captchaReducer, INITIAL_CAPTCHA_STATE);
  const enabled = turnstileSiteKey() !== null;

  const settle = useCallback((outcome: RequestOutcome, sentToken: string | null) => {
    if (outcome.errorCode === 'captcha_required') {
      dispatch({ type: 'required' });
      return true;
    }
    if (outcome.errorCode === 'captcha_failed') {
      dispatch({ type: 'failed' });
      return true;
    }
    if (sentToken) {
      dispatch({ type: 'spent' });
    }
    return false;
  }, []);

  // Stable on purpose: the widget effect must not run again on every change.
  const onToken = useCallback((token: string) => dispatch({ type: 'token', token }), []);
  const onExpired = useCallback(() => dispatch({ type: 'expired' }), []);
  const onLoadFailed = useCallback(() => dispatch({ type: 'load_failed' }), []);
  const retry = useCallback(() => dispatch({ type: 'retry' }), []);

  return useMemo(
    () => ({
      enabled,
      state,
      noticeKey: captchaNoticeKey(state),
      canSubmit: !state.visible || !enabled || state.token !== null,
      token: state.token,
      onToken,
      onExpired,
      onLoadFailed,
      retry,
      settle,
    }),
    [enabled, state, onToken, onExpired, onLoadFailed, retry, settle],
  );
}
