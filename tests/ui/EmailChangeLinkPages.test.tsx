import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import EmailChangeLinkPage from '@/components/auth/EmailChangeLinkPage';

import { intlWrapper } from '../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const api = vi.hoisted(() => ({
  validateEmailChangeToken: vi.fn(),
  confirmEmailChange: vi.fn(),
  cancelEmailChange: vi.fn(),
}));

vi.mock('@/lib/services/auth/flows/email-change-client', () => api);
vi.mock('next/font/google', () => ({
  Lexend_Deca: () => ({ className: 'lexend-deca-mock' }),
}));

const TOKEN = 'E'.repeat(43);

function open(mode: 'confirm' | 'cancel', url: string) {
  window.history.replaceState(null, '', url);
  render(<EmailChangeLinkPage mode={mode} />, { wrapper });
}

beforeEach(() => {
  vi.clearAllMocks();
  api.validateEmailChangeToken.mockResolvedValue({ ok: true, data: 'valid' });
});

describe('/e-mail-bevestigen', () => {
  it('validates with the right purpose, hides the token and posts nothing before the click', async () => {
    open('confirm', `/e-mail-bevestigen?token=${TOKEN}`);

    expect(await screen.findByRole('button', { name: 'E-mailadres bevestigen' })).toBeEnabled();
    expect(window.location.href).not.toContain(TOKEN);
    expect(api.validateEmailChangeToken).toHaveBeenCalledWith(TOKEN, 'email_change');
    expect(api.confirmEmailChange).not.toHaveBeenCalled();
    expect(api.cancelEmailChange).not.toHaveBeenCalled();
  });

  it('posts once on the button and tells the user to sign in again', async () => {
    api.confirmEmailChange.mockResolvedValue({ ok: true, data: undefined });
    open('confirm', `/e-mail-bevestigen?token=${TOKEN}`);

    await userEvent.click(await screen.findByRole('button', { name: 'E-mailadres bevestigen' }));

    expect(await screen.findByText(/Log opnieuw in met je nieuwe e-mailadres/)).toBeVisible();
    expect(api.confirmEmailChange).toHaveBeenCalledTimes(1);
    expect(api.confirmEmailChange).toHaveBeenCalledWith(TOKEN);
    expect(screen.getByRole('link', { name: 'Naar inloggen' })).toHaveAttribute('href', '/login');
  });

  it('shows the unusable view for a used link and for a 410 on the button', async () => {
    api.validateEmailChangeToken.mockResolvedValueOnce({ ok: true, data: 'used' });
    open('confirm', `/e-mail-bevestigen?token=${TOKEN}`);
    expect(await screen.findByText(/al gebruikt/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'E-mailadres bevestigen' })).toBeNull();
  });

  it('shows the unusable view when the button is refused with 410', async () => {
    api.confirmEmailChange.mockResolvedValue({
      ok: false,
      errorCode: 'token_not_usable',
      message: 'x',
    });
    open('confirm', `/e-mail-bevestigen?token=${TOKEN}`);
    await userEvent.click(await screen.findByRole('button', { name: 'E-mailadres bevestigen' }));

    expect(await screen.findByText(/Deze link is ongeldig/)).toBeVisible();
  });

  it('keeps the button and shows one Dutch line on a rate limit', async () => {
    api.confirmEmailChange.mockResolvedValue({
      ok: false,
      errorCode: 'rate_limited',
      message: 'Te veel pogingen. Probeer het over 15 minuten opnieuw.',
    });
    open('confirm', `/e-mail-bevestigen?token=${TOKEN}`);
    await userEvent.click(await screen.findByRole('button', { name: 'E-mailadres bevestigen' }));

    expect(await screen.findByText(/Te veel pogingen/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'E-mailadres bevestigen' })).toBeEnabled();
  });

  it('asks nothing without a token', async () => {
    open('confirm', '/e-mail-bevestigen');

    expect(await screen.findByText(/ongeldig/)).toBeVisible();
    expect(api.validateEmailChangeToken).not.toHaveBeenCalled();
  });
});

describe('/e-mail-herstellen', () => {
  it('validates the cancel purpose and posts only on the button', async () => {
    api.cancelEmailChange.mockResolvedValue({ ok: true, data: undefined });
    open('cancel', `/e-mail-herstellen?token=${TOKEN}`);

    const button = await screen.findByRole('button', { name: 'Wijziging ongedaan maken' });
    expect(api.validateEmailChangeToken).toHaveBeenCalledWith(TOKEN, 'email_change_cancel');
    expect(api.cancelEmailChange).not.toHaveBeenCalled();

    await userEvent.click(button);
    expect(await screen.findByText(/Log opnieuw in met je oude e-mailadres/)).toBeVisible();
    expect(api.cancelEmailChange).toHaveBeenCalledWith(TOKEN);
    expect(api.confirmEmailChange).not.toHaveBeenCalled();
  });

  it('explains an expired undo link', async () => {
    api.validateEmailChangeToken.mockResolvedValue({ ok: true, data: 'expired' });
    open('cancel', `/e-mail-herstellen?token=${TOKEN}`);

    expect(await screen.findByText(/7 dagen geldig/)).toBeVisible();
  });
});
