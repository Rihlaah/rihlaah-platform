// @vitest-environment jsdom
import { useState } from 'react';

import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { MFA_CODE_INVALID_MESSAGE } from '@/lib/services/auth/flows/sign-in-client';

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
    return { state, handlers: useSecondFactorStep(state, setState, finishSignIn) };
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
    });
    expect(finishSignIn).toHaveBeenCalledWith('u1');
    expect(result.current.state.password).toBe('');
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
