import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ForgotPasswordPage from '@/app/(auth)/forgot-password/ForgotPasswordPage';

const invokeMock = vi.fn();
vi.mock('@/lib/supabase/client', () => ({
  supabase: { functions: { invoke: (...args: unknown[]) => invokeMock(...args) } },
}));

// ForgotPasswordPage renders the Logo, which loads a Google font via
// next/font/google — that loader has no jsdom equivalent, so it's stubbed.
vi.mock('next/font/google', () => ({
  Lexend_Deca: () => ({ className: 'lexend-deca-mock' }),
}));

async function fillAndSubmit(email: string) {
  await userEvent.type(screen.getByPlaceholderText('E-mailadres'), email);
  await userEvent.click(screen.getByRole('button', { name: /reset link verzenden/i }));
}

beforeEach(() => {
  invokeMock.mockReset();
});

describe('TC-AUTH-006: forgot-password edge function call', () => {
  it('invokes forgot-password with the email and platform=web, then shows success', async () => {
    invokeMock.mockResolvedValue({ data: {}, error: null });

    render(<ForgotPasswordPage />);
    await fillAndSubmit('organizer@rihlaah.test');

    await waitFor(() => expect(screen.getByText('Verzoek ontvangen')).toBeInTheDocument());
    expect(invokeMock).toHaveBeenCalledWith('forgot-password', {
      body: { email: 'organizer@rihlaah.test', platform: 'web' },
      region: 'eu-central-1',
    });
    expect(screen.getByText('organizer@rihlaah.test', { exact: false })).toBeInTheDocument();
  });

  it('shows the loading label while the request is in flight', async () => {
    let resolveInvoke: (value: { data: unknown; error: null }) => void = () => {};
    invokeMock.mockReturnValue(
      new Promise((resolve) => {
        resolveInvoke = resolve;
      }),
    );

    render(<ForgotPasswordPage />);
    await fillAndSubmit('organizer@rihlaah.test');

    expect(await screen.findByRole('button', { name: 'Verzenden...' })).toBeDisabled();

    resolveInvoke({ data: {}, error: null });
    await waitFor(() => expect(screen.getByText('Verzoek ontvangen')).toBeInTheDocument());
  });
});

describe('TC-AUTH-007: unknown email does not surface a stack trace', () => {
  // The anti-enumeration guarantee itself (never reveal whether the email
  // exists) lives in the backend forgot-password Edge Function — owner:
  // rihlaah-backend. From the platform's side, ForgotPasswordPage.tsx:121-124
  // renders `invokeError.message` verbatim with no sanitization, so this only
  // documents current frontend behavior: whatever message the edge function's
  // error carries is shown as-is. Flagged as a finding, not fixed (test-only
  // mandate) — see the milestone report.
  it('renders the invoke error message verbatim when the function call fails', async () => {
    invokeMock.mockRejectedValue(new Error('Edge Function returned a non-2xx status code'));

    render(<ForgotPasswordPage />);
    await fillAndSubmit('does-not-exist@example.com');

    expect(
      await screen.findByText('Edge Function returned a non-2xx status code'),
    ).toBeInTheDocument();
    const pageText = document.body.textContent ?? '';
    expect(pageText).not.toContain('at Object.');
    expect(pageText).not.toContain('SUPABASE');
  });

  it('falls back to a generic Dutch message when the thrown value is not an Error', async () => {
    // supabase-js can reject with a non-Error value (e.g. a plain object);
    // the catch block's `err instanceof Error` guard is what is under test.
    invokeMock.mockRejectedValue({ status: 500 });

    render(<ForgotPasswordPage />);
    await fillAndSubmit('does-not-exist@example.com');

    expect(
      await screen.findByText('Er is een fout opgetreden. Probeer het opnieuw.'),
    ).toBeInTheDocument();
  });
});
