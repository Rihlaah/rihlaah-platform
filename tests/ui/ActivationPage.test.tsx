import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ActivationPage from '@/app/(auth)/activeren/ActivationPage';

const api = vi.hoisted(() => ({
  validateActivationToken: vi.fn(),
  activateAccount: vi.fn(),
  resendActivationByToken: vi.fn(),
  resendActivationByOrganizer: vi.fn(),
}));

vi.mock('@/lib/activation/activation-api', () => api);
vi.mock('next/font/google', () => ({
  Lexend_Deca: () => ({ className: 'lexend-deca-mock' }),
}));

const TOKEN = 'T'.repeat(43);
const PASSWORD = 'Paarse olifanten dansen op het dak';

function openWithToken(token: string | null) {
  window.history.replaceState(null, '', token ? `/activeren?token=${token}` : '/activeren');
  render(<ActivationPage />);
}

function validToken() {
  api.validateActivationToken.mockResolvedValue({
    ok: true,
    data: { status: 'valid', displayName: 'Fatima' },
  });
}

async function fillPassword(password: string, confirmation = password) {
  await userEvent.type(await screen.findByLabelText('Nieuw wachtwoord'), password);
  await userEvent.type(screen.getByLabelText('Wachtwoord bevestigen'), confirmation);
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('/activeren page', () => {
  it('shows the name and the checklist for a valid token, without consuming it', async () => {
    validToken();
    openWithToken(TOKEN);

    expect(await screen.findByText('Welkom, Fatima')).toBeInTheDocument();
    expect(screen.getByText('Minimaal 12 tekens')).toBeInTheDocument();
    expect(api.validateActivationToken).toHaveBeenCalledWith(TOKEN);
    expect(api.activateAccount).not.toHaveBeenCalled();
  });

  it('activates on submit and shows the success state with a login link', async () => {
    validToken();
    api.activateAccount.mockResolvedValue({ ok: true, data: { email: 'fatima@example.com' } });
    openWithToken(TOKEN);

    await fillPassword(PASSWORD);
    await userEvent.click(screen.getByRole('button', { name: 'Account activeren' }));

    expect(await screen.findByText('Account geactiveerd')).toBeInTheDocument();
    expect(api.activateAccount).toHaveBeenCalledTimes(1);
    expect(api.activateAccount).toHaveBeenCalledWith(TOKEN, PASSWORD);
    expect(screen.getByRole('link', { name: 'Inloggen op het web' })).toHaveAttribute(
      'href',
      '/login',
    );
    expect(screen.getByText(/Open de app en log daar in/)).toBeInTheDocument();
  });

  it('keeps the submit button disabled until the rule passes and the fields match', async () => {
    validToken();
    openWithToken(TOKEN);
    const button = await screen.findByRole('button', { name: 'Account activeren' });

    await fillPassword('kort');
    expect(button).toBeDisabled();
    await userEvent.clear(screen.getByLabelText('Nieuw wachtwoord'));
    await userEvent.clear(screen.getByLabelText('Wachtwoord bevestigen'));
    await fillPassword(PASSWORD, 'iets anders');
    expect(button).toBeDisabled();
    await userEvent.clear(screen.getByLabelText('Wachtwoord bevestigen'));
    await userEvent.type(screen.getByLabelText('Wachtwoord bevestigen'), PASSWORD);
    await waitFor(() => expect(button).toBeEnabled());
    expect(api.activateAccount).not.toHaveBeenCalled();
  });

  it('sends one request on a double click', async () => {
    validToken();
    let finish: (value: unknown) => void = () => undefined;
    api.activateAccount.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    openWithToken(TOKEN);

    await fillPassword(PASSWORD);
    const button = screen.getByRole('button', { name: 'Account activeren' });
    await userEvent.dblClick(button);
    finish({ ok: true, data: { email: null } });

    expect(await screen.findByText('Account geactiveerd')).toBeInTheDocument();
    expect(api.activateAccount).toHaveBeenCalledTimes(1);
  });

  it('shows "al geactiveerd" when the token was used in the meantime', async () => {
    validToken();
    api.activateAccount.mockResolvedValue({
      ok: false,
      errorCode: 'token_not_usable',
      tokenStatus: 'used',
    });
    openWithToken(TOKEN);

    await fillPassword(PASSWORD);
    await userEvent.click(screen.getByRole('button', { name: 'Account activeren' }));

    expect(await screen.findByText('Account is al geactiveerd')).toBeInTheDocument();
  });

  it('lists the problems the server names on weak_password and keeps the form', async () => {
    validToken();
    api.activateAccount.mockResolvedValue({
      ok: false,
      errorCode: 'weak_password',
      problems: ['leaked'],
    });
    openWithToken(TOKEN);

    await fillPassword(PASSWORD);
    await userEvent.click(screen.getByRole('button', { name: 'Account activeren' }));

    expect(await screen.findByTestId('password-server-problems')).toHaveTextContent(
      'bekend datalek',
    );
    expect(screen.getByLabelText('Nieuw wachtwoord')).toBeInTheDocument();
  });

  it('shows a Dutch fallback line when weak_password names no problem', async () => {
    validToken();
    api.activateAccount.mockResolvedValue({ ok: false, errorCode: 'weak_password', problems: [] });
    openWithToken(TOKEN);

    await fillPassword(PASSWORD);
    await userEvent.click(screen.getByRole('button', { name: 'Account activeren' }));

    expect(await screen.findByTestId('password-server-problems')).toHaveTextContent(
      'niet sterk genoeg',
    );
  });

  it('offers a new link for an expired token and confirms it was sent', async () => {
    api.validateActivationToken.mockResolvedValue({
      ok: true,
      data: { status: 'expired', displayName: null },
    });
    api.resendActivationByToken.mockResolvedValue({ ok: true, data: { expiresAt: null } });
    openWithToken(TOKEN);

    await userEvent.click(
      await screen.findByRole('button', { name: 'Stuur nieuwe activatielink' }),
    );

    expect(await screen.findByText('Nieuwe activatielink verstuurd')).toBeInTheDocument();
    expect(api.resendActivationByToken).toHaveBeenCalledWith(TOKEN);
  });

  it('explains a revoked token and offers a new link', async () => {
    api.validateActivationToken.mockResolvedValue({
      ok: true,
      data: { status: 'revoked', displayName: null },
    });
    openWithToken(TOKEN);

    expect(await screen.findByText(/nieuwere activatielink verstuurd/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Stuur nieuwe activatielink' })).toBeInTheDocument();
  });

  it('shows the used state with a login link', async () => {
    api.validateActivationToken.mockResolvedValue({
      ok: true,
      data: { status: 'used', displayName: null },
    });
    openWithToken(TOKEN);

    expect(await screen.findByText('Account is al geactiveerd')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Inloggen op het web' })).toBeInTheDocument();
  });

  it('shows an invalid link without calling the backend when the token is missing', async () => {
    openWithToken(null);

    expect(await screen.findByText('Ongeldige activatielink')).toBeInTheDocument();
    await waitFor(() => expect(api.validateActivationToken).not.toHaveBeenCalled());
  });

  it('shows an invalid link for an unknown token', async () => {
    api.validateActivationToken.mockResolvedValue({
      ok: true,
      data: { status: 'invalid', displayName: null },
    });
    openWithToken(TOKEN);

    expect(await screen.findByText('Ongeldige activatielink')).toBeInTheDocument();
  });
});
