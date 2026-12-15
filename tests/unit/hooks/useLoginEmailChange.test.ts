// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { useLoginEmailChange } from '@/hooks/useLoginEmailChange';

import { intlWrapper } from '../../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const changeAccountEmailMock = vi.fn();
vi.mock('@/lib/services/auth/account-email-change', () => ({
  changeAccountEmail: (...args: unknown[]) => changeAccountEmailMock(...args),
}));

const TARGET = { table: 'users' as const, id: 'users-1', newEmail: 'nieuw@example.com' };

beforeEach(() => {
  changeAccountEmailMock.mockReset();
});

function openDialog(onChanged = vi.fn().mockResolvedValue(undefined)) {
  const hook = renderHook(() => useLoginEmailChange(), { wrapper });
  act(() => hook.result.current.request(TARGET, onChanged));
  return { hook, onChanged };
}

describe('useLoginEmailChange', () => {
  it('opens the change-email dialog on request', () => {
    const { hook } = openDialog();

    expect(hook.result.current.dialogProps).toMatchObject({
      action: 'change-email',
      isOpen: true,
      errorMessage: null,
    });
  });

  it('keeps the dialog open with the Dutch message and saves nothing on a refusal', async () => {
    changeAccountEmailMock.mockResolvedValue({
      ok: false,
      errorCode: 'reauth_failed',
      message: 'Het wachtwoord is onjuist. Probeer het opnieuw.',
    });
    const { hook, onChanged } = openDialog();

    await act(async () => hook.result.current.dialogProps.onSubmit('fout'));

    expect(changeAccountEmailMock).toHaveBeenCalledWith({ ...TARGET, password: 'fout' });
    expect(onChanged).not.toHaveBeenCalled();
    expect(hook.result.current.dialogProps).toMatchObject({
      isOpen: true,
      isVerifying: false,
      errorMessage: 'Het wachtwoord is onjuist. Probeer het opnieuw.',
    });
  });

  it('saves the rest of the form and closes after the backend accepted the change', async () => {
    changeAccountEmailMock.mockResolvedValue({ ok: true, changed: true });
    const { hook, onChanged } = openDialog();

    await act(async () => hook.result.current.dialogProps.onSubmit('goed'));

    expect(onChanged).toHaveBeenCalledTimes(1);
    expect(hook.result.current.dialogProps.isOpen).toBe(false);
  });

  it('closes without calling the backend when cancelled', () => {
    const { hook } = openDialog();

    act(() => hook.result.current.dialogProps.onClose());

    expect(hook.result.current.dialogProps.isOpen).toBe(false);
    expect(changeAccountEmailMock).not.toHaveBeenCalled();
  });
});
