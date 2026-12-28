import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import StaffPasswordResetModal from '@/components/modals/StaffPasswordResetModal';
import { STAFF_RESET_SENT_MESSAGE, useStaffPasswordReset } from '@/hooks/useStaffPasswordReset';

import { intlWrapper } from '../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const api = vi.hoisted(() => ({ sendPasswordReset: vi.fn() }));
const showSuccess = vi.hoisted(() => vi.fn());

vi.mock('@/lib/services/auth/flows/staff-password-reset-client', () => api);
vi.mock('@/components/auth/AccountToasts', () => ({
  showAccountSuccessToast: showSuccess,
  showAccountErrorToast: vi.fn(),
}));

function ResetButton({ table }: { table: 'guides' | 'pilgrims' }) {
  const reset = useStaffPasswordReset({ table, id: 'row-1' });
  return (
    <>
      <button type="button" onClick={reset.open}>
        Wachtwoord resetten
      </button>
      <StaffPasswordResetModal reset={reset} personLabel="Fatima Jansen" />
    </>
  );
}

async function openAndConfirm() {
  await userEvent.click(screen.getByRole('button', { name: 'Wachtwoord resetten' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Mail versturen' }));
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('staff password reset button', () => {
  it('asks first (no browser dialog) and sends nothing before the confirmation', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm');
    render(<ResetButton table="guides" />, { wrapper });
    await userEvent.click(screen.getByRole('button', { name: 'Wachtwoord resetten' }));

    expect(await screen.findByText(/Fatima Jansen/)).toBeVisible();
    expect(api.sendPasswordReset).not.toHaveBeenCalled();
    expect(confirmSpy).not.toHaveBeenCalled();
  });

  it.each(['guides', 'pilgrims'] as const)(
    'calls send-password-reset with the %s target and toasts a text without an address',
    async (table) => {
      api.sendPasswordReset.mockResolvedValue({ ok: true, data: undefined });
      render(<ResetButton table={table} />, { wrapper });
      await openAndConfirm();

      await vi.waitFor(() => expect(showSuccess).toHaveBeenCalledWith(STAFF_RESET_SENT_MESSAGE));
      expect(api.sendPasswordReset).toHaveBeenCalledWith({ table, id: 'row-1' });
      expect(STAFF_RESET_SENT_MESSAGE).not.toContain('@');
    },
  );

  it('shows "no login" in the dialog and keeps it open', async () => {
    api.sendPasswordReset.mockResolvedValue({
      ok: false,
      errorCode: 'no_login',
      message: 'Deze persoon heeft nog geen inlogaccount.',
    });
    render(<ResetButton table="pilgrims" />, { wrapper });
    await openAndConfirm();

    expect(await screen.findByText('Deze persoon heeft nog geen inlogaccount.')).toBeVisible();
    expect(showSuccess).not.toHaveBeenCalled();
  });

  it('closes on cancel without sending', async () => {
    render(<ResetButton table="guides" />, { wrapper });
    await userEvent.click(screen.getByRole('button', { name: 'Wachtwoord resetten' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Annuleren' }));

    expect(screen.queryByRole('button', { name: 'Mail versturen' })).toBeNull();
    expect(api.sendPasswordReset).not.toHaveBeenCalled();
  });
});
