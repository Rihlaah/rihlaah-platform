import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ForgotPasswordPage from '@/app/(auth)/forgot-password/ForgotPasswordPage';

const api = vi.hoisted(() => ({ requestPasswordReset: vi.fn() }));
vi.mock('@/lib/services/auth/flows/password-reset-client', () => api);
vi.mock('next/font/google', () => ({
  Lexend_Deca: () => ({ className: 'lexend-deca-mock' }),
}));

async function fillAndSubmit(email: string) {
  await userEvent.type(screen.getByPlaceholderText('E-mailadres'), email);
  await userEvent.click(screen.getByRole('button', { name: /reset link verzenden/i }));
}

beforeEach(() => {
  api.requestPasswordReset.mockReset();
});

describe('forgot-password page', () => {
  it('shows the same neutral view for every answer and names the 30 minutes', async () => {
    api.requestPasswordReset.mockResolvedValue({ ok: true, data: undefined });
    render(<ForgotPasswordPage />);
    await fillAndSubmit('organizer@rihlaah.test');

    expect(await screen.findByText('Verzoek ontvangen')).toBeVisible();
    expect(api.requestPasswordReset).toHaveBeenCalledWith('organizer@rihlaah.test');
    expect(screen.getByText(/30 minuten geldig/)).toBeVisible();
  });

  it('shows the loading label while the request is in flight', async () => {
    let resolveCall: (value: unknown) => void = () => {};
    api.requestPasswordReset.mockReturnValue(
      new Promise((resolve) => {
        resolveCall = resolve;
      }),
    );
    render(<ForgotPasswordPage />);
    await fillAndSubmit('organizer@rihlaah.test');

    expect(await screen.findByRole('button', { name: 'Verzenden...' })).toBeDisabled();
    resolveCall({ ok: true, data: undefined });
    expect(await screen.findByText('Verzoek ontvangen')).toBeVisible();
  });

  it('shows the Dutch line for a 400 and never the backend text', async () => {
    api.requestPasswordReset.mockResolvedValue({
      ok: false,
      errorCode: 'invalid_request',
      message: 'Vul een geldig e-mailadres in.',
    });
    render(<ForgotPasswordPage />);
    await fillAndSubmit('a@b.nl');

    expect(await screen.findByText('Vul een geldig e-mailadres in.')).toBeVisible();
    expect(screen.queryByText('Verzoek ontvangen')).not.toBeInTheDocument();
  });

  it('shows one generic Dutch line for any other failure', async () => {
    api.requestPasswordReset.mockResolvedValue({
      ok: false,
      errorCode: 'internal_error',
      message: 'Er is iets misgegaan. Probeer het later opnieuw.',
    });
    render(<ForgotPasswordPage />);
    await fillAndSubmit('organizer@rihlaah.test');

    expect(
      await screen.findByText('Er is iets misgegaan. Probeer het later opnieuw.'),
    ).toBeVisible();
  });
});
