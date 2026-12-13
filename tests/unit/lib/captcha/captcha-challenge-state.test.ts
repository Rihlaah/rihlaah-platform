import { describe, expect, it } from 'vitest';

import {
  CAPTCHA_FAILED_NOTICE,
  CAPTCHA_LOAD_FAILED_NOTICE,
  CAPTCHA_REQUIRED_NOTICE,
  captchaNotice,
  captchaReducer,
  type CaptchaState,
  INITIAL_CAPTCHA_STATE,
  isCaptchaAnswer,
} from '@/lib/captcha/captcha-challenge-state';

const required: CaptchaState = captchaReducer(INITIAL_CAPTCHA_STATE, { type: 'required' });

describe('captchaReducer', () => {
  it('starts hidden, without a token and without a notice', () => {
    expect(INITIAL_CAPTCHA_STATE.visible).toBe(false);
    expect(captchaNotice(INITIAL_CAPTCHA_STATE)).toBeNull();
  });

  it('shows the widget with the neutral notice on captcha_required', () => {
    expect(required.visible).toBe(true);
    expect(captchaNotice(required)).toBe(CAPTCHA_REQUIRED_NOTICE);
  });

  it('keeps a token the widget hands over and clears the notice', () => {
    const solved = captchaReducer(required, { type: 'token', token: 'abc' });
    expect(solved.token).toBe('abc');
    expect(captchaNotice(solved)).toBeNull();
  });

  it('drops an expired token', () => {
    const solved = captchaReducer(required, { type: 'token', token: 'abc' });
    expect(captchaReducer(solved, { type: 'expired' }).token).toBeNull();
  });

  it('on captcha_failed resets the widget, drops the token and says so neutrally', () => {
    const solved = captchaReducer(required, { type: 'token', token: 'abc' });
    const failed = captchaReducer(solved, { type: 'failed' });
    expect(failed.visible).toBe(true);
    expect(failed.token).toBeNull();
    expect(failed.resetCount).toBe(solved.resetCount + 1);
    expect(captchaNotice(failed)).toBe(CAPTCHA_FAILED_NOTICE);
  });

  it('spends the token after a request: the widget is reset for the next try', () => {
    const solved = captchaReducer(required, { type: 'token', token: 'abc' });
    const spent = captchaReducer(solved, { type: 'spent' });
    expect(spent.token).toBeNull();
    expect(spent.resetCount).toBe(solved.resetCount + 1);
  });

  it('shows a load error without looping, and a retry resets it once', () => {
    const broken = captchaReducer(required, { type: 'load_failed' });
    expect(captchaNotice(broken)).toBe(CAPTCHA_LOAD_FAILED_NOTICE);
    expect(broken.resetCount).toBe(required.resetCount);
    const retried = captchaReducer(broken, { type: 'retry' });
    expect(retried.loadFailed).toBe(false);
    expect(retried.resetCount).toBe(broken.resetCount + 1);
  });

  it('a token clears an earlier load error', () => {
    const broken = captchaReducer(required, { type: 'load_failed' });
    expect(captchaNotice(captchaReducer(broken, { type: 'token', token: 't' }))).toBeNull();
  });
});

describe('isCaptchaAnswer', () => {
  it('recognises only the two captcha codes', () => {
    expect(isCaptchaAnswer('captcha_required')).toBe(true);
    expect(isCaptchaAnswer('captcha_failed')).toBe(true);
    expect(isCaptchaAnswer('invalid_credentials')).toBe(false);
  });
});
