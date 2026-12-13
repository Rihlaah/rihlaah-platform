import { describe, expect, it } from 'vitest';

import { INITIAL_LOGIN_STATE } from '@/app/(auth)/login/loginTypes';
import {
  cleanRecoveryCode,
  cleanTotpCode,
  isCodeComplete,
  leaveSecondFactor,
  showRecoveryNotice,
  startSecondFactor,
  switchSecondFactorKind,
} from '@/app/(auth)/login/secondFactorState';

const withPassword = { ...INITIAL_LOGIN_STATE, email: 'a@b.nl', password: 'geheim', loading: true };

describe('second factor login state', () => {
  it('starts the code step, keeps the password and stops loading', () => {
    const next = startSecondFactor(withPassword);
    expect(next).toMatchObject({ secondFactor: 'code', password: 'geheim', loading: false });
  });

  it('switches between app code and recovery code and clears the typed code', () => {
    const typed = { ...startSecondFactor(withPassword), secondFactorCode: '123', error: 'x' };
    const recovery = switchSecondFactorKind(typed);
    expect(recovery).toMatchObject({ secondFactor: 'recovery', secondFactorCode: '', error: '' });
    expect(switchSecondFactorKind(recovery).secondFactor).toBe('code');
  });

  it('leaving the step forgets the password and the code', () => {
    const next = leaveSecondFactor({ ...startSecondFactor(withPassword), secondFactorCode: '1' });
    expect(next).toMatchObject({ secondFactor: null, secondFactorCode: '', password: '' });
  });

  it('shows the recovery notice for a user and forgets the password', () => {
    const next = showRecoveryNotice(startSecondFactor(withPassword), 'user-1');
    expect(next).toMatchObject({
      secondFactor: null,
      password: '',
      recoveryNoticeUserId: 'user-1',
    });
  });
});

describe('code cleaning', () => {
  it('keeps at most 6 digits of an app code', () => {
    expect(cleanTotpCode('12 34a56 78')).toBe('123456');
  });

  it('upper-cases a recovery code and drops spaces', () => {
    expect(cleanRecoveryCode(' abcde-fgh23 ')).toBe('ABCDE-FGH23');
  });

  it('knows when a code is complete', () => {
    expect(isCodeComplete('code', '123456')).toBe(true);
    expect(isCodeComplete('code', '12345')).toBe(false);
    expect(isCodeComplete('recovery', 'ABCDE-FGH23')).toBe(true);
    expect(isCodeComplete('recovery', 'ABCDE')).toBe(false);
  });
});
