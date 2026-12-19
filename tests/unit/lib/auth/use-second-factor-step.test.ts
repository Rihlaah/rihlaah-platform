// @vitest-environment jsdom
import { useState } from 'react';

import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { dutchText } from '@/lib/i18n/dutch-text';
import { MFA_CODE_INVALID_MESSAGE } from '@/lib/services/auth/flows/sign-in-client';
import { useCaptchaChallenge } from '@/hooks/useCaptchaChallenge';

import { INITIAL_LOGIN_STATE, type LoginState } from '@/app/(auth)/login/loginTypes';
import { useSecondFactorStep } from '@/app/(auth)/login/useSecondFactorStep';

const signInMock = vi.hoisted(() => vi.fn());
vi.mock('@/lib/services/auth/flows/sign-in-client', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  signInThroughGateway: signInMock,
}));

vi.mock('@/lib/supabase/client', () => ({ supabase: { auth: {} } }));

const finishSignIn = vi.fn();

function harness(overrides: Partial<LoginState> = {}) {
  return renderHook(() => {
    const [state, setState] = useState<LoginState>({
      ...INITIAL_LOGIN_STATE,
      email: 'a@b.nl',
      password: 'geheim-wachtwoord',
      secondFactor: 'code',
      secondFactorCode: '123456',
      ...overrides,
    });
    const captcha = useCaptchaChallenge();
    return {
      state,
      captcha,
      handlers: useSecondFactorStep(state, setState, {
        finishSignIn,
        captcha,
        translate: dutchText('auth'),
      }),
    };
  });
}

const submit = () => ({ preventDefault: vi.fn() }) as unknown as React.FormEvent;

beforeEach(() => {
  signInMock.mockReset();
  finishSignIn.mockReset().mockResolvedValue(undefined);
});

describe('useSecondFactorStep submit', () => {
  it('resends the credentials with the app code and finishes the sign-in', async () => {
    signInMock.mockResolvedValue({ ok: true, data: { id: 'u1' } });
    const { result } = harness();
    await act(async () => result.current.handlers.handleSecondFactorSubmit(submit()));
    expect(signInMock).toHaveBeenCalledWith({
      email: 'a@b.nl',
      password: 'geheim-wachtwoord',
      mfaCode: '123456',
      captchaToken: null,
    });
    expect(finishSignIn).toHaveBeenCalledWith('u1');
    expect(result.current.state.password).toBe('');
  });

  it('shows the signing-in loader, not the password form, while the sign-in finishes', async () => {
    signInMock.mockResolvedValue({ ok: true, data: { id: 'u1' } });
    let finish: () => void = () => {};
    finishSignIn.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
    const { result } = harness();
    let submitted: Promise<void> = Promise.resolve();
    await act(async () => {
      submitted = result.current.handlers.handleSecondFactorSubmit(submit());
    });
    expect(result.current.state).toMatchObject({
      signingIn: true,
      secondFactor: null,
      password: '',
    });
    await act(async () => {
      finish();
      await submitted;
    });
    expect(result.current.state.signingIn).toBe(true);
  });

  it('drops the loader and shows the error when finishing the sign-in fails', async () => {
    signInMock.mockResolvedValue({ ok: true, data: { id: 'u1' } });
    finishSignIn.mockRejectedValue(new Error('boom'));
    const { result } = harness();
    await act(async () => result.current.handlers.handleSecondFactorSubmit(submit()));
    expect(result.current.state.signingIn).toBe(false);
    expect(result.current.state.error).not.toBe('');
  });

  it('sends a recovery code as recoveryCode', async () => {
    signInMock.mockResolvedValue({ ok: true, data: { id: 'u1' } });
    const { result } = harness({ secondFactor: 'recovery', secondFactorCode: 'ABCDE-FGH23' });
    await act(async () => result.current.handlers.handleSecondFactorSubmit(submit()));
    expect(signInMock).toHaveBeenCalledWith(
      expect.objectContaining({ recoveryCode: 'ABCDE-FGH23' }),
    );
    expect(signInMock.mock.calls[0][0]).not.toHaveProperty('mfaCode');
  });

  it('stops at a notice after a recovery code and does not sign in yet', async () => {
    signInMock.mockResolvedValue({ ok: true, data: { id: 'u1', recoveryCodeUsed: true } });
    const { result } = harness({ secondFactor: 'recovery', secondFactorCode: 'ABCDE-FGH23' });
    await act(async () => result.current.handlers.handleSecondFactorSubmit(submit()));
    expect(finishSignIn).not.toHaveBeenCalled();
    expect(result.current.state.recoveryNoticeUserId).toBe('u1');
    expect(result.current.state.password).toBe('');
    await act(async () => result.current.handlers.handleRecoveryNoticeContinue());
    expect(finishSignIn).toHaveBeenCalledWith('u1');
    expect(result.current.state.recoveryNoticeUserId).toBeNull();
  });

  it('keeps the step open with a neutral message for a wrong code', async () => {
    signInMock.mockResolvedValue({
      ok: false,
      errorCode: 'mfa_code_invalid',
      message: MFA_CODE_INVALID_MESSAGE,
    });
    const { result } = harness();
    await act(async () => result.current.handlers.handleSecondFactorSubmit(submit()));
    expect(result.current.state).toMatchObject({
      secondFactor: 'code',
      secondFactorCode: '',
      error: MFA_CODE_INVALID_MESSAGE,
      loading: false,
    });
    expect(finishSignIn).not.toHaveBeenCalled();
  });

  it('returns to the password form when the account is blocked', async () => {
    signInMock.mockResolvedValue({
      ok: false,
      errorCode: 'invalid_credentials',
      message: 'neutraal',
    });
    const { result } = harness();
    await act(async () => result.current.handlers.handleSecondFactorSubmit(submit()));
    expect(result.current.state).toMatchObject({
      secondFactor: null,
      password: '',
      error: 'neutraal',
    });
  });

  it('shows the generic message when the sign-in throws', async () => {
    signInMock.mockRejectedValue(new Error('boom'));
    const { result } = harness();
    await act(async () => result.current.handlers.handleSecondFactorSubmit(submit()));
    expect(result.current.state.error).toBe('Er is een fout opgetreden. Probeer het opnieuw.');
    expect(result.current.state.loading).toBe(false);
  });
});

describe('useSecondFactorStep editing', () => {
  it('cleans the typed app code, switches kind and cancels', () => {
    const { result } = harness({ secondFactorCode: '' });
    act(() => result.current.handlers.handleSecondFactorCodeChange('12 34-56 78'));
    expect(result.current.state.secondFactorCode).toBe('123456');
    act(() => result.current.handlers.handleSecondFactorSwitch());
    expect(result.current.state.secondFactor).toBe('recovery');
    act(() => result.current.handlers.handleSecondFactorCodeChange('abcde-fgh23'));
    expect(result.current.state.secondFactorCode).toBe('ABCDE-FGH23');
    act(() => result.current.handlers.handleSecondFactorCancel());
    expect(result.current.state).toMatchObject({ secondFactor: null, password: '' });
  });
});

describe('useSecondFactorStep and the captcha (card #690 + #691)', () => {
  const SITE_KEY = '1x00000000000000000000AA';
  const required = { ok: false, errorCode: 'captcha_required', message: 'x' };

  beforeEach(() => vi.stubEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY', SITE_KEY));
  afterEach(() => vi.unstubAllEnvs());

  it('captcha_required keeps the code step, shows the widget and keeps the code', async () => {
    signInMock.mockResolvedValue(required);
    const { result } = harness();
    await act(async () => result.current.handlers.handleSecondFactorSubmit(submit()));
    expect(result.current.captcha.state.visible).toBe(true);
    expect(result.current.state).toMatchObject({
      secondFactor: 'code',
      secondFactorCode: '123456',
      password: 'geheim-wachtwoord',
      error: '',
      loading: false,
    });
  });

  it('does not send while the challenge is unsolved, then resends code and token', async () => {
    signInMock.mockResolvedValue(required);
    const { result } = harness();
    await act(async () => result.current.handlers.handleSecondFactorSubmit(submit()));
    await act(async () => result.current.handlers.handleSecondFactorSubmit(submit()));
    expect(signInMock).toHaveBeenCalledTimes(1);

    act(() => result.current.captcha.onToken('tok-2'));
    signInMock.mockResolvedValue({ ok: true, data: { id: 'u1' } });
    await act(async () => result.current.handlers.handleSecondFactorSubmit(submit()));
    expect(signInMock.mock.calls[1][0]).toMatchObject({ mfaCode: '123456', captchaToken: 'tok-2' });
    expect(finishSignIn).toHaveBeenCalledWith('u1');
  });

  it('captcha_failed resets the widget and keeps the step', async () => {
    signInMock.mockResolvedValue(required);
    const { result } = harness();
    await act(async () => result.current.handlers.handleSecondFactorSubmit(submit()));
    act(() => result.current.captcha.onToken('tok-2'));
    signInMock.mockResolvedValue({ ok: false, errorCode: 'captcha_failed', message: 'x' });
    await act(async () => result.current.handlers.handleSecondFactorSubmit(submit()));
    expect(result.current.captcha.token).toBeNull();
    expect(result.current.captcha.state.failed).toBe(true);
    expect(result.current.state).toMatchObject({ secondFactor: 'code', error: '' });
  });

  it('a wrong code after a solved captcha spends the token and keeps the step', async () => {
    signInMock.mockResolvedValue(required);
    const { result } = harness();
    await act(async () => result.current.handlers.handleSecondFactorSubmit(submit()));
    act(() => result.current.captcha.onToken('tok-2'));
    signInMock.mockResolvedValue({
      ok: false,
      errorCode: 'mfa_code_invalid',
      message: MFA_CODE_INVALID_MESSAGE,
    });
    await act(async () => result.current.handlers.handleSecondFactorSubmit(submit()));
    expect(result.current.captcha.token).toBeNull();
    expect(result.current.state.error).toBe(MFA_CODE_INVALID_MESSAGE);
  });

  it('without a site key the captcha message shows in the step instead', async () => {
    vi.stubEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY', '');
    signInMock.mockResolvedValue({ ok: false, errorCode: 'captcha_required', message: 'Neutraal' });
    const { result } = harness();
    await act(async () => result.current.handlers.handleSecondFactorSubmit(submit()));
    expect(result.current.state).toMatchObject({ secondFactor: 'code', error: 'Neutraal' });
  });
});
