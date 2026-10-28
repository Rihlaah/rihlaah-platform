import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ResetPasswordPage from '@/app/(auth)/reset-password/ResetPasswordPage';

vi.mock('next/font/google', () => ({
  Lexend_Deca: () => ({ className: 'lexend-deca-mock' }),
}));

const getSessionMock = vi.fn();
const onAuthStateChangeMock = vi.fn();
const updateUserMock = vi.fn();
const usersFromEqMock = vi.fn();

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    auth: {
      getSession: (...args: unknown[]) => getSessionMock(...args),
      onAuthStateChange: (...args: unknown[]) => onAuthStateChangeMock(...args),
      updateUser: (...args: unknown[]) => updateUserMock(...args),
    },
    from: (table: string) => {
      if (table !== 'users') {
        throw new Error(`Unexpected table: ${table}`);
      }
      return { select: () => ({ eq: (...args: unknown[]) => usersFromEqMock(...args) }) };
    },
  },
}));

// An existing session (no ?code=/#access_token= in the test URL) is the
// simplest way to reach isValidSession=true — decideRecoverySessionStrategy
// falls back to reusing the current session when the URL carries no
// recovery params (src/lib/auth/reset-password.ts).
async function renderWithValidSession() {
  getSessionMock.mockResolvedValue({ data: { session: { user: { id: 'auth-1' } } } });
  onAuthStateChangeMock.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });

  render(<ResetPasswordPage />);
  await screen.findByPlaceholderText('Nieuw wachtwoord (minimaal 6 karakters)');
}

async function submitPasswords(password: string, confirmPassword: string) {
  await userEvent.type(
    screen.getByPlaceholderText('Nieuw wachtwoord (minimaal 6 karakters)'),
    password,
  );
  await userEvent.type(screen.getByPlaceholderText('Wachtwoord bevestigen'), confirmPassword);
  await userEvent.click(screen.getByRole('button', { name: /wachtwoord wijzigen/i }));
}

beforeEach(() => {
  getSessionMock.mockReset();
  onAuthStateChangeMock.mockReset();
  updateUserMock.mockReset();
  usersFromEqMock.mockReset().mockResolvedValue({ data: [] });
});

describe('TC-AUTH-008: password reset validation guards', () => {
  it('rejects mismatched passwords without calling updateUser', async () => {
    await renderWithValidSession();

    await submitPasswords('geheim123', 'anders456');

    expect(await screen.findByText('Wachtwoorden komen niet overeen')).toBeInTheDocument();
    expect(updateUserMock).not.toHaveBeenCalled();
  });

  it('rejects a password shorter than 6 characters without calling updateUser', async () => {
    await renderWithValidSession();

    await submitPasswords('123', '123');

    expect(
      await screen.findByText('Wachtwoord moet minimaal 6 karakters bevatten'),
    ).toBeInTheDocument();
    expect(updateUserMock).not.toHaveBeenCalled();
  });
});

describe('TC-AUTH-008: successful password change', () => {
  it('calls updateUser and shows the dashboard success copy for an organizer', async () => {
    await renderWithValidSession();
    updateUserMock.mockResolvedValue({ data: { user: { id: 'auth-1' } }, error: null });
    usersFromEqMock.mockResolvedValue({ data: [{ role: ['organizer'] }] });

    await submitPasswords('nieuwWachtwoord1', 'nieuwWachtwoord1');

    expect(await screen.findByText('Wachtwoord succesvol gewijzigd!')).toBeInTheDocument();
    expect(updateUserMock).toHaveBeenCalledWith({ password: 'nieuwWachtwoord1' });
    await waitFor(() =>
      expect(screen.getByText('Je wordt doorgestuurd naar je dashboard...')).toBeInTheDocument(),
    );
  });

  it('shows the Supabase error message when updateUser fails', async () => {
    await renderWithValidSession();
    updateUserMock.mockResolvedValue({
      data: { user: null },
      error: { message: 'Password should be different from the old password.' },
    });

    await submitPasswords('nieuwWachtwoord1', 'nieuwWachtwoord1');

    expect(
      await screen.findByText('Password should be different from the old password.'),
    ).toBeInTheDocument();
  });
});
