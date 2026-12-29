import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../stubs/intl-wrapper';

import ForgotPasswordPage from '@/app/(auth)/forgot-password/ForgotPasswordPage';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const api = vi.hoisted(() => ({ requestPasswordReset: vi.fn() }));
vi.mock('@/lib/services/auth/flows/password-reset-client', () => api);
const widget = vi.hoisted(() => ({ onToken: null as null | ((token: string) => void) }));
vi.mock('@/lib/captcha/turnstile-script', () => ({
  loadTurnstile: () =>
    Promise.resolve({
      render: (_container: HTMLElement, options: { callback: (token: string) => void }) => {
        widget.onToken = options.callback;
        return 'w1';
      },
      reset: vi.fn(),
      remove: vi.fn(),
    }),
}));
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
    render(<ForgotPasswordPage />, { wrapper });
    await fillAndSubmit('organizer@rihlaah.test');

    expect(await screen.findByText('Verzoek ontvangen')).toBeVisible();
    expect(api.requestPasswordReset).toHaveBeenCalledWith('organizer@rihlaah.test', null);
    expect(screen.getByText(/30 minuten geldig/)).toBeVisible();
  });

  it('shows the loading label while the request is in flight', async () => {
    let resolveCall: (value: unknown) => void = () => {};
    api.requestPasswordReset.mockReturnValue(
      new Promise((resolve) => {
        resolveCall = resolve;
      }),
    );
    render(<ForgotPasswordPage />, { wrapper });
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
    render(<ForgotPasswordPage />, { wrapper });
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
    render(<ForgotPasswordPage />, { wrapper });
    await fillAndSubmit('organizer@rihlaah.test');

    expect(
      await screen.findByText('Er is iets misgegaan. Probeer het later opnieuw.'),
    ).toBeVisible();
  });

  describe('captcha (card #690)', () => {
    beforeEach(() => vi.stubEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY', '1x00000000000000000000AA'));
    afterEach(() => vi.unstubAllEnvs());

    it('shows the widget on captcha_required and resends with the token', async () => {
      api.requestPasswordReset.mockResolvedValueOnce({
        ok: false,
        errorCode: 'captcha_required',
        message: 'x',
      });
      render(<ForgotPasswordPage />, { wrapper });
      await fillAndSubmit('a@b.nl');

      expect(await screen.findByTestId('turnstile-widget')).toBeInTheDocument();
      expect(screen.getByRole('alert')).toHaveTextContent('Bevestig hieronder');
      expect(screen.getByRole('button', { name: /reset link verzenden/i })).toBeDisabled();

      await waitFor(() => expect(widget.onToken).not.toBeNull());
      act(() => widget.onToken?.('tok-1'));
      api.requestPasswordReset.mockResolvedValueOnce({ ok: true, data: undefined });
      await userEvent.click(screen.getByRole('button', { name: /reset link verzenden/i }));

      expect(api.requestPasswordReset).toHaveBeenLastCalledWith('a@b.nl', 'tok-1');
      expect(await screen.findByText('Verzoek ontvangen')).toBeVisible();
    });
  });
});
