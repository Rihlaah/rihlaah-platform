import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import StaffPasswordResetModal from '@/components/modals/StaffPasswordResetModal';
import { useStaffPasswordReset } from '@/hooks/useStaffPasswordReset';

import { intlWrapper } from '../../stubs/intl-wrapper';

// Card #819: the refusal of the function itself, through the real client, in the dialog.

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: { access_token: 'token' } } }) },
  },
}));
vi.mock('@/components/auth/AccountToasts', () => ({
  showAccountSuccessToast: vi.fn(),
  showAccountErrorToast: vi.fn(),
}));

function ResetButton() {
  const reset = useStaffPasswordReset({ table: 'pilgrims', id: 'row-1' });
  return (
    <>
      <button type="button" onClick={reset.open}>
        Wachtwoord resetten
      </button>
      <StaffPasswordResetModal reset={reset} personLabel="Fatima Jansen" />
    </>
  );
}

describe('staff password reset, account pages', () => {
  it('says in the dialog that no e-mail was sent', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://localhost:54321');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({ success: false, error_code: 'account_pages_missing' }, { status: 409 }),
      ),
    );
    render(<ResetButton />, { wrapper: await intlWrapper('nl') });

    await userEvent.click(screen.getByRole('button', { name: 'Wachtwoord resetten' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Mail versturen' }));

    expect(
      await screen.findByText(
        "Er is geen e-mail verstuurd: geen accountpagina's ingesteld voor deze app.",
      ),
    ).toBeInTheDocument();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
});
