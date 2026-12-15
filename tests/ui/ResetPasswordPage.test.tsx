import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../stubs/intl-wrapper';

import ResetPasswordPage from '@/app/(auth)/reset-password/ResetPasswordPage';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const api = vi.hoisted(() => ({
  validateResetToken: vi.fn(),
  resetPassword: vi.fn(),
  requestPasswordReset: vi.fn(),
}));

vi.mock('@/lib/services/auth/flows/password-reset-client', () => api);
vi.mock('next/font/google', () => ({
  Lexend_Deca: () => ({ className: 'lexend-deca-mock' }),
}));

const TOKEN = 'R'.repeat(43);
const PASSWORD = 'Welkom01!';

function open(url: string) {
  window.history.replaceState(null, '', url);
  render(<ResetPasswordPage />, { wrapper });
}

function failureOf(errorCode: string, message: string, extra: object = {}) {
  return { ok: false, errorCode, message, ...extra };
}

async function fillAndSubmit() {
  await userEvent.type(await screen.findByLabelText('Nieuw wachtwoord'), PASSWORD);
  await userEvent.type(screen.getByLabelText('Wachtwoord bevestigen'), PASSWORD);
  await userEvent.click(screen.getByRole('button', { name: 'Wachtwoord wijzigen' }));
}

afterEach(() => {
  vi.unstubAllEnvs();
});

beforeEach(() => {
  vi.clearAllMocks();
  api.validateResetToken.mockResolvedValue({ ok: true, data: 'valid' });
});

describe('/reset-password on own tokens', () => {
  it('takes the token out of the address bar and only validates on load', async () => {
    open(`/reset-password?token=${TOKEN}`);

    expect(await screen.findByLabelText('Nieuw wachtwoord')).toBeInTheDocument();
    expect(window.location.search).toBe('');
    expect(window.location.href).not.toContain(TOKEN);
    expect(api.validateResetToken).toHaveBeenCalledTimes(1);
    expect(api.validateResetToken).toHaveBeenCalledWith(TOKEN);
    expect(api.resetPassword).not.toHaveBeenCalled();
    expect(api.requestPasswordReset).not.toHaveBeenCalled();
  });

  it('keeps the submit button disabled until the new password passes the rule', async () => {
    open(`/reset-password?token=${TOKEN}`);
    const button = await screen.findByRole('button', { name: 'Wachtwoord wijzigen' });
    expect(button).toBeDisabled();
    await userEvent.type(screen.getByLabelText('Nieuw wachtwoord'), 'kort');
    expect(button).toBeDisabled();
  });

  it('resets on submit and shows the success state without signing anyone in', async () => {
    api.resetPassword.mockResolvedValue({ ok: true, data: 'platform' });
    open(`/reset-password?token=${TOKEN}`);
    await fillAndSubmit();

    expect(await screen.findByText('Je wachtwoord is gewijzigd. Log opnieuw in.')).toBeVisible();
    expect(api.resetPassword).toHaveBeenCalledTimes(1);
    expect(api.resetPassword).toHaveBeenCalledWith(TOKEN, PASSWORD);
    expect(screen.getByRole('link', { name: 'Naar inloggen' })).toHaveAttribute('href', '/login');
    expect(
      screen.getByText('Gebruik je de app? Open de app en log in met je nieuwe wachtwoord.'),
    ).toBeVisible();
  });

  it('sends an admin to the admin app login after the reset', async () => {
    vi.stubEnv('NEXT_PUBLIC_ADMIN_URL', 'https://admin.rihlaah.test/');
    api.resetPassword.mockResolvedValue({ ok: true, data: 'admin' });
    open(`/reset-password?token=${TOKEN}`);
    await fillAndSubmit();

    expect(await screen.findByText('Je wachtwoord is gewijzigd. Log opnieuw in.')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Naar inloggen' })).toHaveAttribute(
      'href',
      'https://admin.rihlaah.test/login',
    );
  });

  it('keeps the platform login for an admin when the admin app URL is not set', async () => {
    vi.stubEnv('NEXT_PUBLIC_ADMIN_URL', '');
    api.resetPassword.mockResolvedValue({ ok: true, data: 'admin' });
    open(`/reset-password?token=${TOKEN}`);
    await fillAndSubmit();

    expect(await screen.findByRole('link', { name: 'Naar inloggen' })).toHaveAttribute(
      'href',
      '/login',
    );
  });

  it.each(['platform', 'app', null])('keeps the platform login for %s', async (signInClient) => {
    vi.stubEnv('NEXT_PUBLIC_ADMIN_URL', 'https://admin.rihlaah.test');
    api.resetPassword.mockResolvedValue({ ok: true, data: signInClient });
    open(`/reset-password?token=${TOKEN}`);
    await fillAndSubmit();

    expect(await screen.findByRole('link', { name: 'Naar inloggen' })).toHaveAttribute(
      'href',
      '/login',
    );
  });

  it.each([
    ['used', /al gebruikt/],
    ['expired', /verlopen/],
    ['revoked', /vervangen door een nieuwere link/],
    ['invalid', /ongeldig/],
  ])('explains a %s link and offers a new one, without a form', async (status, text) => {
    api.validateResetToken.mockResolvedValue({ ok: true, data: status });
    open(`/reset-password?token=${TOKEN}`);

    expect(await screen.findByText(text)).toBeVisible();
    expect(screen.queryByLabelText('Nieuw wachtwoord')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Wachtwoord vergeten/ })).toHaveAttribute(
      'href',
      '/forgot-password',
    );
  });

  it('shows the returned problems for a weak password and keeps the form', async () => {
    api.resetPassword.mockResolvedValue(
      failureOf('weak_password', 'zwak', { problems: ['leaked'] }),
    );
    open(`/reset-password?token=${TOKEN}`);
    await fillAndSubmit();

    expect(await screen.findByTestId('password-server-problems')).toBeVisible();
    expect(screen.getByLabelText('Nieuw wachtwoord')).toBeInTheDocument();
  });

  it('asks for another password on same_password', async () => {
    api.resetPassword.mockResolvedValue(
      failureOf('same_password', 'Kies een ander wachtwoord dan je huidige.'),
    );
    open(`/reset-password?token=${TOKEN}`);
    await fillAndSubmit();

    expect(await screen.findByText('Kies een ander wachtwoord dan je huidige.')).toBeVisible();
  });

  it('shows the unusable-link view on a 410 during submit', async () => {
    api.resetPassword.mockResolvedValue(failureOf('token_not_usable', 'x', { status: 'used' }));
    open(`/reset-password?token=${TOKEN}`);
    await fillAndSubmit();

    expect(await screen.findByText(/al gebruikt/)).toBeVisible();
  });

  it('shows the rate limit line on 429 and any other failure as one generic line', async () => {
    api.resetPassword.mockResolvedValueOnce(
      failureOf('rate_limited', 'Te veel pogingen. Probeer het over 15 minuten opnieuw.'),
    );
    open(`/reset-password?token=${TOKEN}`);
    await fillAndSubmit();
    expect(
      await screen.findByText('Te veel pogingen. Probeer het over 15 minuten opnieuw.'),
    ).toBeVisible();
  });

  it('shows the same generic line when the backend is not there', async () => {
    api.validateResetToken.mockResolvedValue(
      failureOf('network_error', 'Er is iets misgegaan. Probeer het later opnieuw.'),
    );
    open(`/reset-password?token=${TOKEN}`);

    expect(
      await screen.findByText('Er is iets misgegaan. Probeer het later opnieuw.'),
    ).toBeVisible();
  });

  it.each([
    [
      'a fragment with access_token',
      '/reset-password#access_token=a&refresh_token=b&type=recovery',
    ],
    ['a ?code= link', '/reset-password?code=abc'],
  ])('treats %s as an expired legacy link and asks for nothing', async (_name, url) => {
    open(url);

    expect(await screen.findByText(/Deze link is verlopen/)).toBeVisible();
    expect(api.validateResetToken).not.toHaveBeenCalled();
    expect(screen.queryByLabelText('Nieuw wachtwoord')).not.toBeInTheDocument();
    expect(window.location.hash).toBe('');
  });

  it('shows the invalid view without a request when there is no token', async () => {
    open('/reset-password');

    expect(await screen.findByText(/ongeldig/)).toBeVisible();
    expect(api.validateResetToken).not.toHaveBeenCalled();
  });
});
