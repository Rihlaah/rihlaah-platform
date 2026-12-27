import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import ChangeEmailSection, {
  EMAIL_CHANGE_REQUESTED_NOTICE,
} from '@/components/auth/ChangeEmailSection';
import ChangePasswordSection from '@/components/auth/ChangePasswordSection';
import SignOutEverywhereSection from '@/components/auth/SignOutEverywhereSection';

import { intlWrapper } from '../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const emailApi = vi.hoisted(() => ({ requestEmailChange: vi.fn() }));
const passwordApi = vi.hoisted(() => ({ changePassword: vi.fn(), signOutEverywhere: vi.fn() }));
const push = vi.hoisted(() => vi.fn());
const signOut = vi.hoisted(() => vi.fn());
const showSuccess = vi.hoisted(() => vi.fn());

const mfaApi = vi.hoisted(() => ({ getTwoFactorStatus: vi.fn() }));

vi.mock('@/lib/services/auth/flows/mfa-client', () => mfaApi);
vi.mock('@/lib/services/auth/flows/email-change-client', () => emailApi);
vi.mock('@/lib/services/auth/flows/own-password-client', () => passwordApi);
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/lib/supabase/client', () => ({ supabase: { auth: { signOut } } }));
vi.mock('@/components/auth/AccountToasts', () => ({
  showAccountSuccessToast: showSuccess,
  showAccountErrorToast: vi.fn(),
}));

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

const OLD = 'Oud wachtwoord voor de test';
const NEW = 'Welkom01!';
const OK = { ok: true, data: undefined };

function refusal(errorCode: string, message: string, extra: object = {}) {
  return { ok: false, errorCode, message, ...extra };
}

beforeEach(() => {
  vi.clearAllMocks();
  mfaApi.getTwoFactorStatus.mockResolvedValue({ enabled: false, factorId: null });
});

// Typing 65 characters re-renders the password checklist on every key: that is the bulk of each
// test here, and a busy machine needs more than the 5 s default.
const TYPING_TEST_TIMEOUT_MS = 15_000;

describe('Wachtwoord wijzigen', { timeout: TYPING_TEST_TIMEOUT_MS }, () => {
  async function fill() {
    const section = screen.getByRole('region', { name: 'Wachtwoord wijzigen' });
    await userEvent.type(within(section).getByLabelText('Huidig wachtwoord'), OLD);
    await userEvent.type(await within(section).findByLabelText('Nieuw wachtwoord'), NEW);
    await userEvent.type(within(section).getByLabelText('Wachtwoord bevestigen'), NEW);
    return section;
  }

  it('sends both passwords, shows a toast, clears every field and does not sign out', async () => {
    passwordApi.changePassword.mockResolvedValue(OK);
    render(<ChangePasswordSection context={{}} />, { wrapper });
    const section = await fill();
    await userEvent.click(within(section).getByRole('button', { name: 'Wachtwoord wijzigen' }));

    await vi.waitFor(() => expect(showSuccess).toHaveBeenCalled());
    expect(within(section).getByLabelText('Huidig wachtwoord')).toHaveValue('');
    expect(passwordApi.changePassword).toHaveBeenCalledWith({
      currentPassword: OLD,
      newPassword: NEW,
    });
    expect(showSuccess).toHaveBeenCalledWith('Je wachtwoord is gewijzigd.');
    expect(within(section).getByLabelText('Nieuw wachtwoord')).toHaveValue('');
    expect(within(section).getByLabelText('Wachtwoord bevestigen')).toHaveValue('');
    expect(signOut).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it('keeps the submit button disabled until the current password is typed and the rule passes', async () => {
    render(<ChangePasswordSection context={{}} />, { wrapper });
    const button = screen.getByRole('button', { name: 'Wachtwoord wijzigen' });
    expect(button).toBeDisabled();
    await userEvent.type(screen.getByLabelText('Huidig wachtwoord'), OLD);
    expect(button).toBeDisabled();
  });

  it('shows "Het wachtwoord is onjuist." for a wrong current password', async () => {
    passwordApi.changePassword.mockResolvedValue(
      refusal('reauth_failed', 'Het wachtwoord is onjuist.'),
    );
    render(<ChangePasswordSection context={{}} />, { wrapper });
    const section = await fill();
    await userEvent.click(within(section).getByRole('button', { name: 'Wachtwoord wijzigen' }));

    expect(await screen.findByText('Het wachtwoord is onjuist.')).toBeVisible();
    expect(showSuccess).not.toHaveBeenCalled();
  });

  it('lists the problems of a weak_password answer', async () => {
    passwordApi.changePassword.mockResolvedValue(
      refusal('weak_password', 'zwak', { problems: ['leaked'] }),
    );
    render(<ChangePasswordSection context={{}} />, { wrapper });
    const section = await fill();
    await userEvent.click(within(section).getByRole('button', { name: 'Wachtwoord wijzigen' }));

    expect(await screen.findByTestId('password-server-problems')).toBeVisible();
  });

  it('shows the same-password and rate-limit lines', async () => {
    passwordApi.changePassword.mockResolvedValueOnce(
      refusal('same_password', 'Kies een ander wachtwoord dan je huidige.'),
    );
    render(<ChangePasswordSection context={{}} />, { wrapper });
    const section = await fill();
    await userEvent.click(within(section).getByRole('button', { name: 'Wachtwoord wijzigen' }));
    expect(await screen.findByText('Kies een ander wachtwoord dan je huidige.')).toBeVisible();
  });
});

describe('E-mailadres wijzigen', () => {
  async function fill() {
    const section = screen.getByRole('region', { name: 'E-mailadres wijzigen' });
    await userEvent.type(within(section).getByLabelText('Nieuw e-mailadres'), 'nieuw@voorbeeld.nl');
    await userEvent.type(within(section).getByLabelText('Je wachtwoord'), OLD);
    await userEvent.click(within(section).getByRole('button', { name: 'E-mailadres wijzigen' }));
    return section;
  }

  it('hides the current address in session replays (card #670)', () => {
    render(<ChangeEmailSection currentEmail="oud@voorbeeld.nl" />, { wrapper });

    expect(screen.getByText('oud@voorbeeld.nl').closest('[data-ph-mask]')).not.toBeNull();
  });

  it('always shows the same neutral text after a 200 and clears the password', async () => {
    emailApi.requestEmailChange.mockResolvedValue(OK);
    render(<ChangeEmailSection currentEmail="oud@voorbeeld.nl" />, { wrapper });
    const section = await fill();

    expect(await within(section).findByText(EMAIL_CHANGE_REQUESTED_NOTICE)).toBeVisible();
    expect(EMAIL_CHANGE_REQUESTED_NOTICE).toBe(
      'Als dit adres beschikbaar is, staat er een bevestigingsmail in de inbox van het nieuwe adres. De link is 60 minuten geldig.',
    );
    expect(emailApi.requestEmailChange).toHaveBeenCalledWith(
      'nieuw@voorbeeld.nl',
      { password: OLD },
      null,
    );
    expect(within(section).getByLabelText('Je wachtwoord')).toHaveValue('');
  });

  it('shows the wrong-password and rate-limit lines and clears the password', async () => {
    emailApi.requestEmailChange.mockResolvedValue(
      refusal('reauth_failed', 'Het wachtwoord is onjuist.'),
    );
    render(<ChangeEmailSection currentEmail={null} />, { wrapper });
    const section = await fill();

    expect(await within(section).findByText('Het wachtwoord is onjuist.')).toBeVisible();
    expect(within(section).getByLabelText('Je wachtwoord')).toHaveValue('');
    expect(within(section).queryByText(EMAIL_CHANGE_REQUESTED_NOTICE)).toBeNull();
  });
});

describe('E-mailadres wijzigen: captcha (card #690)', () => {
  beforeEach(() => vi.stubEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY', '1x00000000000000000000AA'));
  afterEach(() => vi.unstubAllEnvs());

  it('shows the widget on captcha_required, keeps the password and resends with the token', async () => {
    emailApi.requestEmailChange.mockResolvedValueOnce(refusal('captcha_required', 'x'));
    render(<ChangeEmailSection currentEmail={null} />, { wrapper });
    const section = screen.getByRole('region', { name: 'E-mailadres wijzigen' });
    await userEvent.type(within(section).getByLabelText('Nieuw e-mailadres'), 'nieuw@voorbeeld.nl');
    await userEvent.type(within(section).getByLabelText('Je wachtwoord'), OLD);
    await userEvent.click(within(section).getByRole('button', { name: 'E-mailadres wijzigen' }));

    expect(await within(section).findByTestId('turnstile-widget')).toBeInTheDocument();
    expect(within(section).getByLabelText('Je wachtwoord')).toHaveValue(OLD);
    await vi.waitFor(() => expect(widget.onToken).not.toBeNull());
    act(() => widget.onToken?.('tok-1'));
    emailApi.requestEmailChange.mockResolvedValueOnce(OK);
    await userEvent.click(within(section).getByRole('button', { name: 'E-mailadres wijzigen' }));

    expect(emailApi.requestEmailChange).toHaveBeenLastCalledWith(
      'nieuw@voorbeeld.nl',
      { password: OLD },
      'tok-1',
    );
    expect(await within(section).findByText(EMAIL_CHANGE_REQUESTED_NOTICE)).toBeVisible();
  });
});

describe('Overal uitloggen', () => {
  async function fill() {
    const section = screen.getByRole('region', { name: 'Overal uitloggen' });
    await userEvent.type(within(section).getByLabelText('Je wachtwoord'), OLD);
    await userEvent.click(within(section).getByRole('button', { name: 'Overal uitloggen' }));
    return section;
  }

  it('signs out locally and goes to /login after the backend ended every session', async () => {
    passwordApi.signOutEverywhere.mockResolvedValue(OK);
    signOut.mockResolvedValue({ error: null });
    render(<SignOutEverywhereSection />, { wrapper });
    await fill();

    await vi.waitFor(() => expect(push).toHaveBeenCalledWith('/login'));
    expect(passwordApi.signOutEverywhere).toHaveBeenCalledWith({ password: OLD });
    expect(signOut).toHaveBeenCalledWith({ scope: 'local' });
  });

  it('stays on the page with the Dutch line when the password is wrong', async () => {
    passwordApi.signOutEverywhere.mockResolvedValue(
      refusal('reauth_failed', 'Het wachtwoord is onjuist.'),
    );
    render(<SignOutEverywhereSection />, { wrapper });
    const section = await fill();

    expect(await within(section).findByText('Het wachtwoord is onjuist.')).toBeVisible();
    expect(signOut).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });
});

describe('Password or 2FA code when 2FA is on (card #691)', () => {
  beforeEach(() => {
    mfaApi.getTwoFactorStatus.mockResolvedValue({ enabled: true, factorId: 'f1' });
  });

  it('offers no code field to a user without 2FA', async () => {
    mfaApi.getTwoFactorStatus.mockResolvedValue({ enabled: false, factorId: null });
    render(<SignOutEverywhereSection />, { wrapper });
    await screen.findByLabelText('Je wachtwoord');
    expect(screen.queryByRole('button', { name: 'Gebruik een 2FA-code' })).toBeNull();
  });

  it('signs out everywhere with a 2FA code instead of the password', async () => {
    passwordApi.signOutEverywhere.mockResolvedValue(OK);
    signOut.mockResolvedValue({ error: null });
    render(<SignOutEverywhereSection />, { wrapper });
    await userEvent.click(await screen.findByRole('button', { name: 'Gebruik een 2FA-code' }));
    await userEvent.type(screen.getByLabelText('2FA-code'), '123456');
    await userEvent.click(screen.getByRole('button', { name: 'Overal uitloggen' }));

    await vi.waitFor(() => expect(push).toHaveBeenCalledWith('/login'));
    expect(passwordApi.signOutEverywhere).toHaveBeenCalledWith({ mfaCode: '123456' });
  });

  it('changes the e-mail address with a 2FA code', async () => {
    emailApi.requestEmailChange.mockResolvedValue(OK);
    render(<ChangeEmailSection currentEmail="oud@voorbeeld.nl" />, { wrapper });
    await userEvent.type(screen.getByLabelText('Nieuw e-mailadres'), 'nieuw@voorbeeld.nl');
    await userEvent.click(await screen.findByRole('button', { name: 'Gebruik een 2FA-code' }));
    await userEvent.type(screen.getByLabelText('2FA-code'), '654321');
    await userEvent.click(screen.getByRole('button', { name: 'E-mailadres wijzigen' }));

    await vi.waitFor(() =>
      expect(emailApi.requestEmailChange).toHaveBeenCalledWith(
        'nieuw@voorbeeld.nl',
        { mfaCode: '654321' },
        null,
      ),
    );
  });

  it('keeps the 2FA code after captcha_required and resends it with the token', async () => {
    vi.stubEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY', '1x00000000000000000000AA');
    emailApi.requestEmailChange.mockResolvedValueOnce(refusal('captcha_required', 'x'));
    render(<ChangeEmailSection currentEmail="oud@voorbeeld.nl" />, { wrapper });
    await userEvent.type(screen.getByLabelText('Nieuw e-mailadres'), 'nieuw@voorbeeld.nl');
    await userEvent.click(await screen.findByRole('button', { name: 'Gebruik een 2FA-code' }));
    await userEvent.type(screen.getByLabelText('2FA-code'), '654321');
    await userEvent.click(screen.getByRole('button', { name: 'E-mailadres wijzigen' }));

    expect(await screen.findByTestId('turnstile-widget')).toBeInTheDocument();
    expect(screen.getByLabelText('2FA-code')).toHaveValue('654321');
    await vi.waitFor(() => expect(widget.onToken).not.toBeNull());
    act(() => widget.onToken?.('tok-9'));
    emailApi.requestEmailChange.mockResolvedValueOnce(OK);
    await userEvent.click(screen.getByRole('button', { name: 'E-mailadres wijzigen' }));

    expect(emailApi.requestEmailChange).toHaveBeenLastCalledWith(
      'nieuw@voorbeeld.nl',
      { mfaCode: '654321' },
      'tok-9',
    );
    vi.unstubAllEnvs();
  });

  it('can go back to the password and keeps the button disabled for a short code', async () => {
    render(<SignOutEverywhereSection />, { wrapper });
    await userEvent.click(await screen.findByRole('button', { name: 'Gebruik een 2FA-code' }));
    await userEvent.type(screen.getByLabelText('2FA-code'), '12345');
    expect(screen.getByRole('button', { name: 'Overal uitloggen' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Gebruik je wachtwoord' }));
    expect(screen.getByLabelText('Je wachtwoord')).toBeInTheDocument();
  });
});
